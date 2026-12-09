import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  applyOrderStatusTransition,
  buildAuthoritativeOrder,
  diffMenuPrices,
  getPublicRestaurantsPayload,
  OrderValidationError,
  ServerRestaurantRepository,
} from './serverRestaurantStore';
import { normalizeDigitalMenus } from './src/utils/digitalMenu';
import { normalizeRestaurants } from './src/utils/restaurantCatalog';
import type {
  AdminAuditLogEntry,
  DigitalMenu,
  RestaurantOrderStatus,
  RestaurantProfile,
} from './src/types';

const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const ARRIVALS_FILE = path.resolve(DATA_DIR, 'arrivals.json');
const RESTAURANT_STORE_FILE = path.resolve(DATA_DIR, 'restaurant_store.json');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');
const CONFIG_FILE = path.resolve(ROOT_DIR, 'firebase-applet-config.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });
const restaurantRepo = new ServerRestaurantRepository(RESTAURANT_STORE_FILE);

interface FirebaseAppletConfig {
  projectId?: string;
}

let firebaseProjectId = process.env.FIREBASE_PROJECT_ID || '';
try {
  if (fs.existsSync(CONFIG_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) as FirebaseAppletConfig;
    if (parsed.projectId && !parsed.projectId.includes('remixed')) {
      firebaseProjectId = parsed.projectId;
    }
  }
} catch (err) {
  console.warn('Unable to read firebase-applet-config.json:', err);
}

const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseProjectId })
  : null;

const OWNER_ADMIN_EMAIL = 'kauezt1@gmail.com';
const ALLOWED_ADMIN_EMAILS = new Set([OWNER_ADMIN_EMAIL]);

interface AuthenticatedRequest extends Request {
  adminUser?: {
    uid: string;
    email: string;
  };
}

async function verifyFirebaseUserToken(
  req: AuthenticatedRequest,
  res: Response
): Promise<{ uid: string; email: string } | null> {
  if (!adminApp) {
    res.status(503).json({ error: 'Autenticação administrativa não configurada no servidor.' });
    return null;
  }

  const authHeader = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) {
    res.status(401).json({ error: 'Token de autenticação ausente.' });
    return null;
  }

  try {
    const decoded = await getAuth(adminApp).verifyIdToken(match[1]);
    const email = (decoded.email || '').toLowerCase();
    if (!decoded.email_verified || !email) {
      res.status(403).json({ error: 'Conta com e-mail verificado é obrigatória.' });
      return null;
    }
    return { uid: decoded.uid, email };
  } catch {
    res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
    return null;
  }
}

async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const user = await verifyFirebaseUserToken(req, res);
  if (!user) return;
  if (!ALLOWED_ADMIN_EMAILS.has(user.email)) {
    res.status(403).json({ error: 'Acesso restrito a administradores autorizados.' });
    return;
  }
  req.adminUser = user;
  next();
}

async function requireAnyRestaurantAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireAdmin(req, res, next);
}

function canManageRestaurant(email: string, _restaurant?: RestaurantProfile): boolean {
  return ALLOWED_ADMIN_EMAILS.has(email.toLowerCase());
}

function detectImageTypeFromMagicBytes(buf: Buffer): { ext: 'jpg' | 'png' | 'webp'; mime: string } | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }

  return null;
}

const SAFE_UPLOAD_NAME_REGEX = /^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/;

export interface StoredGuestArrival {
  id: string;
  reservationId: string;
  clientName: string;
  clientPhone?: string;
  arrivalDate: string;
  arrivalTime: string;
  guestsCount: number;
  status: 'whatsapp_opened' | 'confirmed_sent' | 'acknowledged';
  adminNotes?: string;
  createdAt: string;
  confirmedAt?: string;
  updatedAt: string;
  confirmToken: string;
}

function sanitizeArrivalForResponse(record: StoredGuestArrival) {
  const { confirmToken: _omit, ...rest } = record;
  return rest;
}

let arrivalsWriteQueue: Promise<void> = Promise.resolve();

function readArrivalsStore(): StoredGuestArrival[] {
  try {
    if (!fs.existsSync(ARRIVALS_FILE)) return [];
    const raw = fs.readFileSync(ARRIVALS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredGuestArrival[]) : [];
  } catch {
    return [];
  }
}

function writeArrivalsStore(records: StoredGuestArrival[]): Promise<void> {
  const run = arrivalsWriteQueue.then(async () => {
    const tmpFile = `${ARRIVALS_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    await fs.promises.writeFile(tmpFile, JSON.stringify(records, null, 2), 'utf8');
    await fs.promises.rename(tmpFile, ARRIVALS_FILE);
  });
  arrivalsWriteQueue = run.catch(() => undefined);
  return run;
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

    const reqPath = req.path.toLowerCase();
    if (
      reqPath.startsWith('/data/') ||
      reqPath.startsWith('/.git') ||
      reqPath.startsWith('/.env') ||
      reqPath === '/firestore.rules' ||
      reqPath === '/firebase-blueprint.json' ||
      reqPath === '/server.ts' ||
      reqPath === '/serverrestaurantstore.ts'
    ) {
      res.status(404).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Serve uploaded images safely (checks data/uploads, dist/uploads, and public/uploads)
  app.get('/uploads/:filename', (req, res) => {
    const filename = path.basename(String(req.params.filename || ''));
    if (!SAFE_UPLOAD_NAME_REGEX.test(filename)) {
      res.status(400).json({ error: 'Nome de arquivo inválido.' });
      return;
    }

    const candidateDirs = [
      UPLOADS_DIR,
      path.resolve(DIST_DIR, 'uploads'),
      path.resolve(ROOT_DIR, 'public', 'uploads'),
    ];

    let resolved: string | null = null;
    for (const dir of candidateDirs) {
      const candidate = path.resolve(dir, filename);
      if (candidate.startsWith(dir + path.sep) && fs.existsSync(candidate)) {
        resolved = candidate;
        break;
      }
    }

    if (!resolved) {
      res.status(404).json({ error: 'Imagem não encontrada.' });
      return;
    }

    const ext = path.extname(filename).toLowerCase();
    const contentType =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';

    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolved);
  });

  // Admin-only image upload with strict magic-byte validation (global or restaurant admins)
  app.post('/api/uploads', requireAnyRestaurantAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { dataBase64 } = (req.body || {}) as { dataBase64?: unknown };
      if (typeof dataBase64 !== 'string' || !dataBase64.trim()) {
        res.status(400).json({ error: 'Arquivo de imagem ausente.' });
        return;
      }

      const stripped = dataBase64.replace(/^data:[^;]+;base64,/i, '').trim();
      const buffer = Buffer.from(stripped, 'base64');

      if (!buffer.length) {
        res.status(400).json({ error: 'Imagem inválida ou vazia.' });
        return;
      }

      if (buffer.length > 5 * 1024 * 1024) {
        res.status(413).json({ error: 'A imagem excede o limite máximo de 5 MB.' });
        return;
      }

      const detected = detectImageTypeFromMagicBytes(buffer);
      if (!detected) {
        res.status(400).json({
          error: 'Formato não permitido. Envie apenas fotografias reais em JPG, PNG ou WebP.',
        });
        return;
      }

      const safeFilename = `${crypto.randomUUID()}.${detected.ext}`;
      const destination = path.resolve(UPLOADS_DIR, safeFilename);
      if (!destination.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(403).json({ error: 'Destino inválido.' });
        return;
      }

      await fs.promises.writeFile(destination, buffer);

      res.status(201).json({
        url: `/uploads/${safeFilename}`,
        filename: safeFilename,
        mimeType: detected.mime,
        size: buffer.length,
      });
    } catch (err) {
      console.error('Upload error:', err);
      res.status(500).json({ error: 'Erro interno ao salvar imagem.' });
    }
  });

  // Admin-only image delete for cleanup when replacing/removing
  app.delete('/api/uploads/:filename', requireAnyRestaurantAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const filename = path.basename(String(req.params.filename || ''));
    if (!SAFE_UPLOAD_NAME_REGEX.test(filename)) {
      res.status(400).json({ error: 'Nome de arquivo inválido.' });
      return;
    }

    const target = path.resolve(UPLOADS_DIR, filename);
    if (!target.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Caminho proibido.' });
      return;
    }

    try {
      if (fs.existsSync(target)) {
        await fs.promises.unlink(target);
        res.json({ ok: true, deleted: true });
      } else {
        res.json({ ok: true, deleted: false });
      }
    } catch {
      res.status(500).json({ error: 'Não foi possível excluir o arquivo.' });
    }
  });

  // Public visitor submission of hospedagem arrival notice (strict schema validation, no reads of other guests)
  app.post('/api/arrivals', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const arrivalDate = typeof body.arrivalDate === 'string' ? body.arrivalDate.trim() : '';
    const arrivalTime = typeof body.arrivalTime === 'string' ? body.arrivalTime.trim() : '';
    const rawGuests = Number(body.guestsCount);
    const clientNameRaw = typeof body.clientName === 'string' ? body.clientName.trim() : '';
    const clientPhoneRaw = typeof body.clientPhone === 'string' ? body.clientPhone.trim() : '';
    const rawResId = typeof body.reservationId === 'string' ? body.reservationId.trim() : '';

    if (!/^\d{4}-\d{2}-\d{2}$/.test(arrivalDate)) {
      res.status(400).json({ error: 'Informe uma data prevista de chegada válida.' });
      return;
    }

    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(arrivalTime)) {
      res.status(400).json({ error: 'Informe um horário previsto de chegada válido (HH:MM).' });
      return;
    }

    const guestsCount = Math.floor(rawGuests);
    if (!Number.isFinite(guestsCount) || guestsCount < 1 || guestsCount > 50) {
      res.status(400).json({ error: 'Quantidade de hóspedes inválida (1 a 50).' });
      return;
    }

    const reservationId = /^[A-Za-z0-9_-]{4,64}$/.test(rawResId)
      ? rawResId
      : `RES-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const now = new Date().toISOString();
    const record: StoredGuestArrival = {
      id: `arr-${crypto.randomUUID()}`,
      reservationId,
      clientName: (clientNameRaw || 'Visitante').slice(0, 120),
      clientPhone: clientPhoneRaw ? clientPhoneRaw.slice(0, 40) : undefined,
      arrivalDate,
      arrivalTime,
      guestsCount,
      status: 'whatsapp_opened',
      createdAt: now,
      updatedAt: now,
      confirmToken: crypto.randomBytes(24).toString('hex'),
    };

    const current = readArrivalsStore();
    current.unshift(record);
    await writeArrivalsStore(current.slice(0, 1000));

    res.status(201).json({
      arrival: sanitizeArrivalForResponse(record),
      confirmToken: record.confirmToken,
    });
  });

  // Visitor confirms they actually sent the WhatsApp message (capability-token protected)
  app.patch('/api/arrivals/:id/confirm', async (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const confirmToken =
      typeof (req.body as { confirmToken?: unknown })?.confirmToken === 'string'
        ? (req.body as { confirmToken: string }).confirmToken.trim()
        : '';

    if (!/^[A-Za-z0-9_-]{4,80}$/.test(id) || !confirmToken) {
      res.status(400).json({ error: 'Dados de confirmação inválidos.' });
      return;
    }

    const records = readArrivalsStore();
    const idx = records.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Registro de chegada não encontrado.' });
      return;
    }

    if (!timingSafeMatch(records[idx].confirmToken, confirmToken)) {
      res.status(403).json({ error: 'Token de confirmação inválido.' });
      return;
    }

    const now = new Date().toISOString();
    records[idx] = {
      ...records[idx],
      status: records[idx].status === 'acknowledged' ? 'acknowledged' : 'confirmed_sent',
      confirmedAt: records[idx].confirmedAt || now,
      updatedAt: now,
    };

    await writeArrivalsStore(records);
    res.json({ arrival: sanitizeArrivalForResponse(records[idx]) });
  });

  // Admin-only: List all guest arrivals
  app.get('/api/arrivals', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    const records = readArrivalsStore()
      .map(sanitizeArrivalForResponse)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ arrivals: records });
  });

  // Admin-only: Update status or admin notes
  app.patch('/api/arrivals/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    if (!/^[A-Za-z0-9_-]{4,80}$/.test(id)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }

    const body = (req.body || {}) as { status?: unknown; adminNotes?: unknown };
    const records = readArrivalsStore();
    const idx = records.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Registro não encontrado.' });
      return;
    }

    const allowedStatuses = new Set(['whatsapp_opened', 'confirmed_sent', 'acknowledged']);
    const nextStatus =
      typeof body.status === 'string' && allowedStatuses.has(body.status)
        ? (body.status as StoredGuestArrival['status'])
        : records[idx].status;
    const nextNotes =
      typeof body.adminNotes === 'string'
        ? body.adminNotes.trim().slice(0, 500)
        : records[idx].adminNotes;

    records[idx] = {
      ...records[idx],
      status: nextStatus,
      adminNotes: nextNotes,
      updatedAt: new Date().toISOString(),
    };

    await writeArrivalsStore(records);
    res.json({ arrival: sanitizeArrivalForResponse(records[idx]) });
  });

  // Admin-only: Delete arrival record
  app.delete('/api/arrivals/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    if (!/^[A-Za-z0-9_-]{4,80}$/.test(id)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }

    const records = readArrivalsStore();
    const filtered = records.filter((r) => r.id !== id);
    if (filtered.length === records.length) {
      res.status(404).json({ error: 'Registro não encontrado.' });
      return;
    }

    await writeArrivalsStore(filtered);
    res.json({ ok: true });
  });

  // --- Multi-Restaurant Digital Menu & Authoritative Ordering Routes ---

  // Public: Active restaurants + active digital menus
  app.get('/api/restaurants', (_req: Request, res: Response) => {
    const store = restaurantRepo.read();
    res.json(getPublicRestaurantsPayload(store));
  });

  // Public: Submit restaurant order (strict server-side validation & price calculation)
  app.post('/api/orders', async (req: Request, res: Response) => {
    try {
      const store = restaurantRepo.read();
      const { order, whatsappUrl } = buildAuthoritativeOrder(store, req.body || {});
      store.orders.unshift(order);
      if (store.orders.length > 2000) {
        store.orders = store.orders.slice(0, 2000);
      }
      await restaurantRepo.write(store);
      res.status(201).json({ order, whatsappUrl });
    } catch (err) {
      if (err instanceof OrderValidationError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('Order creation error:', err);
      res.status(500).json({ error: 'Não foi possível registrar o pedido no momento.' });
    }
  });

  // Admin: Fetch managed restaurants, menus, price history, and audit logs
  app.get('/api/admin/restaurants-state', requireAnyRestaurantAdmin, (req: AuthenticatedRequest, res: Response) => {
    const email = req.adminUser!.email;
    const isGlobal = ALLOWED_ADMIN_EMAILS.has(email);
    const store = restaurantRepo.read();

    const allowedRestaurants = isGlobal
      ? store.restaurants
      : store.restaurants.filter((r) => canManageRestaurant(email, r));
    const allowedRestIds = new Set(allowedRestaurants.map((r) => r.id));

    const menus = store.menus.filter(
      (m) => isGlobal || !m.restaurantId || allowedRestIds.has(m.restaurantId)
    );
    const priceHistory = store.priceHistory
      .filter((p) => isGlobal || allowedRestIds.has(p.restaurantId))
      .slice(0, 200);
    const auditLogs = store.auditLogs
      .filter((a) => isGlobal || !a.restaurantId || allowedRestIds.has(a.restaurantId))
      .slice(0, 200);

    res.json({
      restaurants: allowedRestaurants,
      menus,
      priceHistory,
      auditLogs,
      isGlobalAdmin: isGlobal,
    });
  });

  // Admin (Global): Create new independent restaurant + starter menu
  app.post('/api/admin/restaurants', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const email = req.adminUser!.email;
    const body = (req.body || {}) as Partial<RestaurantProfile>;
    const name = String(body.name || '').trim().slice(0, 120);
    if (name.length < 2) {
      res.status(400).json({ error: 'Informe o nome do novo restaurante.' });
      return;
    }

    const store = restaurantRepo.read();
    const suffix = `${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
    const restId = `rest-${suffix}`;
    const menuId = `menu-${suffix}`;
    const nowIso = new Date().toISOString();

    const [normalizedRest] = normalizeRestaurants([
      {
        ...body,
        id: restId,
        slug:
          body.slug?.trim() ||
          name
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, ''),
        name,
        defaultMenuId: menuId,
        isDefault: Boolean(body.isDefault),
        createdAt: nowIso,
        updatedAt: nowIso,
      } as RestaurantProfile,
    ]);

    const starterMenu = normalizeDigitalMenus([
      {
        id: menuId,
        restaurantId: restId,
        name: name,
        description: normalizedRest.description,
        logo: normalizedRest.logo || '',
        active: true,
        isDefault: store.menus.length === 0,
        theme: {
          primaryColor: '#FFFFFF',
          secondaryColor: '#B91C1C',
          buttonColor: '#B91C1C',
          highlightColor: '#FEF2F2',
          textColor: '#1F2937',
        },
        categories: [{ id: `cat-${suffix}-1`, name: 'Pratos principais', order: 1, visible: true }],
        items: [],
        updatedAt: nowIso,
      },
    ])[0];

    if (normalizedRest.isDefault) {
      store.restaurants = store.restaurants.map((r) => ({ ...r, isDefault: false }));
    }
    store.restaurants.push(normalizedRest);
    store.menus.push(starterMenu);

    const logEntry: AdminAuditLogEntry = {
      id: `log-${crypto.randomUUID()}`,
      restaurantId: restId,
      action: 'CREATE_RESTAURANT',
      targetType: 'restaurant',
      targetId: restId,
      summary: `Restaurante "${name}" criado.`,
      actorEmail: email,
      createdAt: nowIso,
    };
    store.auditLogs.unshift(logEntry);

    await restaurantRepo.write(store);
    res.status(201).json({ restaurant: normalizedRest, menu: starterMenu, auditLog: logEntry });
  });

  // Admin: Update restaurant settings, branding, schedule, delivery rules
  app.put('/api/admin/restaurants/:id', requireAnyRestaurantAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const email = req.adminUser!.email;
    const id = String(req.params.id || '').trim();
    const store = restaurantRepo.read();
    const idx = store.restaurants.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Restaurante não encontrado.' });
      return;
    }

    const existing = store.restaurants[idx];
    if (!canManageRestaurant(email, existing)) {
      res.status(403).json({ error: 'Sem permissão para editar este restaurante.' });
      return;
    }

    const body = (req.body || {}) as Partial<RestaurantProfile>;
    const nowIso = new Date().toISOString();
    const [updated] = normalizeRestaurants([
      {
        ...existing,
        ...body,
        id: existing.id,
        adminEmails: ALLOWED_ADMIN_EMAILS.has(email)
          ? body.adminEmails || existing.adminEmails
          : existing.adminEmails,
        updatedAt: nowIso,
      },
    ]);

    if (updated.isDefault && ALLOWED_ADMIN_EMAILS.has(email)) {
      store.restaurants = store.restaurants.map((r) =>
        r.id === id ? updated : { ...r, isDefault: false }
      );
    } else {
      store.restaurants[idx] = updated;
    }

    const logEntry: AdminAuditLogEntry = {
      id: `log-${crypto.randomUUID()}`,
      restaurantId: id,
      action: 'UPDATE_RESTAURANT',
      targetType: 'restaurant',
      targetId: id,
      summary: `Configurações de "${updated.name}" atualizadas.`,
      actorEmail: email,
      createdAt: nowIso,
    };
    store.auditLogs.unshift(logEntry);
    store.auditLogs = store.auditLogs.slice(0, 500);

    await restaurantRepo.write(store);
    res.json({ restaurant: updated, auditLog: logEntry });
  });

  // Admin: Create or update digital menu (tracks price changes automatically, preserves order snapshots)
  app.put('/api/admin/menus/:id', requireAnyRestaurantAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const email = req.adminUser!.email;
    const id = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{2,128}$/.test(id)) {
      res.status(400).json({ error: 'ID de cardápio inválido.' });
      return;
    }

    const store = restaurantRepo.read();
    const existingMenu = store.menus.find((m) => m.id === id);
    const rawMenu = (req.body || {}) as DigitalMenu;
    const targetRestaurantId =
      rawMenu.restaurantId || existingMenu?.restaurantId || store.restaurants[0]?.id || 'rest-o-capote';
    const targetRestaurant = store.restaurants.find((r) => r.id === targetRestaurantId);

    if (!canManageRestaurant(email, targetRestaurant)) {
      res.status(403).json({ error: 'Sem permissão para editar este cardápio.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const [normalizedMenu] = normalizeDigitalMenus([
      {
        ...rawMenu,
        id,
        restaurantId: targetRestaurantId,
        updatedAt: nowIso,
      },
    ]);

    const priceEntries = diffMenuPrices(
      existingMenu,
      normalizedMenu,
      targetRestaurantId,
      email,
      nowIso
    );
    if (priceEntries.length > 0) {
      store.priceHistory.unshift(...priceEntries);
      store.priceHistory = store.priceHistory.slice(0, 1000);
    }

    const menuIdx = store.menus.findIndex((m) => m.id === id);
    if (menuIdx === -1) {
      store.menus.push(normalizedMenu);
    } else {
      store.menus[menuIdx] = normalizedMenu;
    }

    if (normalizedMenu.isDefault) {
      store.menus = store.menus.map((m) =>
        m.id === id ? m : { ...m, isDefault: false }
      );
    }

    const logEntry: AdminAuditLogEntry = {
      id: `log-${crypto.randomUUID()}`,
      restaurantId: targetRestaurantId,
      action: existingMenu ? 'UPDATE_MENU' : 'CREATE_MENU',
      targetType: 'menu',
      targetId: id,
      summary: `Cardápio "${normalizedMenu.name}" salvo (${normalizedMenu.items.length} itens, ${priceEntries.length} alterações de preço).`,
      actorEmail: email,
      createdAt: nowIso,
    };
    store.auditLogs.unshift(logEntry);
    store.auditLogs = store.auditLogs.slice(0, 500);

    await restaurantRepo.write(store);
    res.json({ menu: normalizedMenu, priceChanges: priceEntries, auditLog: logEntry });
  });

  // Admin: Delete digital menu
  app.delete('/api/admin/menus/:id', requireAnyRestaurantAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const email = req.adminUser!.email;
    const id = String(req.params.id || '').trim();
    const store = restaurantRepo.read();
    const target = store.menus.find((m) => m.id === id);
    if (!target) {
      res.status(404).json({ error: 'Cardápio não encontrado.' });
      return;
    }
    const rest = store.restaurants.find((r) => r.id === target.restaurantId);
    if (!canManageRestaurant(email, rest)) {
      res.status(403).json({ error: 'Sem permissão para excluir este cardápio.' });
      return;
    }
    if (store.menus.length <= 1) {
      res.status(400).json({ error: 'É necessário manter pelo menos um cardápio ativo.' });
      return;
    }

    store.menus = store.menus.filter((m) => m.id !== id);
    if (!store.menus.some((m) => m.isDefault) && store.menus.length > 0) {
      store.menus[0] = { ...store.menus[0], isDefault: true, active: true };
    }
    store.auditLogs.unshift({
      id: `log-${crypto.randomUUID()}`,
      restaurantId: target.restaurantId,
      action: 'DELETE_MENU',
      targetType: 'menu',
      targetId: id,
      summary: `Cardápio "${target.name}" excluído.`,
      actorEmail: email,
      createdAt: new Date().toISOString(),
    });
    await restaurantRepo.write(store);
    res.json({ ok: true });
  });

  // Admin: List restaurant orders with filtering
  app.get('/api/admin/orders', requireAnyRestaurantAdmin, (req: AuthenticatedRequest, res: Response) => {
    const email = req.adminUser!.email;
    const isGlobal = ALLOWED_ADMIN_EMAILS.has(email);
    const store = restaurantRepo.read();
    const allowedRestIds = new Set(
      store.restaurants
        .filter((r) => isGlobal || canManageRestaurant(email, r))
        .map((r) => r.id)
    );

    const filterRestId = String(req.query.restaurantId || '').trim();
    const filterStatus = String(req.query.status || '').trim();
    const filterDate = String(req.query.date || '').trim();

    const orders = store.orders
      .filter((o) => allowedRestIds.has(o.restaurantId))
      .filter((o) => (!filterRestId || filterRestId === 'all' ? true : o.restaurantId === filterRestId))
      .filter((o) => (!filterStatus || filterStatus === 'all' ? true : o.status === filterStatus))
      .filter((o) => (!filterDate ? true : o.createdAt.startsWith(filterDate)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({ orders });
  });

  // Admin: Update order status (immutable pricing snapshots preserved)
  app.patch('/api/admin/orders/:id', requireAnyRestaurantAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const email = req.adminUser!.email;
    const id = String(req.params.id || '').trim();
    const nextStatus = String((req.body as { status?: unknown })?.status || '').trim() as RestaurantOrderStatus;

    const store = restaurantRepo.read();
    const idx = store.orders.findIndex((o) => o.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }

    const order = store.orders[idx];
    const rest = store.restaurants.find((r) => r.id === order.restaurantId);
    if (!canManageRestaurant(email, rest)) {
      res.status(403).json({ error: 'Sem permissão para atualizar este pedido.' });
      return;
    }

    try {
      const updated = applyOrderStatusTransition(order, nextStatus, email);
      store.orders[idx] = updated;
      store.auditLogs.unshift({
        id: `log-${crypto.randomUUID()}`,
        restaurantId: order.restaurantId,
        action: 'UPDATE_ORDER_STATUS',
        targetType: 'order',
        targetId: order.id,
        summary: `Pedido #${order.orderNumber} alterado para "${nextStatus}".`,
        actorEmail: email,
        createdAt: updated.updatedAt,
      });
      await restaurantRepo.write(store);
      res.json({ order: updated });
    } catch (err) {
      if (err instanceof OrderValidationError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Erro ao atualizar status do pedido.' });
    }
  });

  // Frontend Static Serving with robust fallback
  if (fs.existsSync(DIST_DIR) && fs.existsSync(path.resolve(DIST_DIR, 'index.html'))) {
    app.use(express.static(DIST_DIR));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        next();
        return;
      }
      res.sendFile(path.resolve(DIST_DIR, 'index.html'));
    });
  } else if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use((req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        next();
        return;
      }
      res.status(200).send(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Raízes da Ilha</title>
</head>
<body style="font-family: sans-serif; text-align: center; padding-top: 50px;">
  <h1>Raízes da Ilha</h1>
  <p>Aplicação iniciada com sucesso.</p>
</body>
</html>`);
    });
  }

  const port = Number(process.env.PORT) || 8080;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
