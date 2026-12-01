import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  DEFAULT_RESTAURANTS,
  O_CAPOTE_MENU,
} from './src/data/oCapoteMenu';
import {
  AdminAuditLogEntry,
  DigitalMenu,
  DigitalMenuItem,
  FulfillmentType,
  PaymentMethodType,
  PriceHistoryEntry,
  RestaurantOrder,
  RestaurantOrderItemSnapshot,
  RestaurantOrderStatus,
  RestaurantProfile,
} from './src/types';
import {
  normalizeDigitalMenus,
  upgradeStarterDigitalMenus,
} from './src/utils/digitalMenu';
import {
  buildRestaurantOrderWhatsAppUrl,
  calculateRestaurantCartTotals,
  isMenuItemAvailableNow,
  normalizeRestaurants,
  resolveSelectedItemUnitPrice,
  validateAge18Requirement,
} from './src/utils/restaurantCatalog';

export interface RestaurantDatabaseState {
  restaurants: RestaurantProfile[];
  menus: DigitalMenu[];
  orders: RestaurantOrder[];
  priceHistory: PriceHistoryEntry[];
  auditLogs: AdminAuditLogEntry[];
}

export function createInitialRestaurantStore(): RestaurantDatabaseState {
  return {
    restaurants: normalizeRestaurants(DEFAULT_RESTAURANTS),
    menus: normalizeDigitalMenus([O_CAPOTE_MENU]),
    orders: [],
    priceHistory: [],
    auditLogs: [],
  };
}

export class ServerRestaurantRepository {
  private readonly storeFile: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(storeFilePath: string) {
    this.storeFile = storeFilePath;
    fs.mkdirSync(path.dirname(storeFilePath), { recursive: true });
    if (!fs.existsSync(this.storeFile)) {
      const initial = createInitialRestaurantStore();
      fs.writeFileSync(this.storeFile, JSON.stringify(initial, null, 2), 'utf8');
    }
  }

  read(): RestaurantDatabaseState {
    try {
      const raw = fs.readFileSync(this.storeFile, 'utf8');
      const parsed = JSON.parse(raw) as Partial<RestaurantDatabaseState>;
      return {
        restaurants: normalizeRestaurants(parsed.restaurants),
        menus: upgradeStarterDigitalMenus(normalizeDigitalMenus(parsed.menus)),
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        priceHistory: Array.isArray(parsed.priceHistory) ? parsed.priceHistory : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      };
    } catch {
      return createInitialRestaurantStore();
    }
  }

  write(state: RestaurantDatabaseState): Promise<void> {
    const run = this.writeQueue.then(async () => {
      const tmp = `${this.storeFile}.${crypto.randomBytes(6).toString('hex')}.tmp`;
      await fs.promises.writeFile(tmp, JSON.stringify(state, null, 2), 'utf8');
      await fs.promises.rename(tmp, this.storeFile);
    });
    this.writeQueue = run.catch(() => undefined);
    return run;
  }
}

export function getPublicRestaurantsPayload(state: RestaurantDatabaseState): {
  restaurants: Array<Omit<RestaurantProfile, 'adminEmails'>>;
  menus: DigitalMenu[];
} {
  const activeRestaurants = state.restaurants
    .filter((r) => r.active !== false)
    .map(({ adminEmails: _omit, ...publicFields }) => publicFields);

  const activeRestaurantIds = new Set(activeRestaurants.map((r) => r.id));
  const activeMenus = state.menus.filter(
    (m) =>
      m.active !== false &&
      (!m.restaurantId || activeRestaurantIds.has(m.restaurantId))
  );

  return {
    restaurants: activeRestaurants,
    menus: activeMenus,
  };
}

export interface CreateOrderRequestPayload {
  restaurantId: string;
  menuId?: string;
  customerName: string;
  customerPhone: string;
  fulfillmentType: FulfillmentType;
  deliveryAddress?: string;
  deliveryRegion?: string;
  addressReference?: string;
  paymentMethod: PaymentMethodType;
  cashChangeFor?: number;
  generalNotes?: string;
  ageConfirmed18Plus?: boolean;
  ageBirthYear?: number;
  items: Array<{
    itemId: string;
    variationId?: string;
    flavor?: string;
    milkOptionId?: string;
    removedAccompaniments?: string[];
    addons?: Array<{ id: string; quantity: number }>;
    quantity: number;
    notes?: string;
  }>;
}

export class OrderValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function buildAuthoritativeOrder(
  state: RestaurantDatabaseState,
  payload: CreateOrderRequestPayload,
  now: Date = new Date()
): { order: RestaurantOrder; whatsappUrl: string } {
  const restaurant = state.restaurants.find(
    (r) => r.id === payload.restaurantId && r.active !== false
  );
  if (!restaurant) {
    throw new OrderValidationError('Estabelecimento não encontrado ou indisponível.', 404);
  }

  const targetMenuId = payload.menuId || restaurant.defaultMenuId;
  const menu =
    state.menus.find(
      (m) =>
        m.id === targetMenuId &&
        m.active !== false &&
        (!m.restaurantId || m.restaurantId === restaurant.id)
    ) ||
    state.menus.find((m) => m.id === restaurant.defaultMenuId && m.active !== false);

  if (!menu) {
    throw new OrderValidationError('Cardápio do estabelecimento não encontrado ou inativo.', 404);
  }

  const customerName = String(payload.customerName || '').trim().slice(0, 120);
  if (customerName.length < 2) {
    throw new OrderValidationError('Informe seu nome completo para enviar o pedido.');
  }

  const customerPhone = String(payload.customerPhone || '').trim().slice(0, 40);
  if (customerPhone.replace(/\D/g, '').length < 8) {
    throw new OrderValidationError('Informe um telefone / WhatsApp válido com DDD.');
  }

  const fulfillmentType = payload.fulfillmentType;
  if (!restaurant.deliveryConfig.enabledModalities.includes(fulfillmentType)) {
    throw new OrderValidationError('Modalidade de atendimento não habilitada neste restaurante.');
  }

  const deliveryAddress = String(payload.deliveryAddress || '').trim().slice(0, 260);
  const deliveryRegion = String(payload.deliveryRegion || '').trim().slice(0, 120);
  const addressReference = String(payload.addressReference || '').trim().slice(0, 160);
  if (fulfillmentType === 'delivery' && deliveryAddress.length < 5) {
    throw new OrderValidationError('Informe o endereço completo para entrega.');
  }

  const paymentMethod = payload.paymentMethod;
  if (!restaurant.deliveryConfig.acceptedPayments.includes(paymentMethod)) {
    throw new OrderValidationError('Forma de pagamento não aceita por este restaurante.');
  }

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw new OrderValidationError('Adicione pelo menos um item ao carrinho antes de finalizar.');
  }
  if (payload.items.length > 80) {
    throw new OrderValidationError('Limite máximo de 80 linhas de itens por pedido.');
  }

  const categoryMap = new Map(menu.categories.map((c) => [c.id, c]));
  const itemMap = new Map(menu.items.map((i) => [i.id, i]));
  const snapshots: RestaurantOrderItemSnapshot[] = [];
  let hasAlcoholicItems = false;

  for (const reqItem of payload.items) {
    const qty = Math.floor(Number(reqItem.quantity) || 0);
    if (qty < 1 || qty > 50) {
      throw new OrderValidationError('Quantidade de item inválida (entre 1 e 50).');
    }

    const catalogItem = itemMap.get(String(reqItem.itemId || ''));
    if (!catalogItem) {
      throw new OrderValidationError('Um dos itens selecionados não existe mais no cardápio.');
    }

    const category = categoryMap.get(catalogItem.categoryId);
    const availability = isMenuItemAvailableNow(catalogItem, category, now);
    if (!availability.available) {
      throw new OrderValidationError(
        `O item "${catalogItem.name}" está indisponível no momento (${availability.reason || 'sem estoque'}).`
      );
    }

    const resolvedPricing = resolveSelectedItemUnitPrice(catalogItem, {
      variationId: reqItem.variationId,
      milkOptionId: reqItem.milkOptionId,
      addons: reqItem.addons,
    });

    if (resolvedPricing.unitPrice <= 0) {
      throw new OrderValidationError(`Preço inválido para o item "${catalogItem.name}".`);
    }

    let safeFlavor: string | undefined;
    if (reqItem.flavor && Array.isArray(catalogItem.flavors) && catalogItem.flavors.length > 0) {
      if (!catalogItem.flavors.includes(reqItem.flavor)) {
        throw new OrderValidationError(`Sabor inválido para "${catalogItem.name}".`);
      }
      safeFlavor = reqItem.flavor;
    } else if (Array.isArray(catalogItem.flavors) && catalogItem.flavors.length > 0) {
      safeFlavor = catalogItem.flavors[0];
    }

    const allowedAccomp = new Set(catalogItem.accompaniments || []);
    const removedAccompaniments =
      catalogItem.customizableAccompaniments && Array.isArray(reqItem.removedAccompaniments)
        ? reqItem.removedAccompaniments
            .map((a) => String(a).trim())
            .filter((a) => allowedAccomp.has(a))
        : undefined;

    const requiresAge18 = Boolean(catalogItem.requiresAge18 || category?.requiresAge18);
    if (requiresAge18) {
      hasAlcoholicItems = true;
    }

    const lineTotal = Number((resolvedPricing.unitPrice * qty).toFixed(2));
    const notes = typeof reqItem.notes === 'string' ? reqItem.notes.trim().slice(0, 300) : undefined;

    snapshots.push({
      itemId: catalogItem.id,
      itemName: catalogItem.name,
      categoryId: catalogItem.categoryId,
      categoryName: category?.name || 'Cardápio',
      ...(reqItem.variationId ? { variationId: reqItem.variationId } : {}),
      ...(resolvedPricing.variationLabel ? { variationLabel: resolvedPricing.variationLabel } : {}),
      ...(safeFlavor ? { flavor: safeFlavor } : {}),
      ...(reqItem.milkOptionId ? { milkOptionId: reqItem.milkOptionId } : {}),
      ...(resolvedPricing.milkOptionLabel ? { milkOptionLabel: resolvedPricing.milkOptionLabel } : {}),
      ...(removedAccompaniments && removedAccompaniments.length > 0
        ? { removedAccompaniments }
        : {}),
      ...(resolvedPricing.resolvedAddons.length > 0
        ? { addons: resolvedPricing.resolvedAddons }
        : {}),
      unitPrice: resolvedPricing.unitPrice,
      quantity: qty,
      lineTotal,
      ...(notes ? { notes } : {}),
      ...(requiresAge18 ? { requiresAge18: true } : {}),
    });
  }

  const ageCheck = validateAge18Requirement(
    hasAlcoholicItems,
    Boolean(payload.ageConfirmed18Plus),
    payload.ageBirthYear,
    now.getFullYear()
  );
  if (!ageCheck.valid) {
    throw new OrderValidationError(ageCheck.error || 'Verificação +18 obrigatória.');
  }

  const totals = calculateRestaurantCartTotals(
    snapshots,
    restaurant.deliveryConfig,
    fulfillmentType
  );

  let cashChangeFor: number | undefined;
  if (paymentMethod === 'cash' && payload.cashChangeFor !== undefined && payload.cashChangeFor !== null && String(payload.cashChangeFor) !== '') {
    const parsedChange = Number(payload.cashChangeFor);
    if (!Number.isFinite(parsedChange) || parsedChange < 0) {
      throw new OrderValidationError('Valor para troco inválido.');
    }
    if (parsedChange > 0 && parsedChange < totals.total) {
      throw new OrderValidationError(
        `O valor informado para troco (${parsedChange.toFixed(2)}) deve ser maior ou igual ao total do pedido.`
      );
    }
    if (parsedChange > 0) {
      cashChangeFor = Number(parsedChange.toFixed(2));
    }
  }

  const restaurantOrdersCount = state.orders.filter(
    (o) => o.restaurantId === restaurant.id
  ).length;
  const prefix = restaurant.id === 'rest-o-capote'
    ? 'CAP'
    : restaurant.slug.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'PED';
  const orderNumber = `${prefix}-${1001 + restaurantOrdersCount}`;
  const nowIso = now.toISOString();

  const order: RestaurantOrder = {
    id: `ord-${crypto.randomUUID()}`,
    orderNumber,
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    menuId: menu.id,
    customerName,
    customerPhone,
    fulfillmentType,
    ...(fulfillmentType === 'delivery' ? { deliveryAddress } : {}),
    ...(fulfillmentType === 'delivery' && deliveryRegion ? { deliveryRegion } : {}),
    ...(fulfillmentType === 'delivery' && addressReference ? { addressReference } : {}),
    paymentMethod,
    ...(cashChangeFor ? { cashChangeFor } : {}),
    ...(payload.generalNotes?.trim()
      ? { generalNotes: String(payload.generalNotes).trim().slice(0, 500) }
      : {}),
    ageConfirmed18Plus: hasAlcoholicItems ? Boolean(payload.ageConfirmed18Plus) : false,
    ...(hasAlcoholicItems && payload.ageBirthYear
      ? { ageBirthYear: Math.floor(Number(payload.ageBirthYear)) }
      : {}),
    items: snapshots,
    subtotal: totals.subtotal,
    deliveryFee: totals.deliveryFee,
    discountAmount: totals.discountAmount,
    total: totals.total,
    status: 'pending',
    statusHistory: [{ status: 'pending', at: nowIso }],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const whatsappUrl = buildRestaurantOrderWhatsAppUrl(order, restaurant.whatsapp);
  return { order, whatsappUrl };
}

export function diffMenuPrices(
  previousMenu: DigitalMenu | undefined,
  nextMenu: DigitalMenu,
  restaurantId: string,
  actorEmail: string,
  nowIso: string = new Date().toISOString()
): PriceHistoryEntry[] {
  if (!previousMenu) return [];
  const prevMap = new Map<string, DigitalMenuItem>(
    previousMenu.items.map((item) => [item.id, item])
  );
  const entries: PriceHistoryEntry[] = [];

  for (const nextItem of nextMenu.items) {
    const prevItem = prevMap.get(nextItem.id);
    if (!prevItem) continue;

    if (Math.abs(prevItem.price - nextItem.price) > 0.009) {
      entries.push({
        id: `ph-${crypto.randomUUID()}`,
        restaurantId,
        menuId: nextMenu.id,
        itemId: nextItem.id,
        itemName: nextItem.name,
        previousPrice: prevItem.price,
        newPrice: nextItem.price,
        fieldChanged: 'Preço base',
        changedByEmail: actorEmail,
        changedAt: nowIso,
      });
    }

    if (Array.isArray(nextItem.variations) && Array.isArray(prevItem.variations)) {
      for (const nextVar of nextItem.variations) {
        const prevVar = prevItem.variations.find((v) => v.id === nextVar.id);
        if (prevVar && Math.abs(prevVar.price - nextVar.price) > 0.009) {
          entries.push({
            id: `ph-${crypto.randomUUID()}`,
            restaurantId,
            menuId: nextMenu.id,
            itemId: nextItem.id,
            itemName: `${nextItem.name} (${nextVar.label})`,
            previousPrice: prevVar.price,
            newPrice: nextVar.price,
            fieldChanged: `Variação ${nextVar.label}`,
            changedByEmail: actorEmail,
            changedAt: nowIso,
          });
        }
      }
    }
  }

  return entries;
}

export function applyOrderStatusTransition(
  order: RestaurantOrder,
  nextStatus: RestaurantOrderStatus,
  actorEmail: string,
  nowIso: string = new Date().toISOString()
): RestaurantOrder {
  const allowed: Set<RestaurantOrderStatus> = new Set([
    'pending',
    'confirmed',
    'preparing',
    'ready',
    'delivered',
    'cancelled',
  ]);
  if (!allowed.has(nextStatus)) {
    throw new OrderValidationError('Status de pedido inválido.');
  }

  return {
    ...order,
    status: nextStatus,
    statusHistory: [
      ...(order.statusHistory || []),
      { status: nextStatus, at: nowIso, by: actorEmail },
    ],
    updatedAt: nowIso,
  };
}
