import {
  DigitalMenu,
  DigitalMenuCategory,
  DigitalMenuItem,
  RestaurantProfile,
  WeekdaySchedule,
} from '../types';

export const O_CAPOTE_RESTAURANT_ID = 'rest-o-capote';
export const O_CAPOTE_MENU_ID = 'menu-o-capote';
export const O_CAPOTE_COVER_SENTINEL = 'illustrative:o-capote-cover';

export const DEFAULT_WEEKDAY_SCHEDULE: WeekdaySchedule[] = [
  { day: 0, label: 'Domingo', open: true, start: '09:00', end: '17:00' },
  { day: 1, label: 'Segunda-feira', open: true, start: '09:00', end: '17:00' },
  { day: 2, label: 'Terça-feira', open: true, start: '09:00', end: '17:00' },
  { day: 3, label: 'Quarta-feira', open: true, start: '09:00', end: '17:00' },
  { day: 4, label: 'Quinta-feira', open: true, start: '09:00', end: '17:00' },
  { day: 5, label: 'Sexta-feira', open: true, start: '09:00', end: '17:00' },
  { day: 6, label: 'Sábado', open: true, start: '09:00', end: '17:00' },
];

export const O_CAPOTE_CATEGORIES: DigitalMenuCategory[] = [
  {
    id: 'cat-entradas-petiscos',
    name: 'Entradas e petiscos',
    order: 1,
    visible: true,
    subtitle: 'Para abrir o apetite à beira da maré.',
  },
  {
    id: 'cat-peixes-mariscos',
    name: 'Peixes e mariscos',
    order: 2,
    visible: true,
    subtitle: 'Servidos com arroz branco, pirão, farofa e vinagrete.',
  },
  {
    id: 'cat-moquecas',
    name: 'Moquecas',
    order: 3,
    visible: true,
    subtitle: 'Receitas tradicionais com leite de coco e temperos da região.',
    specialNotice: 'Moquecas aos domingos e feriados somente sob encomenda.',
  },
  {
    id: 'cat-camaroes',
    name: 'Camarões',
    order: 4,
    visible: true,
    subtitle: 'Acompanhados de arroz branco, pirão, farofa e vinagrete.',
  },
  {
    id: 'cat-tortas',
    name: 'Tortas',
    order: 5,
    visible: true,
    subtitle: 'Tortas maranhenses preparadas na casa.',
  },
  {
    id: 'cat-arroz-farofas',
    name: 'Arroz e farofas',
    order: 6,
    visible: true,
    subtitle: 'Porções tradicionais de frutos do mar.',
  },
  {
    id: 'cat-peixes-grelhados-fritos',
    name: 'Peixes grelhados e fritos',
    order: 7,
    visible: true,
    subtitle: 'Acompanhados de arroz branco, pirão, farofa e vinagrete.',
  },
  {
    id: 'cat-carnes-aves',
    name: 'Carnes e aves',
    order: 8,
    visible: true,
    subtitle: 'Cortes selecionados e receitas regionais completas.',
  },
  {
    id: 'cat-bebidas',
    name: 'Bebidas',
    order: 9,
    visible: true,
    subtitle: 'Águas, sucos naturais das frutas da terra e refrigerantes.',
  },
  {
    id: 'cat-bebidas-alcoolicas',
    name: 'Bebidas alcoólicas',
    order: 10,
    visible: true,
    requiresAge18: true,
    subtitle: 'Venda e entrega proibidas para menores de 18 anos.',
    specialNotice: 'Bebidas alcoólicas são permitidas apenas para maiores de 18 anos.',
  },
];

export const O_CAPOTE_ITEMS: DigitalMenuItem[] = [];

export const O_CAPOTE_MENU: DigitalMenu = {
  id: O_CAPOTE_MENU_ID,
  restaurantId: O_CAPOTE_RESTAURANT_ID,
  name: 'Restaurante O Capote',
  description:
    'Espaço reservado para o cardápio digital e galeria de imagens do Restaurante O Capote.',
  logo: '',
  active: true,
  isDefault: true,
  theme: {
    primaryColor: '#FFFFFF',
    secondaryColor: '#B91C1C',
    buttonColor: '#B91C1C',
    highlightColor: '#FEF2F2',
    textColor: '#1F2937',
  },
  categories: O_CAPOTE_CATEGORIES.map((c) => ({ ...c })),
  items: [],
  menuImages: [],
  updatedAt: '2026-04-01T12:00:00.000Z',
};

export const O_CAPOTE_RESTAURANT: RestaurantProfile = {
  id: O_CAPOTE_RESTAURANT_ID,
  slug: 'restaurante-o-capote',
  name: 'Restaurante O Capote',
  description:
    'Sabores tradicionais de Raposa: peixes frescos, mariscos, moquecas, camarões e pratos típicos servidos à beira da ilha.',
  logo: '',
  logoCrop: { zoom: 1, posX: 50, posY: 50 },
  coverImage: O_CAPOTE_COVER_SENTINEL,
  coverCrop: { zoom: 1, posX: 50, posY: 50 },
  coverIsIllustrative: true,
  address: 'Avenida Principal, nº 3, Raposa – Maranhão',
  phone: '(98) 98709-9003',
  whatsapp: '5598987099003',
  openingHoursText: 'Segunda a domingo, das 09h às 17h',
  schedule: DEFAULT_WEEKDAY_SCHEDULE.map((d) => ({ ...d })),
  forceStatus: 'auto',
  specialNotices: [],
  pricingDisclaimer: '',
  deliveryConfig: {
    enabledModalities: ['delivery', 'pickup', 'dine_in'],
    deliveryFee: 8,
    freeDeliveryMin: 180,
    minOrderValue: 0,
    servedRegions: ['Raposa Centro', 'Ponta do Farol / Orla', 'Porto do Braga', 'Retirada no local'],
    estimatedPrepMinutes: 40,
    acceptedPayments: ['pix', 'cash', 'debit', 'credit'],
    discountPercent: 0,
    autoMessages: {
      confirmation: 'Recebemos sua solicitação! Nossa equipe confirmará os detalhes pelo WhatsApp.',
      preparing: 'Seu pedido está sendo preparado na cozinha do Restaurante O Capote.',
      ready: 'Seu pedido está pronto para entrega ou retirada!',
    },
  },
  adminEmails: ['kauezt1@gmail.com'],
  defaultMenuId: O_CAPOTE_MENU_ID,
  active: true,
  isDefault: true,
  createdAt: '2026-04-01T12:00:00.000Z',
  updatedAt: '2026-04-01T12:00:00.000Z',
};

export const DEFAULT_RESTAURANTS: RestaurantProfile[] = [O_CAPOTE_RESTAURANT];
