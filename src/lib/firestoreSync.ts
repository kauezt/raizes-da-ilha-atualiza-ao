import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  AppData,
  DigitalMenu,
  ExperienceCategoryConfig,
  ExperienceCategoryId,
  ExperienceCategoryItem,
  RestaurantProfile,
  SiteSettings,
} from '../types';
import { CollectionName } from '../context/AppContext';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  db,
  handleFirestoreError,
} from './firebase';
import {
  computeProportionalDataUrlBudgets,
  estimateFirestoreDocBytes,
  getAtPath,
  setAtPath,
  stripUndefinedDeep,
} from '../utils/firestorePayload';
import { shrinkDataUrlToBudget } from '../utils/imageUtils';

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function toSafeFirestoreId(rawId: string, fallbackPrefix: string): string {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 128);
  if (cleaned && VALID_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now()}`.slice(0, 128);
}

function clampString(val: unknown, maxLen: number): string {
  if (val === undefined || val === null) return '';
  return String(val).slice(0, maxLen);
}

async function prepareFirestoreDocPayload<T extends Record<string, unknown>>(
  rawDoc: T,
  maxBytes = 860_000
): Promise<T> {
  const cleaned = stripUndefinedDeep(rawDoc);

  for (const passLimit of [maxBytes, Math.min(maxBytes, 720_000)]) {
    const targets = computeProportionalDataUrlBudgets(cleaned, passLimit);
    if (targets.length === 0) {
      break;
    }
    for (const target of targets) {
      const currentVal = getAtPath(cleaned, target.path);
      if (typeof currentVal === 'string' && currentVal.startsWith('data:image/')) {
        const shrunk = await shrinkDataUrlToBudget(currentVal, target.maxLength);
        setAtPath(cleaned, target.path, shrunk);
      }
    }
    if (estimateFirestoreDocBytes(cleaned) <= 920_000) {
      break;
    }
  }

  return cleaned;
}

function sanitizeSettingsMap(settings: SiteSettings): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  const entries = Object.entries(settings || {}).slice(0, 240);
  for (const [k, v] of entries) {
    if (typeof v === 'boolean') {
      output[k] = v;
    } else if (typeof v === 'number') {
      output[k] = Number.isFinite(v) ? v : 0;
    } else if (v !== undefined && v !== null) {
      output[k] = String(v).slice(0, 450000);
    }
  }
  return output;
}

export function isVerifiedBootstrappedAdmin(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
}

export async function checkIsAdminUser(user: User | null): Promise<boolean> {
  return isVerifiedBootstrappedAdmin(user);
}

export async function syncSignedInUserProfile(user: User): Promise<void> {
  if (!isVerifiedBootstrappedAdmin(user) || !user.email) return;
  const userId = toSafeFirestoreId(user.uid, 'user');
  const userPath = `users/${userId}`;
  const ref = doc(db, 'users', userId);
  const email = clampString(user.email, 160);
  const displayName = clampString(user.displayName || user.email.split('@')[0] || 'Visitante', 120);

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: userId,
        email,
        displayName,
        role: 'visitor',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        email,
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export interface CloudAppDataSnapshot {
  settings: Partial<SiteSettings> | null;
  experienceCategories: ExperienceCategoryConfig[];
  experienceItems: ExperienceCategoryItem[];
  catalogByCollection: Partial<Record<CollectionName, any[]>>;
  digitalMenus: DigitalMenu[];
  restaurants: RestaurantProfile[];
}

export async function fetchCloudAppData(includeUnpublished: boolean): Promise<CloudAppDataSnapshot> {
  const result: CloudAppDataSnapshot = {
    settings: null,
    experienceCategories: [],
    experienceItems: [],
    catalogByCollection: {},
    digitalMenus: [],
    restaurants: [],
  };

  // 1. Settings doc
  const settingsPath = 'site_content/settings';
  try {
    const settingsSnap = await getDoc(doc(db, 'site_content', 'settings'));
    if (settingsSnap.exists()) {
      const data = settingsSnap.data();
      if (data && typeof data.settings === 'object' && data.settings !== null) {
        result.settings = data.settings as Partial<SiteSettings>;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, settingsPath);
  }

  // 2. Experience categories
  const catPath = 'experience_categories';
  try {
    const catQ = includeUnpublished
      ? collection(db, catPath)
      : query(collection(db, catPath), where('published', '==', true));
    const catSnap = await getDocs(catQ);
    result.experienceCategories = catSnap.docs
      .sort((a, b) => Number(a.data().ordem || 0) - Number(b.data().ordem || 0))
      .map((d) => {
        const raw = d.data();
        const title = String(raw.title || '');
        return {
          id: raw.id as ExperienceCategoryId,
          title,
          subtitle: String(raw.shortDesc || ''),
          modalTitle: String(raw.modalTitle || title),
          modalSubtitle: String(raw.modalSubtitle || ''),
        };
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, catPath);
  }

  // 3. Experience items
  const expItemsPath = 'experience_items';
  try {
    const itemsQ = includeUnpublished
      ? collection(db, expItemsPath)
      : query(collection(db, expItemsPath), where('ativo', '==', true));
    const itemsSnap = await getDocs(itemsQ);
    result.experienceItems = itemsSnap.docs
      .map((d) => {
        const raw = d.data();
        const fotos = Array.isArray(raw.fotos) ? raw.fotos.map(String) : [];
        return {
          _id: String(raw._id || d.id),
          categoryId: raw.categoryId as ExperienceCategoryId,
          nome: String(raw.nome || ''),
          subtitulo: raw.subtitulo ? String(raw.subtitulo) : undefined,
          descricao: String(raw.descricao || ''),
          detalhe: raw.detalhe ? String(raw.detalhe) : undefined,
          preco: raw.preco !== undefined ? raw.preco : undefined,
          foto: fotos[0] || undefined,
          fotos,
          ativo: Boolean(raw.ativo),
          ordem: typeof raw.ordem === 'number' ? raw.ordem : 0,
        };
      })
      .sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, expItemsPath);
  }

  // 4. Catalog items (packages, tours, stays, dishes, gallery, tests)
  const catalogPath = 'catalog_items';
  try {
    const catItemsQ = includeUnpublished
      ? collection(db, catalogPath)
      : query(collection(db, catalogPath), where('ativo', '==', true));
    const catItemsSnap = await getDocs(catItemsQ);
    for (const d of catItemsSnap.docs) {
      const raw = d.data();
      const colName = raw.collection as CollectionName;
      if (!colName || typeof raw.payload !== 'object' || raw.payload === null) continue;
      if (!result.catalogByCollection[colName]) {
        result.catalogByCollection[colName] = [];
      }
      result.catalogByCollection[colName]!.push({
        ...raw.payload,
        _id: String(raw._id || d.id),
        ativo: Boolean(raw.ativo),
        ordem: typeof raw.ordem === 'number' ? raw.ordem : 0,
      });
    }
    for (const colName of Object.keys(result.catalogByCollection) as CollectionName[]) {
      result.catalogByCollection[colName]?.sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, catalogPath);
  }

  // 5. Customizable Digital Menus
  const menusPath = 'digital_menus';
  try {
    const menusQ = includeUnpublished
      ? collection(db, menusPath)
      : query(collection(db, menusPath), where('active', '==', true));
    const menusSnap = await getDocs(menusQ);
    result.digitalMenus = menusSnap.docs.map((d) => {
      const raw = d.data();
      return {
        id: String(raw.id || d.id),
        ...(raw.restaurantId ? { restaurantId: String(raw.restaurantId) } : {}),
        name: String(raw.name || 'Cardápio'),
        description: raw.description ? String(raw.description) : '',
        logo: raw.logo ? String(raw.logo) : '',
        active: raw.active !== false,
        isDefault: Boolean(raw.isDefault),
        theme:
          raw.theme && typeof raw.theme === 'object'
            ? {
                primaryColor: String(raw.theme.primaryColor || '#FFFFFF'),
                secondaryColor: String(raw.theme.secondaryColor || '#B91C1C'),
                buttonColor: String(raw.theme.buttonColor || '#B91C1C'),
                highlightColor: String(raw.theme.highlightColor || '#FEF2F2'),
                textColor: String(raw.theme.textColor || '#1F2937'),
              }
            : {
                primaryColor: '#FFFFFF',
                secondaryColor: '#B91C1C',
                buttonColor: '#B91C1C',
                highlightColor: '#FEF2F2',
                textColor: '#1F2937',
              },
        categories: Array.isArray(raw.categories)
          ? raw.categories.map((cat: any, idx: number) => ({
              id: String(cat.id || `cat-${idx + 1}`),
              name: String(cat.name || 'Categoria'),
              order: Number.isFinite(Number(cat.order)) ? Number(cat.order) : idx + 1,
              visible: cat.visible !== false,
              ...(cat.subtitle ? { subtitle: String(cat.subtitle) } : {}),
              ...(cat.image ? { image: String(cat.image) } : {}),
              ...(cat.requiresAge18 !== undefined ? { requiresAge18: Boolean(cat.requiresAge18) } : {}),
              ...(cat.specialNotice ? { specialNotice: String(cat.specialNotice) } : {}),
            }))
          : [],
        items: Array.isArray(raw.items)
          ? raw.items.map((item: any, idx: number) => ({
              id: String(item.id || `mitem-${idx + 1}`),
              categoryId: String(item.categoryId || ''),
              name: String(item.name || 'Produto'),
              description: String(item.description || ''),
              price: Number.isFinite(Number(item.price)) ? Math.max(0, Number(item.price)) : 0,
              photo: item.photo ? String(item.photo) : '',
              ...(item.photoCrop ? { photoCrop: item.photoCrop } : {}),
              ...(item.photoIsIllustrative !== undefined
                ? { photoIsIllustrative: Boolean(item.photoIsIllustrative) }
                : {}),
              available: item.available !== false,
              order: Number.isFinite(Number(item.order)) ? Number(item.order) : idx + 1,
              ...(Array.isArray(item.variations) ? { variations: item.variations } : {}),
              ...(Array.isArray(item.flavors) ? { flavors: item.flavors.map(String) } : {}),
              ...(Array.isArray(item.milkOptions) ? { milkOptions: item.milkOptions } : {}),
              ...(Array.isArray(item.accompaniments)
                ? { accompaniments: item.accompaniments.map(String) }
                : {}),
              ...(item.customizableAccompaniments !== undefined
                ? { customizableAccompaniments: Boolean(item.customizableAccompaniments) }
                : {}),
              ...(Array.isArray(item.addons) ? { addons: item.addons } : {}),
              ...(item.requiresAge18 !== undefined
                ? { requiresAge18: Boolean(item.requiresAge18) }
                : {}),
              ...(item.isFeatured !== undefined ? { isFeatured: Boolean(item.isFeatured) } : {}),
              ...(item.availabilityRule ? { availabilityRule: item.availabilityRule } : {}),
            }))
          : [],
        menuImages: Array.isArray(raw.menuImages)
          ? raw.menuImages
              .map((img: any, idx: number) => ({
                id: String(img?.id || `mimg-${idx + 1}`),
                url: String(img?.url || ''),
                ...(img?.caption ? { caption: String(img.caption) } : {}),
                ...(img?.crop ? { crop: img.crop } : {}),
                order: Number.isFinite(Number(img?.order)) ? Number(img.order) : idx + 1,
              }))
              .filter((img: any) => img.url.length > 0)
          : [],
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, menusPath);
  }

  // 6. Independent Restaurant Profiles
  const restaurantsPath = 'restaurants';
  try {
    const restQ = includeUnpublished
      ? collection(db, restaurantsPath)
      : query(collection(db, restaurantsPath), where('active', '==', true));
    const restSnap = await getDocs(restQ);
    result.restaurants = restSnap.docs.map((d) => {
      const raw = d.data();
      return {
        id: String(raw.id || d.id),
        slug: String(raw.slug || d.id),
        name: String(raw.name || 'Restaurante'),
        description: String(raw.description || ''),
        logo: raw.logo ? String(raw.logo) : '',
        ...(raw.logoCrop ? { logoCrop: raw.logoCrop } : {}),
        coverImage: raw.coverImage ? String(raw.coverImage) : '',
        ...(raw.coverCrop ? { coverCrop: raw.coverCrop } : {}),
        ...(raw.coverIsIllustrative !== undefined
          ? { coverIsIllustrative: Boolean(raw.coverIsIllustrative) }
          : {}),
        address: String(raw.address || ''),
        phone: String(raw.phone || ''),
        whatsapp: String(raw.whatsapp || ''),
        openingHoursText: String(raw.openingHoursText || ''),
        schedule: Array.isArray(raw.schedule) ? raw.schedule : [],
        forceStatus: (raw.forceStatus as RestaurantProfile['forceStatus']) || 'auto',
        specialNotices: Array.isArray(raw.specialNotices) ? raw.specialNotices.map(String) : [],
        pricingDisclaimer: raw.pricingDisclaimer ? String(raw.pricingDisclaimer) : '',
        deliveryConfig: raw.deliveryConfig as RestaurantProfile['deliveryConfig'],
        adminEmails: [],
        defaultMenuId: String(raw.defaultMenuId || 'menu-principal'),
        active: raw.active !== false,
        isDefault: Boolean(raw.isDefault),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, restaurantsPath);
  }

  return result;
}

export function subscribeAuthenticatedAdminChanges(
  user: User,
  onSettingsUpdate: (settings: Partial<SiteSettings>) => void
): Unsubscribe {
  if (!isVerifiedBootstrappedAdmin(user)) {
    return () => undefined;
  }
  const path = 'site_content/settings';
  return onSnapshot(
    doc(db, 'site_content', 'settings'),
    (snap) => {
      if (!isVerifiedBootstrappedAdmin(user) || !snap.exists()) return;
      const data = snap.data();
      if (data && typeof data.settings === 'object' && data.settings !== null) {
        onSettingsUpdate(data.settings as Partial<SiteSettings>);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function pushSettingsToCloud(user: User, settings: SiteSettings): Promise<void> {
  const uid = toSafeFirestoreId(user.uid, 'admin');
  const path = 'site_content/settings';
  const ref = doc(db, 'site_content', 'settings');
  const cleanSettings = sanitizeSettingsMap(settings);

  try {
    const fitted = await prepareFirestoreDocPayload({ settings: cleanSettings });
    const existing = await getDoc(ref);
    const existingData = existing.exists() ? existing.data() : null;
    const hasValidMeta =
      Boolean(existingData) &&
      existingData?.id === 'settings' &&
      Boolean(existingData?.createdAt);

    if (!existing.exists() || !hasValidMeta) {
      await setDoc(ref, {
        id: 'settings',
        settings: fitted.settings,
        updatedBy: uid,
        createdAt: existingData?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        settings: fitted.settings,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushCategoryToCloud(
  user: User,
  category: ExperienceCategoryConfig
): Promise<void> {
  const uid = toSafeFirestoreId(user.uid, 'admin');
  const catId = toSafeFirestoreId(category.id, 'cat');
  const path = `experience_categories/${catId}`;
  const ref = doc(db, 'experience_categories', catId);

  const categoryOrderMap: Record<ExperienceCategoryId, number> = {
    roteiros: 1,
    gastronomia: 2,
    cultura: 3,
    natureza: 4,
  };

  try {
    const existing = await getDoc(ref);
    const payload = {
      title: clampString(category.title || catId, 100),
      shortDesc: clampString(category.subtitle || category.title || catId, 240),
      modalTitle: clampString(category.modalTitle || category.title || catId, 120),
      modalSubtitle: clampString(category.modalSubtitle || category.subtitle || catId, 320),
      ordem: categoryOrderMap[category.id] ?? 0,
      published: true,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };

    if (!existing.exists()) {
      await setDoc(ref, {
        id: catId,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushExperienceItemToCloud(
  user: User,
  item: ExperienceCategoryItem
): Promise<void> {
  const uid = toSafeFirestoreId(user.uid, 'admin');
  const itemId = toSafeFirestoreId(item._id, 'exp');
  const path = `experience_items/${itemId}`;
  const ref = doc(db, 'experience_items', itemId);
  const fotos = (item.fotos || [])
    .filter((f) => typeof f === 'string' && f.trim().length > 0)
    .slice(0, 12)
    .map((f) => clampString(f, 450000));

  try {
    const existing = await getDoc(ref);
    const rawFields: Record<string, unknown> = {
      categoryId: item.categoryId,
      nome: clampString(String(item.nome || '').trim() || 'Experiência', 140),
      subtitulo: clampString(item.subtitulo || '', 160),
      descricao: clampString(item.descricao || '', 2000),
      detalhe: clampString(item.detalhe || '', 200),
      preco:
        item.preco !== undefined && item.preco !== null && item.preco !== ''
          ? clampString(item.preco, 60)
          : '',
      fotos:
        fotos.length > 0
          ? fotos
          : item.foto
          ? [clampString(item.foto, 450000)]
          : [],
      ativo: item.ativo !== false,
      ordem: Number.isFinite(Number(item.ordem)) ? Math.max(0, Number(item.ordem)) : 0,
      updatedBy: uid,
    };

    const fittedFields = await prepareFirestoreDocPayload(rawFields);

    if (!existing.exists()) {
      await setDoc(ref, {
        _id: itemId,
        ...fittedFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...fittedFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteExperienceItemFromCloud(id: string): Promise<void> {
  const itemId = toSafeFirestoreId(id, 'exp');
  const path = `experience_items/${itemId}`;
  try {
    await deleteDoc(doc(db, 'experience_items', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function pushCatalogItemToCloud(
  user: User,
  collectionName: CollectionName,
  item: any
): Promise<void> {
  const uid = toSafeFirestoreId(user.uid, 'admin');
  const itemId = toSafeFirestoreId(item._id, collectionName);
  const path = `catalog_items/${itemId}`;
  const ref = doc(db, 'catalog_items', itemId);

  const sanitizedPayload: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(item || {}).slice(0, 40)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      sanitizedPayload[k] = stripUndefinedDeep(
        v.slice(0, 20).map((entry) =>
          typeof entry === 'string' ? clampString(entry, 450000) : entry
        )
      );
    } else if (typeof v === 'string') {
      sanitizedPayload[k] = clampString(v, 450000);
    } else {
      sanitizedPayload[k] = stripUndefinedDeep(v);
    }
  }

  try {
    const fitted = await prepareFirestoreDocPayload({ payload: sanitizedPayload });
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        _id: itemId,
        collection: collectionName,
        payload: fitted.payload,
        ativo: item.ativo !== false,
        ordem: Number.isFinite(Number(item.ordem)) ? Math.max(0, Number(item.ordem)) : 0,
        updatedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        payload: fitted.payload,
        ativo: item.ativo !== false,
        ordem: Number.isFinite(Number(item.ordem)) ? Math.max(0, Number(item.ordem)) : 0,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCatalogItemFromCloud(id: string): Promise<void> {
  const itemId = toSafeFirestoreId(id, 'item');
  const path = `catalog_items/${itemId}`;
  try {
    await deleteDoc(doc(db, 'catalog_items', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function pushDigitalMenuToCloud(user: User, menu: DigitalMenu): Promise<void> {
  const uid = toSafeFirestoreId(user.uid, 'admin');
  const menuId = toSafeFirestoreId(menu.id, 'menu');
  const path = `digital_menus/${menuId}`;
  const ref = doc(db, 'digital_menus', menuId);

  const sanitizedCategories = (menu.categories || []).slice(0, 40).map((cat, idx) => ({
    id: toSafeFirestoreId(cat.id, `cat-${idx + 1}`),
    name: clampString(cat.name || `Categoria ${idx + 1}`, 100),
    order: Number.isFinite(Number(cat.order)) ? Math.max(0, Number(cat.order)) : idx + 1,
    visible: cat.visible !== false,
    ...(cat.subtitle ? { subtitle: clampString(cat.subtitle, 220) } : {}),
    ...(cat.image && cat.image.length <= 1024 ? { image: cat.image } : {}),
    ...(cat.requiresAge18 ? { requiresAge18: true } : {}),
    ...(cat.specialNotice ? { specialNotice: clampString(cat.specialNotice, 260) } : {}),
  }));

  const sanitizedItems = (menu.items || []).slice(0, 200).map((item, idx) => ({
    id: toSafeFirestoreId(item.id, `item-${idx + 1}`),
    categoryId: clampString(item.categoryId || '', 128),
    name: clampString(item.name || 'Item', 140),
    description: clampString(item.description || '', 1000),
    price: Number.isFinite(Number(item.price)) ? Math.max(0, Number(item.price)) : 0,
    photo: clampString(item.photo || '', 450000),
    ...(item.photoCrop ? { photoCrop: stripUndefinedDeep(item.photoCrop) } : {}),
    ...(item.photoIsIllustrative !== undefined
      ? { photoIsIllustrative: Boolean(item.photoIsIllustrative) }
      : {}),
    available: item.available !== false,
    order: Number.isFinite(Number(item.order)) ? Math.max(0, Number(item.order)) : idx + 1,
    ...(Array.isArray(item.variations)
      ? { variations: stripUndefinedDeep(item.variations.slice(0, 12)) }
      : {}),
    ...(Array.isArray(item.flavors)
      ? { flavors: item.flavors.slice(0, 20).map((f) => clampString(f, 80)) }
      : {}),
    ...(Array.isArray(item.milkOptions)
      ? { milkOptions: stripUndefinedDeep(item.milkOptions.slice(0, 6)) }
      : {}),
    ...(Array.isArray(item.accompaniments)
      ? { accompaniments: item.accompaniments.slice(0, 20).map((a) => clampString(a, 100)) }
      : {}),
    ...(item.customizableAccompaniments ? { customizableAccompaniments: true } : {}),
    ...(Array.isArray(item.addons)
      ? { addons: stripUndefinedDeep(item.addons.slice(0, 20)) }
      : {}),
    ...(item.requiresAge18 ? { requiresAge18: true } : {}),
    ...(item.isFeatured ? { isFeatured: true } : {}),
    ...(item.availabilityRule
      ? { availabilityRule: stripUndefinedDeep(item.availabilityRule) }
      : {}),
  }));

  const sanitizedMenuImages = (menu.menuImages || [])
    .filter((img) => img && typeof img.url === 'string' && img.url.trim().length > 0)
    .slice(0, 25)
    .map((img, idx) => ({
      id: toSafeFirestoreId(img.id, `mimg-${idx + 1}`),
      url: clampString(img.url.trim(), 450000),
      ...(img.caption ? { caption: clampString(img.caption, 200) } : {}),
      ...(img.crop ? { crop: stripUndefinedDeep(img.crop) } : {}),
      order: Number.isFinite(Number(img.order)) ? Math.max(0, Number(img.order)) : idx + 1,
    }));

  const rawPayload: Record<string, unknown> = {
    ...(menu.restaurantId ? { restaurantId: toSafeFirestoreId(menu.restaurantId, 'rest') } : {}),
    name: clampString(String(menu.name || '').trim() || 'Cardápio', 120),
    description: clampString(menu.description || '', 320),
    logo: clampString(menu.logo || '', 450000),
    active: menu.active !== false,
    isDefault: Boolean(menu.isDefault),
    theme: {
      primaryColor: clampString(menu.theme?.primaryColor || '#FFFFFF', 40),
      secondaryColor: clampString(menu.theme?.secondaryColor || '#B91C1C', 40),
      buttonColor: clampString(menu.theme?.buttonColor || '#B91C1C', 40),
      highlightColor: clampString(menu.theme?.highlightColor || '#FEF2F2', 40),
      textColor: clampString(menu.theme?.textColor || '#1F2937', 40),
    },
    categories: sanitizedCategories,
    items: sanitizedItems,
    menuImages: sanitizedMenuImages,
    updatedBy: uid,
  };

  try {
    const fittedPayload = await prepareFirestoreDocPayload(rawPayload);
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: menuId,
        ...fittedPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...fittedPayload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushRestaurantToCloud(
  user: User,
  restaurant: RestaurantProfile
): Promise<void> {
  const uid = toSafeFirestoreId(user.uid, 'admin');
  const restId = toSafeFirestoreId(restaurant.id, 'rest');
  const path = `restaurants/${restId}`;
  const ref = doc(db, 'restaurants', restId);

  const rawPayload: Record<string, unknown> = {
    slug: clampString(String(restaurant.slug || '').trim() || restId, 128),
    name: clampString(String(restaurant.name || '').trim() || 'Restaurante', 140),
    description: clampString(restaurant.description || '', 500),
    logo: clampString(restaurant.logo || '', 450000),
    ...(restaurant.logoCrop ? { logoCrop: stripUndefinedDeep(restaurant.logoCrop) } : {}),
    coverImage: clampString(restaurant.coverImage || '', 450000),
    ...(restaurant.coverCrop ? { coverCrop: stripUndefinedDeep(restaurant.coverCrop) } : {}),
    coverIsIllustrative: Boolean(restaurant.coverIsIllustrative),
    address: clampString(restaurant.address || '', 240),
    phone: clampString(restaurant.phone || '', 60),
    whatsapp: clampString(restaurant.whatsapp || '', 40),
    openingHoursText: clampString(restaurant.openingHoursText || '', 200),
    schedule: stripUndefinedDeep((restaurant.schedule || []).slice(0, 7)),
    forceStatus: restaurant.forceStatus || 'auto',
    specialNotices: (restaurant.specialNotices || []).slice(0, 10).map((n) => clampString(n, 240)),
    ...(restaurant.pricingDisclaimer
      ? { pricingDisclaimer: clampString(restaurant.pricingDisclaimer, 240) }
      : {}),
    deliveryConfig: stripUndefinedDeep({
      enabledModalities: restaurant.deliveryConfig?.enabledModalities || ['delivery', 'pickup', 'dine_in'],
      deliveryFee: Number(restaurant.deliveryConfig?.deliveryFee) || 0,
      freeDeliveryMin: Number(restaurant.deliveryConfig?.freeDeliveryMin) || 0,
      minOrderValue: Number(restaurant.deliveryConfig?.minOrderValue) || 0,
      servedRegions: (restaurant.deliveryConfig?.servedRegions || []).slice(0, 30),
      estimatedPrepMinutes: Number(restaurant.deliveryConfig?.estimatedPrepMinutes) || 40,
      acceptedPayments: restaurant.deliveryConfig?.acceptedPayments || ['pix', 'cash', 'debit', 'credit'],
      discountPercent: Number(restaurant.deliveryConfig?.discountPercent) || 0,
      ...(restaurant.deliveryConfig?.autoMessages
        ? { autoMessages: restaurant.deliveryConfig.autoMessages }
        : {}),
    }),
    defaultMenuId: clampString(restaurant.defaultMenuId || 'menu-principal', 128),
    active: restaurant.active !== false,
    isDefault: Boolean(restaurant.isDefault),
    updatedBy: uid,
  };

  try {
    const fittedPayload = await prepareFirestoreDocPayload(rawPayload);
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: restId,
        ...fittedPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...fittedPayload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDigitalMenuFromCloud(menuId: string): Promise<void> {
  const safeId = toSafeFirestoreId(menuId, 'menu');
  const path = `digital_menus/${safeId}`;
  try {
    await deleteDoc(doc(db, 'digital_menus', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncEntireAppDataToCloud(user: User, appData: AppData): Promise<void> {
  // 1. Seed/update categories first so parent exists() invariant holds on experience_items
  for (const category of appData.experienceCategories || []) {
    await pushCategoryToCloud(user, category);
  }

  // 2. Settings
  await pushSettingsToCloud(user, appData.settings);

  // 3. Experience items
  for (const expItem of appData.experienceItems || []) {
    await pushExperienceItemToCloud(user, expItem);
  }

  // 4. Catalog collections
  const collections: CollectionName[] = ['packages', 'tours', 'stays', 'dishes', 'gallery', 'tests'];
  for (const col of collections) {
    for (const item of (appData[col] as any[]) || []) {
      await pushCatalogItemToCloud(user, col, item);
    }
  }

  // 5. Digital menus
  for (const menu of appData.digitalMenus || []) {
    await pushDigitalMenuToCloud(user, menu);
  }

  // 6. Restaurants
  for (const rest of appData.restaurants || []) {
    await pushRestaurantToCloud(user, rest);
  }
}
