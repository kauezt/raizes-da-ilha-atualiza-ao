import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOrderStatusTransition,
  buildAuthoritativeOrder,
  createInitialRestaurantStore,
  diffMenuPrices,
  getPublicRestaurantsPayload,
  OrderValidationError,
} from './serverRestaurantStore';
import { DigitalMenuItem } from './src/types';

const TEST_ITEMS: DigitalMenuItem[] = [
  {
    id: 'cap-cavala',
    categoryId: 'cat-peixes-grelhados-fritos',
    name: 'Cavala',
    description: 'Peixe cavala completo.',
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
  },
  {
    id: 'cap-suco-natural-regional',
    categoryId: 'cat-bebidas',
    name: 'Suco Natural Regional',
    description: 'Suco da fruta.',
    price: 9,
    photo: '',
    available: true,
    order: 2,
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
  },
  {
    id: 'cap-batata-frita',
    categoryId: 'cat-entradas-petiscos',
    name: 'Batata frita',
    description: 'Porção crocante.',
    price: 20,
    photo: '',
    available: true,
    order: 3,
  },
  {
    id: 'cap-cerveja-heineken',
    categoryId: 'cat-bebidas-alcoolicas',
    name: 'Heineken 600 ml',
    description: 'Cerveja gelada.',
    price: 15,
    photo: '',
    available: true,
    requiresAge18: true,
    order: 4,
  },
];

test('getPublicRestaurantsPayload strips adminEmails PII and exposes O Capote + empty starter items + 10 categories', () => {
  const store = createInitialRestaurantStore();
  const payload = getPublicRestaurantsPayload(store);

  assert.equal(payload.restaurants.length, 1);
  assert.equal(payload.restaurants[0].name, 'Restaurante O Capote');
  assert.equal('adminEmails' in payload.restaurants[0], false);
  assert.equal(payload.menus.length, 1);
  assert.equal(payload.menus[0].categories.length, 10);
  assert.equal(payload.menus[0].items.length, 0);
});

test('buildAuthoritativeOrder ignores client tampering, enforces server prices, validates delivery/cash, and snapshots prices', () => {
  const store = createInitialRestaurantStore();
  store.menus[0].items = structuredClone(TEST_ITEMS);

  const tamperedRequest: any = {
    restaurantId: 'rest-o-capote',
    menuId: 'menu-o-capote',
    customerName: 'Carlos Eduardo',
    customerPhone: '(98) 98888-7777',
    fulfillmentType: 'delivery',
    deliveryAddress: 'Avenida Beira Mar, 102',
    deliveryRegion: 'Raposa Centro',
    paymentMethod: 'cash',
    cashChangeFor: 200,
    total: 1,
    subtotal: 1,
    deliveryFee: 0,
    items: [
      {
        itemId: 'cap-cavala',
        variationId: 'cavala-g',
        removedAccompaniments: ['Pirão', 'HackedInvalidSide'],
        unitPrice: 0.01,
        quantity: 1,
        notes: 'Bem passada',
      },
      {
        itemId: 'cap-suco-natural-regional',
        variationId: 'suco-1l',
        flavor: 'Bacuri',
        milkOptionId: 'com-leite',
        quantity: 1,
      },
    ],
  };

  const { order, whatsappUrl } = buildAuthoritativeOrder(
    store,
    tamperedRequest,
    new Date('2026-06-15T14:00:00.000Z')
  );

  // Cavala Grande = 150 + Suco Bacuri 1L com leite = 28 -> subtotal = 178 -> deliveryFee = 8 -> total = 186
  assert.equal(order.items[0].unitPrice, 150);
  assert.deepEqual(order.items[0].removedAccompaniments, ['Pirão']);
  assert.equal(order.items[1].unitPrice, 28);
  assert.equal(order.subtotal, 178);
  assert.equal(order.deliveryFee, 8);
  assert.equal(order.total, 186);
  assert.equal(order.orderNumber, 'CAP-1001');
  assert.ok(whatsappUrl.includes('https://wa.me/5598987099003'));

  const oldMenu = store.menus[0];
  const updatedMenu = {
    ...oldMenu,
    items: oldMenu.items.map((item) =>
      item.id === 'cap-cavala'
        ? {
            ...item,
            variations: item.variations?.map((v) =>
              v.id === 'cavala-g' ? { ...v, price: 175 } : v
            ),
          }
        : item
    ),
  };
  const priceChanges = diffMenuPrices(
    oldMenu,
    updatedMenu,
    'rest-o-capote',
    'kauezt1@gmail.com'
  );
  assert.equal(priceChanges.length, 1);
  assert.equal(priceChanges[0].previousPrice, 150);
  assert.equal(priceChanges[0].newPrice, 175);

  const transitioned = applyOrderStatusTransition(order, 'confirmed', 'kauezt1@gmail.com');
  assert.equal(transitioned.status, 'confirmed');
  assert.equal(transitioned.items[0].unitPrice, 150);
  assert.equal(transitioned.total, 186);
});

test('buildAuthoritativeOrder blocks alcoholic drinks without adult +18 verification and blocks delivery without address', () => {
  const store = createInitialRestaurantStore();
  store.menus[0].items = structuredClone(TEST_ITEMS);

  assert.throws(
    () =>
      buildAuthoritativeOrder(
        store,
        {
          restaurantId: 'rest-o-capote',
          customerName: 'Jovem',
          customerPhone: '(98) 98888-1111',
          fulfillmentType: 'pickup',
          paymentMethod: 'pix',
          ageConfirmed18Plus: true,
          ageBirthYear: 2011,
          items: [{ itemId: 'cap-cerveja-heineken', quantity: 1 }],
        },
        new Date('2026-06-15T14:00:00.000Z')
      ),
    OrderValidationError
  );

  assert.throws(
    () =>
      buildAuthoritativeOrder(store, {
        restaurantId: 'rest-o-capote',
        customerName: 'Ana',
        customerPhone: '(98) 98888-1111',
        fulfillmentType: 'delivery',
        deliveryAddress: '',
        paymentMethod: 'pix',
        items: [{ itemId: 'cap-batata-frita', quantity: 1 }],
      }),
    OrderValidationError
  );
});
