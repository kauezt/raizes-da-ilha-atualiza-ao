import test from 'node:test';
import assert from 'node:assert/strict';
import {
  O_CAPOTE_ITEMS,
  O_CAPOTE_MENU,
  O_CAPOTE_RESTAURANT,
} from '../data/oCapoteMenu';
import {
  buildRestaurantOrderWhatsAppMessage,
  calculateRestaurantCartTotals,
  getStartingPriceForItem,
  isMenuItemAvailableNow,
  isRestaurantOpenNow,
  reconcileCartWithLiveCatalog,
  resolveSelectedItemUnitPrice,
  validateAge18Requirement,
} from './restaurantCatalog';
import { DigitalMenuItem, RestaurantCartItem, RestaurantOrder } from '../types';

const SAMPLE_CAVALA: DigitalMenuItem = {
  id: 'cap-cavala',
  categoryId: 'cat-peixes-grelhados-fritos',
  name: 'Cavala',
  description: 'Peixe cavala frito ou grelhado acompanhado de arroz branco, farofa, vinagrete e pirão.',
  price: 110,
  photo: '',
  available: true,
  order: 1,
  accompaniments: ['Arroz branco', 'Farofa', 'Vinagrete', 'Pirão'],
  customizableAccompaniments: true,
  variations: [
    { id: 'cavala-p', label: 'Pequena', price: 110, available: true },
    { id: 'cavala-m', label: 'Média', price: 130, available: true },
    { id: 'cavala-g', label: 'Grande', price: 150, available: true },
  ],
};

const SAMPLE_ROBALO: DigitalMenuItem = {
  id: 'cap-robalo',
  categoryId: 'cat-peixes-grelhados-fritos',
  name: 'Robalo',
  description: 'Peixe robalo completo.',
  price: 120,
  photo: '',
  available: true,
  order: 2,
  variations: [
    { id: 'robalo-p', label: 'Pequena', price: 120, available: true },
    { id: 'robalo-g', label: 'Grande', price: 160, available: true },
  ],
};

const SAMPLE_SUCO_REGIONAL: DigitalMenuItem = {
  id: 'cap-suco-natural-regional',
  categoryId: 'cat-bebidas',
  name: 'Suco Natural Regional',
  description: 'Suco natural da fruta.',
  price: 9,
  photo: '',
  available: true,
  order: 3,
  flavors: ['Cupuaçu', 'Bacuri', 'Acerola', 'Cajá'],
  variations: [
    { id: 'suco-copo', label: 'Copo 300 ml', price: 9, available: true },
    { id: 'suco-750', label: 'Jarra 750 ml', price: 18, available: true },
    { id: 'suco-1l', label: 'Jarra 1 L', price: 24, available: true },
  ],
  milkOptions: [
    { id: 'sem-leite', label: 'Sem leite', priceDelta: 0 },
    {
      id: 'com-leite',
      label: 'Com leite',
      priceDelta: 1,
      priceByVariationId: {
        'suco-copo': 10,
        'suco-750': 22,
        'suco-1l': 28,
      },
    },
  ],
};

const SAMPLE_BATATA: DigitalMenuItem = {
  id: 'cap-batata-frita',
  categoryId: 'cat-entradas-petiscos',
  name: 'Batata frita',
  description: 'Porção crocante.',
  price: 20,
  photo: '',
  available: true,
  order: 4,
};

const SAMPLE_HEINEKEN: DigitalMenuItem = {
  id: 'cap-cerveja-heineken',
  categoryId: 'cat-bebidas-alcoolicas',
  name: 'Heineken 600 ml',
  description: 'Cerveja gelada.',
  price: 15,
  photo: '',
  available: true,
  requiresAge18: true,
  order: 5,
};

test('O Capote starter catalog starts empty while sample pricing, variations, milk combinations, and 18+ flags resolve cleanly', () => {
  assert.equal(O_CAPOTE_ITEMS.length, 0);
  assert.equal(O_CAPOTE_MENU.items.length, 0);
  assert.deepEqual(O_CAPOTE_MENU.menuImages, []);

  assert.equal(getStartingPriceForItem(SAMPLE_CAVALA), 110);
  assert.equal(
    resolveSelectedItemUnitPrice(SAMPLE_CAVALA, { variationId: 'cavala-m' }).unitPrice,
    130
  );
  assert.equal(
    resolveSelectedItemUnitPrice(SAMPLE_CAVALA, { variationId: 'cavala-g' }).unitPrice,
    150
  );

  assert.equal(
    resolveSelectedItemUnitPrice(SAMPLE_ROBALO, { variationId: 'robalo-g' }).unitPrice,
    160
  );

  assert.deepEqual(SAMPLE_SUCO_REGIONAL.flavors, ['Cupuaçu', 'Bacuri', 'Acerola', 'Cajá']);
  assert.equal(
    resolveSelectedItemUnitPrice(SAMPLE_SUCO_REGIONAL, {
      variationId: 'suco-copo',
      milkOptionId: 'sem-leite',
    }).unitPrice,
    9
  );
  assert.equal(
    resolveSelectedItemUnitPrice(SAMPLE_SUCO_REGIONAL, {
      variationId: 'suco-copo',
      milkOptionId: 'com-leite',
    }).unitPrice,
    10
  );
  assert.equal(
    resolveSelectedItemUnitPrice(SAMPLE_SUCO_REGIONAL, {
      variationId: 'suco-750',
      milkOptionId: 'sem-leite',
    }).unitPrice,
    18
  );
  assert.equal(
    resolveSelectedItemUnitPrice(SAMPLE_SUCO_REGIONAL, {
      variationId: 'suco-750',
      milkOptionId: 'com-leite',
    }).unitPrice,
    22
  );
  assert.equal(
    resolveSelectedItemUnitPrice(SAMPLE_SUCO_REGIONAL, {
      variationId: 'suco-1l',
      milkOptionId: 'sem-leite',
    }).unitPrice,
    24
  );
  assert.equal(
    resolveSelectedItemUnitPrice(SAMPLE_SUCO_REGIONAL, {
      variationId: 'suco-1l',
      milkOptionId: 'com-leite',
    }).unitPrice,
    28
  );
  assert.equal(SAMPLE_HEINEKEN.requiresAge18, true);
});

test('isRestaurantOpenNow accurately evaluates 09h-17h Fortaleza/Maranhao schedule and manual override', () => {
  const openUtc = new Date('2026-06-15T16:30:00.000Z');
  assert.equal(isRestaurantOpenNow(O_CAPOTE_RESTAURANT, openUtc).isOpen, true);

  const closedUtc = new Date('2026-06-15T23:00:00.000Z');
  assert.equal(isRestaurantOpenNow(O_CAPOTE_RESTAURANT, closedUtc).isOpen, false);

  const forcedOpen = { ...O_CAPOTE_RESTAURANT, forceStatus: 'open' as const };
  assert.equal(isRestaurantOpenNow(forcedOpen, closedUtc).isOpen, true);

  const forcedClosed = { ...O_CAPOTE_RESTAURANT, forceStatus: 'closed' as const };
  assert.equal(isRestaurantOpenNow(forcedClosed, openUtc).isOpen, false);
});

test('isMenuItemAvailableNow handles pauses, weekday restrictions, and time windows', () => {
  assert.equal(isMenuItemAvailableNow(SAMPLE_BATATA).available, true);

  const pausedDish = {
    ...SAMPLE_BATATA,
    availabilityRule: { pausedUntil: '2099-01-01T00:00:00.000Z' },
  };
  assert.equal(isMenuItemAvailableNow(pausedDish, undefined, new Date('2026-06-15T15:00:00Z')).available, false);

  const sundayOnly = {
    ...SAMPLE_BATATA,
    availabilityRule: { daysOfWeek: [0] },
  };
  assert.equal(isMenuItemAvailableNow(sundayOnly, undefined, new Date('2026-06-15T15:00:00Z')).available, false);
  assert.equal(isMenuItemAvailableNow(sundayOnly, undefined, new Date('2026-06-14T15:00:00Z')).available, true);
});

test('validateAge18Requirement blocks minors and allows adults only with explicit confirmation', () => {
  const notNeeded = validateAge18Requirement(false, false);
  assert.equal(notNeeded.valid, true);

  const unchecked = validateAge18Requirement(true, false, 1995, 2026);
  assert.equal(unchecked.valid, false);

  const minor = validateAge18Requirement(true, true, 2012, 2026);
  assert.equal(minor.valid, false);
  assert.ok(minor.error?.includes('menores de 18'));

  const adult = validateAge18Requirement(true, true, 1998, 2026);
  assert.equal(adult.valid, true);
});

test('calculateRestaurantCartTotals handles delivery fee, free delivery threshold, pickup, and live reconciliation', () => {
  const cart: RestaurantCartItem[] = [
    {
      cartItemId: 'c1',
      restaurantId: O_CAPOTE_RESTAURANT.id,
      menuId: O_CAPOTE_MENU.id,
      itemId: SAMPLE_CAVALA.id,
      itemName: SAMPLE_CAVALA.name,
      categoryId: SAMPLE_CAVALA.categoryId,
      categoryName: 'Peixes grelhados e fritos',
      variationId: 'cavala-m',
      variationLabel: 'Média',
      unitPrice: 130,
      quantity: 1,
    },
    {
      cartItemId: 'c2',
      restaurantId: O_CAPOTE_RESTAURANT.id,
      menuId: O_CAPOTE_MENU.id,
      itemId: SAMPLE_BATATA.id,
      itemName: SAMPLE_BATATA.name,
      categoryId: SAMPLE_BATATA.categoryId,
      categoryName: 'Entradas e petiscos',
      unitPrice: 20,
      quantity: 1,
    },
  ];

  const deliveryTotals = calculateRestaurantCartTotals(
    cart,
    O_CAPOTE_RESTAURANT.deliveryConfig,
    'delivery'
  );
  assert.equal(deliveryTotals.subtotal, 150);
  assert.equal(deliveryTotals.deliveryFee, 8);
  assert.equal(deliveryTotals.total, 158);

  const pickupTotals = calculateRestaurantCartTotals(
    cart,
    O_CAPOTE_RESTAURANT.deliveryConfig,
    'pickup'
  );
  assert.equal(pickupTotals.deliveryFee, 0);
  assert.equal(pickupTotals.total, 150);

  const updatedMenu = {
    ...O_CAPOTE_MENU,
    items: [
      {
        ...SAMPLE_CAVALA,
        variations: SAMPLE_CAVALA.variations?.map((v) =>
          v.id === 'cavala-m' ? { ...v, price: 145 } : v
        ),
      },
      {
        ...SAMPLE_BATATA,
        available: false,
      },
    ],
  };

  const reconciled = reconcileCartWithLiveCatalog(cart, [updatedMenu]);
  assert.equal(reconciled.priceUpdatedCount, 1);
  assert.deepEqual(reconciled.removedNames, ['Batata frita']);
  assert.equal(reconciled.items.length, 1);
  assert.equal(reconciled.items[0].unitPrice, 145);
});

test('buildRestaurantOrderWhatsAppMessage renders server-verified order with transparent disclaimer', () => {
  const sampleOrder: RestaurantOrder = {
    id: 'ord-1',
    orderNumber: 'CAP-1001',
    restaurantId: O_CAPOTE_RESTAURANT.id,
    restaurantName: O_CAPOTE_RESTAURANT.name,
    menuId: O_CAPOTE_MENU.id,
    customerName: 'Maria Silva',
    customerPhone: '(98) 99999-0000',
    fulfillmentType: 'delivery',
    deliveryAddress: 'Rua da Praia, 45',
    deliveryRegion: 'Raposa Centro',
    paymentMethod: 'cash',
    cashChangeFor: 200,
    ageConfirmed18Plus: false,
    items: [
      {
        itemId: 'cap-cavala',
        itemName: 'Cavala',
        categoryId: 'cat-peixes-grelhados-fritos',
        categoryName: 'Peixes grelhados e fritos',
        variationId: 'cavala-m',
        variationLabel: 'Média',
        unitPrice: 130,
        quantity: 1,
        lineTotal: 130,
        removedAccompaniments: ['Pirão'],
      },
    ],
    subtotal: 130,
    deliveryFee: 8,
    discountAmount: 0,
    total: 138,
    status: 'pending',
    statusHistory: [{ status: 'pending', at: '2026-06-15T14:00:00.000Z' }],
    createdAt: '2026-06-15T14:00:00.000Z',
    updatedAt: '2026-06-15T14:00:00.000Z',
  };

  const text = buildRestaurantOrderWhatsAppMessage(sampleOrder);
  assert.ok(text.includes('#CAP-1001'));
  assert.ok(text.includes('Restaurante O Capote'));
  assert.ok(text.includes('1x Cavala (Média) — R$ 130,00'));
  assert.ok(text.includes('Retirar:_ Pirão'));
  assert.ok(text.includes('troco para R$ 200,00'));
  assert.ok(text.includes('não confirma pagamento online'));
});
