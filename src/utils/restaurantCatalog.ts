import { createWhatsAppLink } from '../config/whatsapp';
import {
  DEFAULT_RESTAURANTS,
  DEFAULT_WEEKDAY_SCHEDULE,
  O_CAPOTE_RESTAURANT,
} from '../data/oCapoteMenu';
import {
  DigitalMenu,
  DigitalMenuCategory,
  DigitalMenuItem,
  FulfillmentType,
  PaymentMethodType,
  RestaurantCartItem,
  RestaurantCartItemAddon,
  RestaurantDeliveryConfig,
  RestaurantOrder,
  RestaurantProfile,
} from '../types';
import { formatMenuPriceBrl } from './digitalMenu';

export function normalizeRestaurants(raw?: RestaurantProfile[] | null): RestaurantProfile[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_RESTAURANTS.map((r) => structuredClone(r));
  }
  return raw.map((rest, idx) => ({
    ...O_CAPOTE_RESTAURANT,
    ...rest,
    id: rest.id || `rest-${idx + 1}`,
    slug: rest.slug || `restaurante-${idx + 1}`,
    schedule:
      Array.isArray(rest.schedule) && rest.schedule.length === 7
        ? rest.schedule.map((s) => ({ ...s }))
        : DEFAULT_WEEKDAY_SCHEDULE.map((s) => ({ ...s })),
    specialNotices: Array.isArray(rest.specialNotices) ? [...rest.specialNotices] : [],
    adminEmails: Array.isArray(rest.adminEmails)
      ? rest.adminEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean)
      : ['kauezt1@gmail.com'],
    deliveryConfig: {
      ...O_CAPOTE_RESTAURANT.deliveryConfig,
      ...(rest.deliveryConfig || {}),
      minOrderValue: Number(rest.deliveryConfig?.minOrderValue) || 0,
      enabledModalities:
        Array.isArray(rest.deliveryConfig?.enabledModalities) &&
        rest.deliveryConfig.enabledModalities.length > 0
          ? rest.deliveryConfig.enabledModalities
          : ['delivery', 'pickup', 'dine_in'],
      servedRegions: Array.isArray(rest.deliveryConfig?.servedRegions)
        ? rest.deliveryConfig.servedRegions
        : [],
      acceptedPayments:
        Array.isArray(rest.deliveryConfig?.acceptedPayments) &&
        rest.deliveryConfig.acceptedPayments.length > 0
          ? rest.deliveryConfig.acceptedPayments
          : ['pix', 'cash', 'debit', 'credit'],
    },
  }));
}

function parseHHMMToMinutes(hhmm: string): number | null {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || '').trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function getSaoPauloTimeParts(date: Date): { day: number; minutes: number; hhmm: string } {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Fortaleza',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(date);
    const weekdayStr = parts.find((p) => p.type === 'weekday')?.value || 'Mon';
    const hourStr = parts.find((p) => p.type === 'hour')?.value || '12';
    const minStr = parts.find((p) => p.type === 'minute')?.value || '00';
    const dayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const hour = Number(hourStr) % 24;
    const min = Number(minStr);
    return {
      day: dayMap[weekdayStr] ?? date.getDay(),
      minutes: hour * 60 + min,
      hhmm: `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
    };
  } catch {
    const hour = date.getHours();
    const min = date.getMinutes();
    return {
      day: date.getDay(),
      minutes: hour * 60 + min,
      hhmm: `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
    };
  }
}

export interface RestaurantOpenStatus {
  isOpen: boolean;
  label: 'Aberto agora' | 'Fechado no momento';
  detail: string;
}

export function isRestaurantOpenNow(
  restaurant: Pick<RestaurantProfile, 'forceStatus' | 'schedule' | 'openingHoursText'>,
  now: Date = new Date()
): RestaurantOpenStatus {
  if (restaurant.forceStatus === 'open') {
    return {
      isOpen: true,
      label: 'Aberto agora',
      detail: 'Aberto conforme status atualizado pelo estabelecimento',
    };
  }
  if (restaurant.forceStatus === 'closed') {
    return {
      isOpen: false,
      label: 'Fechado no momento',
      detail: 'Fechado temporariamente pelo estabelecimento',
    };
  }

  const { day, minutes } = getSaoPauloTimeParts(now);
  const todayRule = restaurant.schedule?.find((s) => s.day === day);
  if (!todayRule || !todayRule.open) {
    return {
      isOpen: false,
      label: 'Fechado no momento',
      detail: restaurant.openingHoursText || 'Consulte o horário de funcionamento',
    };
  }

  const startMin = parseHHMMToMinutes(todayRule.start);
  const endMin = parseHHMMToMinutes(todayRule.end);
  if (startMin === null || endMin === null) {
    return {
      isOpen: false,
      label: 'Fechado no momento',
      detail: restaurant.openingHoursText,
    };
  }

  const openNow =
    startMin <= endMin
      ? minutes >= startMin && minutes < endMin
      : minutes >= startMin || minutes < endMin;

  return {
    isOpen: openNow,
    label: openNow ? 'Aberto agora' : 'Fechado no momento',
    detail: `Hoje: ${todayRule.start} às ${todayRule.end}`,
  };
}

export interface ItemAvailabilityStatus {
  available: boolean;
  badge?: string;
  reason?: string;
}

export function isMenuItemAvailableNow(
  item: DigitalMenuItem,
  category?: DigitalMenuCategory,
  now: Date = new Date()
): ItemAvailabilityStatus {
  if (category && category.visible === false) {
    return { available: false, badge: 'Indisponível', reason: 'Categoria oculta no momento.' };
  }
  if (item.available === false) {
    return { available: false, badge: 'Esgotado', reason: 'Produto indisponível no momento.' };
  }

  const rule = item.availabilityRule;
  if (rule) {
    if (rule.pausedUntil) {
      const pausedMs = Date.parse(rule.pausedUntil);
      if (Number.isFinite(pausedMs) && pausedMs > now.getTime()) {
        return {
          available: false,
          badge: 'Pausado',
          reason: 'Item pausado temporariamente pelo restaurante.',
        };
      }
    }

    const { day, minutes } = getSaoPauloTimeParts(now);
    if (Array.isArray(rule.daysOfWeek) && rule.daysOfWeek.length > 0 && !rule.daysOfWeek.includes(day)) {
      return {
        available: false,
        badge: 'Indisponível hoje',
        reason: 'Disponível somente em dias específicos da semana.',
      };
    }

    if (rule.startTime && rule.endTime) {
      const startMin = parseHHMMToMinutes(rule.startTime);
      const endMin = parseHHMMToMinutes(rule.endTime);
      if (startMin !== null && endMin !== null) {
        const inside =
          startMin <= endMin
            ? minutes >= startMin && minutes <= endMin
            : minutes >= startMin || minutes <= endMin;
        if (!inside) {
          return {
            available: false,
            badge: `Das ${rule.startTime} às ${rule.endTime}`,
            reason: `Disponível das ${rule.startTime} às ${rule.endTime}.`,
          };
        }
      }
    }
  }

  return { available: true };
}

export function getStartingPriceForItem(item: DigitalMenuItem): number {
  const prices: number[] = [];
  if (Array.isArray(item.variations) && item.variations.length > 0) {
    for (const v of item.variations) {
      if (v.available === false) continue;
      if (Array.isArray(item.milkOptions) && item.milkOptions.length > 0) {
        for (const m of item.milkOptions) {
          const override = m.priceByVariationId?.[v.id];
          const val = override !== undefined ? override : v.price + (m.priceDelta || 0);
          if (Number.isFinite(val) && val > 0) prices.push(val);
        }
      } else if (Number.isFinite(v.price) && v.price > 0) {
        prices.push(v.price);
      }
    }
  }
  if (prices.length > 0) {
    return Math.min(...prices);
  }
  return Math.max(0, Number(item.price) || 0);
}

export function itemHasVariationsOrOptions(item: DigitalMenuItem): boolean {
  return Boolean(
    (item.variations && item.variations.length > 0) ||
      (item.flavors && item.flavors.length > 0) ||
      (item.milkOptions && item.milkOptions.length > 0) ||
      (item.addons && item.addons.length > 0) ||
      (item.customizableAccompaniments && item.accompaniments && item.accompaniments.length > 0) ||
      item.requiresAge18
  );
}

export function resolveSelectedItemUnitPrice(
  item: DigitalMenuItem,
  selection: {
    variationId?: string;
    milkOptionId?: string;
    addons?: Array<{ id: string; quantity: number }>;
  } = {}
): {
  unitPrice: number;
  basePrice: number;
  variationLabel?: string;
  milkOptionLabel?: string;
  resolvedAddons: RestaurantCartItemAddon[];
} {
  let basePrice = Math.max(0, Number(item.price) || 0);
  let variationLabel: string | undefined;
  let activeVariationId = selection.variationId;

  if (Array.isArray(item.variations) && item.variations.length > 0) {
    const matchedVar =
      item.variations.find((v) => v.id === selection.variationId && v.available !== false) ||
      item.variations.find((v) => v.available !== false) ||
      item.variations[0];
    if (matchedVar) {
      basePrice = Math.max(0, Number(matchedVar.price) || 0);
      variationLabel = matchedVar.label;
      activeVariationId = matchedVar.id;
    }
  }

  let milkOptionLabel: string | undefined;
  if (Array.isArray(item.milkOptions) && item.milkOptions.length > 0) {
    const matchedMilk =
      item.milkOptions.find((m) => m.id === selection.milkOptionId) || item.milkOptions[0];
    if (matchedMilk) {
      milkOptionLabel = matchedMilk.label;
      if (
        activeVariationId &&
        matchedMilk.priceByVariationId &&
        matchedMilk.priceByVariationId[activeVariationId] !== undefined
      ) {
        basePrice = Math.max(0, Number(matchedMilk.priceByVariationId[activeVariationId]) || 0);
      } else if (matchedMilk.priceDelta !== undefined) {
        basePrice = Math.max(0, basePrice + Number(matchedMilk.priceDelta));
      }
    }
  }

  const resolvedAddons: RestaurantCartItemAddon[] = [];
  let addonsSum = 0;
  if (Array.isArray(item.addons) && Array.isArray(selection.addons)) {
    for (const reqAddon of selection.addons) {
      const qty = Math.max(0, Math.min(10, Math.floor(Number(reqAddon.quantity) || 0)));
      if (qty <= 0) continue;
      const catalogAddon = item.addons.find(
        (a) => a.id === reqAddon.id && a.available !== false
      );
      if (!catalogAddon) continue;
      const addonPrice = Math.max(0, Number(catalogAddon.price) || 0);
      resolvedAddons.push({
        id: catalogAddon.id,
        name: catalogAddon.name,
        price: addonPrice,
        quantity: qty,
      });
      addonsSum += addonPrice * qty;
    }
  }

  const unitPrice = Number((basePrice + addonsSum).toFixed(2));
  return {
    unitPrice,
    basePrice,
    variationLabel,
    milkOptionLabel,
    resolvedAddons,
  };
}

export interface CartTotalsSummary {
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  total: number;
  hasAlcoholicItems: boolean;
}

export function calculateRestaurantCartTotals(
  items: Pick<RestaurantCartItem, 'unitPrice' | 'quantity' | 'requiresAge18'>[],
  deliveryConfig: RestaurantDeliveryConfig,
  fulfillmentType: FulfillmentType
): CartTotalsSummary {
  let subtotal = 0;
  let itemCount = 0;
  let hasAlcoholicItems = false;

  for (const item of items) {
    const qty = Math.max(0, Math.floor(Number(item.quantity) || 0));
    if (qty <= 0) continue;
    subtotal += Math.max(0, Number(item.unitPrice) || 0) * qty;
    itemCount += qty;
    if (item.requiresAge18) {
      hasAlcoholicItems = true;
    }
  }

  subtotal = Number(subtotal.toFixed(2));
  const discountPercent = Math.max(0, Math.min(80, Number(deliveryConfig.discountPercent) || 0));
  const discountAmount = Number(((subtotal * discountPercent) / 100).toFixed(2));

  let deliveryFee = 0;
  if (fulfillmentType === 'delivery' && itemCount > 0) {
    const baseFee = Math.max(0, Number(deliveryConfig.deliveryFee) || 0);
    const freeMin = Number(deliveryConfig.freeDeliveryMin) || 0;
    deliveryFee = freeMin > 0 && subtotal >= freeMin ? 0 : baseFee;
  }

  const total = Math.max(0, Number((subtotal - discountAmount + deliveryFee).toFixed(2)));
  return {
    itemCount,
    subtotal,
    deliveryFee,
    discountAmount,
    total,
    hasAlcoholicItems,
  };
}

export function validateAge18Requirement(
  hasAlcoholicItems: boolean,
  ageConfirmed18Plus: boolean,
  birthYear?: number | string,
  currentYear: number = new Date().getFullYear()
): { valid: boolean; error?: string } {
  if (!hasAlcoholicItems) return { valid: true };
  if (!ageConfirmed18Plus) {
    return {
      valid: false,
      error:
        'Para adicionar ou pedir bebidas alcoólicas, confirme que possui 18 anos ou mais (venda proibida para menores).',
    };
  }
  const parsedYear = Number(birthYear);
  if (!Number.isFinite(parsedYear) || parsedYear < 1900 || parsedYear > currentYear) {
    return {
      valid: false,
      error: 'Informe um ano de nascimento válido para verificação de maioridade (+18).',
    };
  }
  if (currentYear - Math.floor(parsedYear) < 18) {
    return {
      valid: false,
      error:
        'Venda e entrega de bebidas alcoólicas proibidas para menores de 18 anos.',
    };
  }
  return { valid: true };
}

export interface ReconcileCartResult {
  items: RestaurantCartItem[];
  priceUpdatedCount: number;
  removedNames: string[];
}

export function reconcileCartWithLiveCatalog(
  cart: RestaurantCartItem[],
  menus: DigitalMenu[],
  now: Date = new Date()
): ReconcileCartResult {
  const updated: RestaurantCartItem[] = [];
  let priceUpdatedCount = 0;
  const removedNames: string[] = [];

  for (const cartItem of cart) {
    const menu = menus.find((m) => m.id === cartItem.menuId);
    const liveDish = menu?.items.find((i) => i.id === cartItem.itemId);
    const liveCategory = menu?.categories.find((c) => c.id === liveDish?.categoryId);

    if (!menu || !liveDish || !isMenuItemAvailableNow(liveDish, liveCategory, now).available) {
      removedNames.push(cartItem.itemName);
      continue;
    }

    const resolved = resolveSelectedItemUnitPrice(liveDish, {
      variationId: cartItem.variationId,
      milkOptionId: cartItem.milkOptionId,
      addons: cartItem.addons,
    });

    if (Math.abs(resolved.unitPrice - cartItem.unitPrice) > 0.009) {
      priceUpdatedCount += 1;
    }

    updated.push({
      ...cartItem,
      itemName: liveDish.name,
      categoryName: liveCategory?.name || cartItem.categoryName,
      variationLabel: resolved.variationLabel ?? cartItem.variationLabel,
      milkOptionLabel: resolved.milkOptionLabel ?? cartItem.milkOptionLabel,
      addons: resolved.resolvedAddons,
      unitPrice: resolved.unitPrice,
      requiresAge18: Boolean(liveDish.requiresAge18 || liveCategory?.requiresAge18),
      photo: liveDish.photo || cartItem.photo,
    });
  }

  return {
    items: updated,
    priceUpdatedCount,
    removedNames,
  };
}

export const FULFILLMENT_LABELS: Record<FulfillmentType, string> = {
  delivery: 'Delivery (Entrega)',
  pickup: 'Retirada no estabelecimento',
  dine_in: 'Consumo no local',
};

export const PAYMENT_LABELS: Record<PaymentMethodType, string> = {
  pix: 'Pix',
  cash: 'Dinheiro',
  debit: 'Cartão de débito',
  credit: 'Cartão de crédito',
};

export function buildRestaurantOrderWhatsAppMessage(
  order: RestaurantOrder,
  restaurantName?: string
): string {
  const lines: string[] = [
    `Olá! Novo pedido *#${order.orderNumber}* para *${restaurantName || order.restaurantName}*`,
    '',
    `*Cliente:* ${order.customerName}`,
    `*Telefone:* ${order.customerPhone}`,
    `*Modalidade:* ${FULFILLMENT_LABELS[order.fulfillmentType]}`,
  ];

  if (order.fulfillmentType === 'delivery' && order.deliveryAddress) {
    lines.push(`*Endereço:* ${order.deliveryAddress}`);
    if (order.deliveryRegion) lines.push(`*Região/Bairro:* ${order.deliveryRegion}`);
    if (order.addressReference) lines.push(`*Referência:* ${order.addressReference}`);
  }

  lines.push('', '*Itens do pedido:*');
  for (const item of order.items) {
    const details: string[] = [];
    if (item.variationLabel) details.push(item.variationLabel);
    if (item.flavor) details.push(`Sabor: ${item.flavor}`);
    if (item.milkOptionLabel) details.push(item.milkOptionLabel);
    const suffix = details.length > 0 ? ` (${details.join(' · ')})` : '';
    lines.push(
      `• ${item.quantity}x ${item.itemName}${suffix} — ${formatMenuPriceBrl(item.lineTotal)}`
    );
    if (item.removedAccompaniments && item.removedAccompaniments.length > 0) {
      lines.push(`  _Retirar:_ ${item.removedAccompaniments.join(', ')}`);
    }
    if (item.addons && item.addons.length > 0) {
      lines.push(
        `  _Adicionais:_ ${item.addons
          .map((a) => `${a.quantity}x ${a.name} (${formatMenuPriceBrl(a.price * a.quantity)})`)
          .join(', ')}`
      );
    }
    if (item.notes?.trim()) {
      lines.push(`  _Obs.:_ ${item.notes.trim()}`);
    }
  }

  lines.push('', `*Subtotal:* ${formatMenuPriceBrl(order.subtotal)}`);
  if (order.deliveryFee > 0) {
    lines.push(`*Taxa de entrega:* ${formatMenuPriceBrl(order.deliveryFee)}`);
  } else if (order.fulfillmentType === 'delivery') {
    lines.push('*Taxa de entrega:* Grátis');
  }
  if (order.discountAmount > 0) {
    lines.push(`*Desconto:* -${formatMenuPriceBrl(order.discountAmount)}`);
  }
  lines.push(`*TOTAL DO PEDIDO:* ${formatMenuPriceBrl(order.total)}`);

  let paymentLine = `*Forma de pagamento:* ${PAYMENT_LABELS[order.paymentMethod]}`;
  if (order.paymentMethod === 'cash' && order.cashChangeFor && order.cashChangeFor > 0) {
    paymentLine += ` (troco para ${formatMenuPriceBrl(order.cashChangeFor)})`;
  }
  lines.push(paymentLine);

  if (order.items.some((i) => i.requiresAge18)) {
    lines.push('*Verificação +18:* Cliente declarou ser maior de 18 anos para bebida alcoólica.');
  }
  if (order.generalNotes?.trim()) {
    lines.push(`*Observações gerais:* ${order.generalNotes.trim()}`);
  }

  lines.push(
    '',
    '_Importante: o envio pelo WhatsApp encaminha o pedido para atendimento e não confirma pagamento online ou aceitação automática._'
  );

  return lines.join('\n');
}

export function buildRestaurantOrderWhatsAppUrl(
  order: RestaurantOrder,
  whatsappNumber?: string
): string {
  return createWhatsAppLink(
    buildRestaurantOrderWhatsAppMessage(order, order.restaurantName),
    whatsappNumber
  );
}
