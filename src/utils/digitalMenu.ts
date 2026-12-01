import { createWhatsAppLink } from '../config/whatsapp';
import {
  O_CAPOTE_CATEGORIES,
  O_CAPOTE_MENU,
} from '../data/oCapoteMenu';
import {
  DigitalMenu,
  DigitalMenuCategory,
  DigitalMenuItem,
  DigitalMenuTheme,
  MenuGalleryImage,
} from '../types';

export const DEFAULT_DIGITAL_MENU_THEME: DigitalMenuTheme = {
  primaryColor: '#FFFFFF',
  secondaryColor: '#B91C1C',
  buttonColor: '#B91C1C',
  highlightColor: '#FEF2F2',
  textColor: '#1F2937',
};

export const DEFAULT_MENU_CATEGORIES: DigitalMenuCategory[] = O_CAPOTE_CATEGORIES.map((c) => ({
  ...c,
}));

function cloneMenuItem(item: DigitalMenuItem, idx = 0): DigitalMenuItem {
  return {
    id: item.id || `mitem-${idx + 1}`,
    categoryId: item.categoryId || '',
    name: item.name || 'Item do cardápio',
    description: item.description || '',
    price: Number.isFinite(Number(item.price)) ? Math.max(0, Number(item.price)) : 0,
    photo: item.photo || '',
    ...(item.photoCrop ? { photoCrop: { ...item.photoCrop } } : {}),
    ...(item.photoIsIllustrative !== undefined
      ? { photoIsIllustrative: Boolean(item.photoIsIllustrative) }
      : {}),
    available: item.available !== false,
    order: Number.isFinite(Number(item.order)) ? Number(item.order) : idx + 1,
    ...(Array.isArray(item.variations)
      ? {
          variations: item.variations.map((v, vIdx) => ({
            id: v.id || `var-${vIdx + 1}`,
            label: v.label || 'Padrão',
            price: Number.isFinite(Number(v.price)) ? Math.max(0, Number(v.price)) : 0,
            ...(v.description ? { description: v.description } : {}),
            available: v.available !== false,
          })),
        }
      : {}),
    ...(Array.isArray(item.flavors) ? { flavors: [...item.flavors] } : {}),
    ...(Array.isArray(item.milkOptions)
      ? {
          milkOptions: item.milkOptions.map((m) => ({
            id: m.id,
            label: m.label,
            ...(m.priceDelta !== undefined ? { priceDelta: Number(m.priceDelta) } : {}),
            ...(m.priceByVariationId
              ? { priceByVariationId: { ...m.priceByVariationId } }
              : {}),
          })),
        }
      : {}),
    ...(Array.isArray(item.accompaniments)
      ? { accompaniments: [...item.accompaniments] }
      : {}),
    ...(item.customizableAccompaniments !== undefined
      ? { customizableAccompaniments: Boolean(item.customizableAccompaniments) }
      : {}),
    ...(Array.isArray(item.addons)
      ? {
          addons: item.addons.map((a, aIdx) => ({
            id: a.id || `addon-${aIdx + 1}`,
            name: a.name || 'Adicional',
            price: Number.isFinite(Number(a.price)) ? Math.max(0, Number(a.price)) : 0,
            available: a.available !== false,
            ...(a.maxQty !== undefined ? { maxQty: Number(a.maxQty) } : {}),
          })),
        }
      : {}),
    ...(item.requiresAge18 !== undefined ? { requiresAge18: Boolean(item.requiresAge18) } : {}),
    ...(item.isFeatured !== undefined ? { isFeatured: Boolean(item.isFeatured) } : {}),
    ...(item.availabilityRule ? { availabilityRule: { ...item.availabilityRule } } : {}),
  };
}

function cloneCategory(cat: DigitalMenuCategory, idx = 0): DigitalMenuCategory {
  return {
    id: cat.id || `cat-${idx + 1}`,
    name: cat.name || `Categoria ${idx + 1}`,
    order: Number.isFinite(Number(cat.order)) ? Number(cat.order) : idx + 1,
    visible: cat.visible !== false,
    ...(cat.subtitle ? { subtitle: cat.subtitle } : {}),
    ...(cat.image ? { image: cat.image } : {}),
    ...(cat.requiresAge18 !== undefined ? { requiresAge18: Boolean(cat.requiresAge18) } : {}),
    ...(cat.specialNotice ? { specialNotice: cat.specialNotice } : {}),
  };
}

function cloneMenuImage(img: MenuGalleryImage, idx = 0): MenuGalleryImage {
  return {
    id: img.id || `mimg-${idx + 1}`,
    url: String(img.url || '').trim(),
    ...(img.caption ? { caption: String(img.caption) } : {}),
    ...(img.crop ? { crop: { ...img.crop } } : {}),
    order: Number.isFinite(Number(img.order)) ? Number(img.order) : idx + 1,
  };
}

export const DEFAULT_DIGITAL_MENUS: DigitalMenu[] = [
  {
    ...O_CAPOTE_MENU,
    categories: O_CAPOTE_MENU.categories.map((c, i) => cloneCategory(c, i)),
    items: O_CAPOTE_MENU.items.map((item, i) => cloneMenuItem(item, i)),
    menuImages: (O_CAPOTE_MENU.menuImages || []).map((img, i) => cloneMenuImage(img, i)),
  },
];

export function cloneDigitalMenuTheme(theme?: Partial<DigitalMenuTheme>): DigitalMenuTheme {
  return {
    primaryColor: theme?.primaryColor?.trim() || DEFAULT_DIGITAL_MENU_THEME.primaryColor,
    secondaryColor: theme?.secondaryColor?.trim() || DEFAULT_DIGITAL_MENU_THEME.secondaryColor,
    buttonColor: theme?.buttonColor?.trim() || DEFAULT_DIGITAL_MENU_THEME.buttonColor,
    highlightColor: theme?.highlightColor?.trim() || DEFAULT_DIGITAL_MENU_THEME.highlightColor,
    textColor: theme?.textColor?.trim() || DEFAULT_DIGITAL_MENU_THEME.textColor,
  };
}

export function normalizeDigitalMenus(rawMenus?: DigitalMenu[] | null): DigitalMenu[] {
  if (!Array.isArray(rawMenus) || rawMenus.length === 0) {
    return DEFAULT_DIGITAL_MENUS.map((m) => ({
      ...m,
      theme: cloneDigitalMenuTheme(m.theme),
      categories: m.categories.map((c, idx) => cloneCategory(c, idx)),
      items: m.items.map((i, idx) => cloneMenuItem(i, idx)),
      menuImages: (m.menuImages || []).map((img, idx) => cloneMenuImage(img, idx)),
    }));
  }

  return rawMenus.map((menu, index) => ({
    id: menu.id || `menu-${index + 1}`,
    ...(menu.restaurantId ? { restaurantId: menu.restaurantId } : {}),
    name: menu.name || `Cardápio ${index + 1}`,
    description: menu.description || '',
    logo: menu.logo || '',
    active: menu.active !== false,
    isDefault: Boolean(menu.isDefault),
    theme: cloneDigitalMenuTheme(menu.theme),
    categories: Array.isArray(menu.categories)
      ? menu.categories.map((cat, idx) => cloneCategory(cat, idx)).sort((a, b) => a.order - b.order)
      : [],
    items: Array.isArray(menu.items)
      ? menu.items.map((item, idx) => cloneMenuItem(item, idx)).sort((a, b) => a.order - b.order)
      : [],
    menuImages: Array.isArray(menu.menuImages)
      ? menu.menuImages
          .map((img, idx) => cloneMenuImage(img, idx))
          .filter((img) => img.url.length > 0)
          .sort((a, b) => a.order - b.order)
      : [],
    updatedAt: menu.updatedAt,
  }));
}

/**
 * Ensures legacy starter menus and untouched seeded cap-* starter items are
 * cleared so the restaurant menu starts clean as a space for custom menu items
 * and uploaded images, while preserving any custom products (non-cap-* or with uploaded photo)
 * and any uploaded menuImages.
 */
export function upgradeStarterDigitalMenus(menus: DigitalMenu[]): DigitalMenu[] {
  const oCapoteDefault = DEFAULT_DIGITAL_MENUS[0];

  const isLegacySingleStarter =
    menus.length === 1 &&
    menus[0].id === 'menu-principal' &&
    menus[0].items.length <= 15 &&
    menus[0].items.every((item) => !item.photo) &&
    !(menus[0].menuImages && menus[0].menuImages.length > 0);

  if (isLegacySingleStarter) {
    return [
      {
        ...oCapoteDefault,
        theme: cloneDigitalMenuTheme(oCapoteDefault.theme),
        categories: oCapoteDefault.categories.map((c, idx) => cloneCategory(c, idx)),
        items: [],
        menuImages: [],
      },
    ];
  }

  const sanitized = menus.map((menu) => ({
    ...menu,
    items: (menu.items || []).filter((item) => !(item.id.startsWith('cap-') && !item.photo)),
    menuImages: Array.isArray(menu.menuImages)
      ? menu.menuImages.map((img, idx) => cloneMenuImage(img, idx))
      : [],
  }));

  const hasOCapote = sanitized.some((m) => m.id === oCapoteDefault.id);

  if (!hasOCapote && !sanitized.some((m) => m.id === 'menu-principal')) {
    return [
      {
        ...oCapoteDefault,
        isDefault: !sanitized.some((m) => m.isDefault),
        categories: oCapoteDefault.categories.map((c, idx) => cloneCategory(c, idx)),
        items: [],
        menuImages: [],
      },
      ...sanitized,
    ];
  }

  return sanitized;
}

export function resolveActiveDigitalMenus(menus: DigitalMenu[]): DigitalMenu[] {
  return menus
    .filter((m) => m.active !== false)
    .sort((a, b) => {
      if (a.isDefault && !b.isDefault) return -1;
      if (!a.isDefault && b.isDefault) return 1;
      return a.name.localeCompare(b.name, 'pt-BR');
    });
}

export function resolveDisplayDigitalMenu(
  menus: DigitalMenu[],
  preferredMenuId?: string | null
): DigitalMenu | null {
  const activeMenus = resolveActiveDigitalMenus(menus);
  if (activeMenus.length === 0) return null;
  if (preferredMenuId) {
    const match = activeMenus.find((m) => m.id === preferredMenuId);
    if (match) return match;
  }
  return activeMenus.find((m) => m.isDefault) || activeMenus[0];
}

export function duplicateDigitalMenu(
  source: DigitalMenu,
  existingMenus: DigitalMenu[]
): DigitalMenu {
  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const newId = `menu-${suffix}`;

  const categoryIdMap = new Map<string, string>();
  const clonedCategories: DigitalMenuCategory[] = source.categories.map((cat, idx) => {
    const newCatId = `cat-${suffix}-${idx + 1}`;
    categoryIdMap.set(cat.id, newCatId);
    return {
      ...cloneCategory(cat, idx),
      id: newCatId,
    };
  });

  const clonedItems: DigitalMenuItem[] = source.items.map((item, idx) => ({
    ...cloneMenuItem(item, idx),
    id: `mitem-${suffix}-${idx + 1}`,
    categoryId: categoryIdMap.get(item.categoryId) || item.categoryId,
  }));

  const clonedMenuImages: MenuGalleryImage[] = (source.menuImages || []).map((img, idx) => ({
    ...cloneMenuImage(img, idx),
    id: `mimg-${suffix}-${idx + 1}`,
  }));

  const baseCopyName = `Cópia de ${source.name}`;
  const duplicateCount = existingMenus.filter((m) =>
    m.name.startsWith(baseCopyName)
  ).length;
  const finalName =
    duplicateCount > 0 ? `${baseCopyName} (${duplicateCount + 1})` : baseCopyName;

  return {
    id: newId,
    ...(source.restaurantId ? { restaurantId: source.restaurantId } : {}),
    name: finalName,
    description: source.description || '',
    logo: source.logo || '',
    active: source.active,
    isDefault: false,
    theme: cloneDigitalMenuTheme(source.theme),
    categories: clonedCategories,
    items: clonedItems,
    menuImages: clonedMenuImages,
    updatedAt: new Date().toISOString(),
  };
}

export function setDefaultDigitalMenu(
  menus: DigitalMenu[],
  targetMenuId: string
): DigitalMenu[] {
  return menus.map((menu) =>
    menu.id === targetMenuId
      ? { ...menu, active: true, isDefault: true }
      : { ...menu, isDefault: false }
  );
}

export function reorderMenuCategories(
  categories: DigitalMenuCategory[],
  categoryId: string,
  direction: 'up' | 'down'
): DigitalMenuCategory[] {
  const sorted = [...categories]
    .sort((a, b) => a.order - b.order)
    .map((c, i) => ({ ...c, order: i + 1 }));
  const idx = sorted.findIndex((c) => c.id === categoryId);
  if (idx === -1) return sorted;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= sorted.length) return sorted;

  const swapped = [...sorted];
  const temp = swapped[idx];
  swapped[idx] = swapped[targetIdx];
  swapped[targetIdx] = temp;

  return swapped.map((c, i) => ({ ...c, order: i + 1 }));
}

export interface MenuSelectionEntry {
  item: DigitalMenuItem;
  quantity: number;
  note?: string;
}

export function calculateDigitalMenuSelectionSubtotal(
  entries: MenuSelectionEntry[]
): number {
  return entries.reduce(
    (sum, entry) => sum + Math.max(0, entry.item.price) * Math.max(0, entry.quantity),
    0
  );
}

export function formatMenuPriceBrl(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
    .format(safe)
    .replace(/\u00a0/g, ' ');
}

export interface RestaurantWhatsAppMessageParams {
  menuName: string;
  entries: MenuSelectionEntry[];
  customerName?: string;
  preferredDate?: string;
  generalNotes?: string;
}

export function buildRestaurantMenuWhatsAppMessage(
  params: RestaurantWhatsAppMessageParams
): string {
  const lines: string[] = [
    `Olá! Gostaria de enviar uma solicitação de itens do *${params.menuName}* (Raízes da Ilha).`,
  ];

  if (params.customerName?.trim()) {
    lines.push('', `*Cliente:* ${params.customerName.trim()}`);
  }
  if (params.preferredDate?.trim()) {
    lines.push(`*Data desejada:* ${params.preferredDate.trim()}`);
  }

  if (params.entries.length > 0) {
    lines.push('', '*Itens selecionados no cardápio:*');
    for (const entry of params.entries) {
      const lineTotal = entry.item.price * entry.quantity;
      const line = `• ${entry.quantity}x ${entry.item.name} (${formatMenuPriceBrl(lineTotal)})`;
      lines.push(line);
      if (entry.note?.trim()) {
        lines.push(`  _Obs. do prato:_ ${entry.note.trim()}`);
      }
    }
    const subtotal = calculateDigitalMenuSelectionSubtotal(params.entries);
    lines.push('', `*Subtotal estimado do restaurante:* ${formatMenuPriceBrl(subtotal)}`);
  } else {
    lines.push('', 'Ainda não selecionei pratos específicos e gostaria de consultar o cardápio.');
  }

  if (params.generalNotes?.trim()) {
    lines.push('', `*Observações gerais:* ${params.generalNotes.trim()}`);
  }

  lines.push(
    '',
    'Observação: esta é uma solicitação prévia sujeita à confirmação de disponibilidade pela equipe do restaurante.'
  );

  return lines.join('\n');
}

export function buildRestaurantMenuWhatsAppUrl(
  params: RestaurantWhatsAppMessageParams,
  customWhatsAppNumber?: string
): string {
  return createWhatsAppLink(buildRestaurantMenuWhatsAppMessage(params), customWhatsAppNumber);
}

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function validateImageFileClient(file: File): { valid: boolean; error?: string } {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    return {
      valid: false,
      error: 'Formato não permitido. Utilize imagens reais em JPG, PNG ou WebP.',
    };
  }
  if (file.size > 10 * 1024 * 1024) {
    return {
      valid: false,
      error: 'A imagem selecionada é muito grande (máximo 10 MB antes da otimização).',
    };
  }
  return { valid: true };
}
