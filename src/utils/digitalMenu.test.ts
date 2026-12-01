import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DIGITAL_MENUS,
  DEFAULT_DIGITAL_MENU_THEME,
  buildRestaurantMenuWhatsAppMessage,
  calculateDigitalMenuSelectionSubtotal,
  duplicateDigitalMenu,
  reorderMenuCategories,
  resolveActiveDigitalMenus,
  resolveDisplayDigitalMenu,
  setDefaultDigitalMenu,
  upgradeStarterDigitalMenus,
} from './digitalMenu';
import { calculateRestaurantPricing } from './questionnaire';
import { DigitalMenuItem } from '../types';

const SAMPLE_BATATA: DigitalMenuItem = {
  id: 'mitem-batata',
  categoryId: 'cat-entradas-petiscos',
  name: 'Batata frita',
  description: 'Porção crocante.',
  price: 20,
  photo: '',
  available: true,
  order: 1,
};

const SAMPLE_UNAVAILABLE: DigitalMenuItem = {
  id: 'mitem-indisponivel',
  categoryId: 'cat-camaroes',
  name: 'Camarão em falta',
  description: 'Indisponível no momento.',
  price: 95,
  photo: '',
  available: false,
  order: 2,
};

test('default digital menu uses white & red theme, 10 categories, empty starter items and menuImages gallery array', () => {
  assert.equal(DEFAULT_DIGITAL_MENU_THEME.primaryColor, '#FFFFFF');
  assert.equal(DEFAULT_DIGITAL_MENU_THEME.secondaryColor, '#B91C1C');
  assert.equal(DEFAULT_DIGITAL_MENU_THEME.buttonColor, '#B91C1C');

  const mainMenu = DEFAULT_DIGITAL_MENUS[0];
  assert.equal(mainMenu.name, 'Restaurante O Capote');
  assert.equal(mainMenu.isDefault, true);
  assert.equal(mainMenu.active, true);
  assert.equal(mainMenu.categories.length, 10);
  assert.equal(mainMenu.items.length, 0);
  assert.ok(Array.isArray(mainMenu.menuImages));
  assert.equal(mainMenu.menuImages.length, 0);
});

test('upgradeStarterDigitalMenus clears untouched cap-* starter items while preserving custom items and menuImages', () => {
  const legacyWithUntouchedAndCustom = {
    ...DEFAULT_DIGITAL_MENUS[0],
    menuImages: [
      {
        id: 'mimg-1',
        url: '/uploads/cardapio-pag1.jpg',
        caption: 'Cardápio Principal',
        crop: { zoom: 1, posX: 50, posY: 50 },
        order: 1,
      },
    ],
    items: [
      {
        ...SAMPLE_BATATA,
        id: 'cap-batata-frita',
        photo: '',
      },
      {
        ...SAMPLE_BATATA,
        id: 'cap-custom-photo',
        name: 'Peixe Especial',
        photo: '/uploads/peixe.jpg',
        price: 95,
      },
      {
        ...SAMPLE_BATATA,
        id: 'mitem-added-by-admin',
        name: 'Prato do Dia',
        photo: '',
        price: 45,
      },
    ],
  };

  const upgraded = upgradeStarterDigitalMenus([legacyWithUntouchedAndCustom]);
  assert.equal(upgraded[0].id, 'menu-o-capote');
  assert.equal(upgraded[0].menuImages?.length, 1);
  assert.equal(upgraded[0].items.length, 2);
  assert.ok(upgraded[0].items.some((i) => i.id === 'cap-custom-photo'));
  assert.ok(upgraded[0].items.some((i) => i.id === 'mitem-added-by-admin'));
  assert.equal(upgraded[0].items.some((i) => i.id === 'cap-batata-frita'), false);
});

test('duplicating a digital menu creates isolated IDs for categories, items, and menuImages without mutating source', () => {
  const source = {
    ...DEFAULT_DIGITAL_MENUS[0],
    items: [structuredClone(SAMPLE_BATATA)],
    menuImages: [
      {
        id: 'mimg-src',
        url: '/uploads/menu-page.jpg',
        caption: 'Página 1',
        crop: { zoom: 1, posX: 50, posY: 50 },
        order: 1,
      },
    ],
  };
  const copy = duplicateDigitalMenu(source, [source]);

  assert.notEqual(copy.id, source.id);
  assert.equal(copy.isDefault, false);
  assert.equal(copy.name, 'Cópia de Restaurante O Capote');
  assert.equal(copy.categories.length, source.categories.length);
  assert.equal(copy.items.length, source.items.length);
  assert.equal(copy.menuImages?.length, 1);
  assert.notEqual(copy.categories[0].id, source.categories[0].id);
  assert.notEqual(copy.items[0].id, source.items[0].id);
  assert.notEqual(copy.menuImages?.[0].id, source.menuImages[0].id);

  copy.theme.secondaryColor = '#1D4ED8';
  copy.items[0].price = 120;
  assert.equal(source.theme.secondaryColor, '#B91C1C');
  assert.equal(source.items[0].price, 20);
});

test('setting default menu and reordering categories work immutably', () => {
  const copy = duplicateDigitalMenu(DEFAULT_DIGITAL_MENUS[0], DEFAULT_DIGITAL_MENUS);
  copy.active = false;

  const updated = setDefaultDigitalMenu([...DEFAULT_DIGITAL_MENUS, copy], copy.id);
  assert.equal(updated.find((m) => m.id === copy.id)?.isDefault, true);
  assert.equal(updated.find((m) => m.id === copy.id)?.active, true);
  assert.equal(updated.find((m) => m.id === DEFAULT_DIGITAL_MENUS[0].id)?.isDefault, false);

  const displayMenu = resolveDisplayDigitalMenu(updated);
  assert.equal(displayMenu?.id, copy.id);
  assert.equal(resolveActiveDigitalMenus(updated).length, 2);

  const reordered = reorderMenuCategories(
    DEFAULT_DIGITAL_MENUS[0].categories,
    'cat-entradas-petiscos',
    'down'
  );
  assert.equal(reordered[0].id, 'cat-peixes-mariscos');
  assert.equal(reordered[1].id, 'cat-entradas-petiscos');
  assert.equal(reordered[0].order, 1);
  assert.equal(reordered[1].order, 2);
});

test('unavailable menu items are excluded from restaurant totals and selection WhatsApp messages reflect prices', () => {
  const pricing = calculateRestaurantPricing(
    true,
    { [SAMPLE_BATATA.id]: 2, [SAMPLE_UNAVAILABLE.id]: 3 },
    [SAMPLE_BATATA, SAMPLE_UNAVAILABLE]
  );

  assert.equal(pricing.totalItems, 2);
  assert.equal(pricing.subtotal, 40);

  const entries = [{ item: SAMPLE_BATATA, quantity: 2, note: 'Bem sequinha' }];
  assert.equal(calculateDigitalMenuSelectionSubtotal(entries), 40);

  const msg = buildRestaurantMenuWhatsAppMessage({
    menuName: 'Restaurante O Capote',
    entries,
    customerName: 'João',
  });
  assert.ok(msg.includes('2x Batata frita (R$ 40,00)'));
  assert.ok(msg.includes('Bem sequinha'));
  assert.ok(msg.includes('sujeita à confirmação de disponibilidade'));
});
