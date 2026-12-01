import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_SERVICE_IDS,
  INITIAL_QUESTIONNAIRE_DATA,
  QuestionnaireData,
  STAY_22H_MANDATORY_NOTICE,
  STAY_BEDS_EXHAUSTED_MESSAGE,
  TOUR_RATES,
  TOUR_TIDE_MANDATORY_NOTICE,
  buildStayArrivalWhatsAppMessage,
  buildStayArrivalWhatsAppUrl,
  buildTourScheduleInquiryMessage,
  buildTourScheduleInquiryUrl,
  buildWhatsAppMessage,
  buildWhatsAppQuoteUrl,
  calculateReservationSummary,
  calculateRestaurantPricing,
  calculateStayPricing,
  calculateTourPricing,
  clampTourPeopleCount,
  formatBrl,
  formatIsoDateBr,
  isAllServicesSelected,
  parseDishPrice,
  toggleAllServices,
  toggleSingleService,
  validateStayArrivalSchedule,
  validateStep,
} from './questionnaire';
import {
  formatWhatsAppDisplay,
  resolveOfficialWhatsAppNumber,
} from '../config/whatsapp';
import { DishItem } from '../types';

const SAMPLE_DISHES: DishItem[] = [
  {
    _id: 'dish-1',
    nome: 'Moqueca Raízes da Ilha',
    descricao: 'Peixe nobre com camarão fresco.',
    categoria: 'Pratos Principais',
    preco: 140,
    foto: '',
    ordem: 1,
    ativo: true,
  },
  {
    _id: 'dish-2',
    nome: 'Casquinha de Caranguejo do Mangue',
    descricao: 'Carne desfiada de caranguejo.',
    categoria: 'Entradas & Petiscos',
    preco: 42,
    foto: '',
    ordem: 2,
    ativo: true,
  },
];

test('selecting "Quero aproveitar tudo" selects all 3 services and allows unselecting one afterwards', () => {
  const allSelected = toggleAllServices([]);
  assert.deepEqual(allSelected, ALL_SERVICE_IDS);
  assert.equal(isAllServicesSelected(allSelected), true);

  const withoutRestaurant = toggleSingleService(allSelected, 'restaurante');
  assert.deepEqual(withoutRestaurant, ['passeio', 'hospedagem']);
  assert.equal(isAllServicesSelected(withoutRestaurant), false);
});

test('step validations enforce required selections, valid stay dates, and client name', () => {
  assert.equal(validateStep(1, INITIAL_QUESTIONNAIRE_DATA).valid, false);

  const withTour: QuestionnaireData = {
    ...INITIAL_QUESTIONNAIRE_DATA,
    services: ['passeio', 'hospedagem'],
  };
  assert.equal(validateStep(1, withTour).valid, true);
  assert.equal(validateStep(2, withTour).valid, true);
  assert.equal(validateStep(3, withTour).valid, true);

  const badGuests: QuestionnaireData = {
    ...withTour,
    stay: {
      ...withTour.stay,
      duration: '2 dias',
      guestsCount: 0,
    },
  };
  assert.equal(validateStep(3, badGuests).valid, false);

  assert.equal(validateStep(4, withTour).valid, false);

  const validContact: QuestionnaireData = {
    ...withTour,
    contact: { name: 'Ana Clara', phone: '' },
  };
  assert.equal(validateStep(4, validContact).valid, true);
});

test('boat tour pricing calculates R$ 90 per person and strictly enforces [0, 35] limits', () => {
  assert.equal(INITIAL_QUESTIONNAIRE_DATA.tour.peopleCount, 0);

  const cases: Array<[number, number, string]> = [
    [0, 0, 'R$ 0,00'],
    [1, 90, 'R$ 90,00'],
    [2, 180, 'R$ 180,00'],
    [3, 270, 'R$ 270,00'],
    [5, 450, 'R$ 450,00'],
    [10, 900, 'R$ 900,00'],
    [20, 1800, 'R$ 1.800,00'],
    [35, 3150, 'R$ 3.150,00'],
  ];

  for (const [people, expectedSubtotal, expectedFormatted] of cases) {
    const res = calculateTourPricing(true, people);
    assert.equal(res.peopleCount, people);
    assert.equal(res.subtotal, expectedSubtotal);
    assert.equal(formatBrl(res.subtotal), expectedFormatted);
    assert.equal(res.isMaxReached, people === 35);
  }

  // Clamping above 35 and below 0 (including manual input)
  assert.equal(clampTourPeopleCount(36), 35);
  assert.equal(clampTourPeopleCount('99'), 35);
  assert.equal(clampTourPeopleCount(-4), 0);
  assert.equal(clampTourPeopleCount('abc'), 0);

  const overMax = calculateTourPricing(true, 42);
  assert.equal(overMax.peopleCount, 35);
  assert.equal(overMax.subtotal, 3150);
  assert.equal(overMax.isMaxReached, true);
});

test('stay occupancy pricing tiers, verbatim beds warning at >= 9, and >10 WhatsApp consultation rule', () => {
  const tierExpectations: Array<[number, number | null, boolean, boolean]> = [
    [1, 150, false, false],
    [2, 300, false, false],
    [3, 300, false, false],
    [4, 300, false, false],
    [5, 600, false, false],
    [6, 600, false, false],
    [7, 600, false, false],
    [8, 600, false, false],
    [9, 600, true, false],
    [10, 600, true, false],
    [11, null, true, true],
    [15, null, true, true],
  ];

  for (const [guests, expectedSubtotal, expectWarning, expectCustomQuote] of tierExpectations) {
    const res = calculateStayPricing(true, guests);
    assert.equal(res.guestsCount, guests);
    assert.equal(res.subtotal, expectedSubtotal);
    assert.equal(res.showBedsExhaustedNotice, expectWarning);
    assert.equal(res.requiresCustomQuote, expectCustomQuote);
  }

  assert.equal(
    STAY_BEDS_EXHAUSTED_MESSAGE,
    'Gostariamos de informar que o limites de camas foram esgotados, portanto, em cada quarto possui uma escapa para adicionar rede e temos um total de 11 espaços para adicionar redes e temos 8 colchoes'
  );
});

test('restaurant pricing parses registered prices and sums selected quantities', () => {
  assert.equal(parseDishPrice(140), 140);
  assert.equal(parseDishPrice('R$ 42,00'), 42);

  const rest = calculateRestaurantPricing(
    true,
    { 'dish-1': 2, 'dish-2': 1 },
    SAMPLE_DISHES
  );
  assert.equal(rest.totalItems, 3);
  assert.equal(rest.subtotal, 322);
  assert.equal(rest.items.length, 2);
});

test('calculateReservationSummary computes combined totals and custom quote wording accurately', () => {
  const combined: QuestionnaireData = {
    ...INITIAL_QUESTIONNAIRE_DATA,
    services: ['passeio', 'hospedagem', 'restaurante'],
    tour: { date: '', notes: '', peopleCount: 4, modality: '4h' }, // 360
    stay: {
      duration: '2 dias',
      guestsCount: 5,
      guestsManuallyEdited: true,
      arrivalDate: '',
      arrivalTime: '',
    }, // 600
    restaurant: { date: '', notes: '', selectedDishes: { 'dish-1': 1 } }, // 140
  };

  const summary = calculateReservationSummary(combined, SAMPLE_DISHES);
  assert.equal(summary.knownSubtotal, 1100);
  assert.equal(summary.formattedTotal, 'R$ 1.100,00');
  assert.equal(summary.hasCustomStayQuote, false);

  const stayOver10Only: QuestionnaireData = {
    ...INITIAL_QUESTIONNAIRE_DATA,
    services: ['hospedagem'],
    stay: {
      duration: '',
      guestsCount: 11,
      guestsManuallyEdited: true,
      arrivalDate: '',
      arrivalTime: '',
    },
  };
  const over10Summary = calculateReservationSummary(stayOver10Only, SAMPLE_DISHES);
  assert.equal(over10Summary.knownSubtotal, 0);
  assert.equal(over10Summary.hasCustomStayQuote, true);
  assert.equal(over10Summary.formattedTotal, 'Sob consulta no WhatsApp');
});

test('buildWhatsAppMessage excludes unselected service blocks and formats selected ones with pricing', () => {
  const passeioOnly: QuestionnaireData = {
    ...INITIAL_QUESTIONNAIRE_DATA,
    services: ['passeio'],
    adults: 3,
    children: 1,
    tour: {
      date: '2026-12-15',
      notes: 'Preferência pela manhã',
      peopleCount: 4,
      modality: '4h',
    },
    contact: { name: 'Lucas Silva', phone: '(98) 99999-1111' },
  };

  const msg = buildWhatsAppMessage(passeioOnly);
  assert.match(msg, /\*Nome:\* Lucas Silva/);
  assert.match(msg, /\*Telefone\/WhatsApp:\* \(98\) 99999-1111/);
  assert.match(msg, /\*Quantidade de pessoas:\* 3 adultos e 1 criança\./);
  assert.match(msg, /• Passeio de barco/);
  assert.match(msg, /\*Informações sobre passeio:\*/);
  assert.match(msg, /Pessoas no passeio: 4/);
  assert.match(msg, /Subtotal do passeio: R\$ 360,00/);
  assert.match(msg, /Data pretendida: 15\/12\/2026/);
  assert.match(msg, /Observações: Preferência pela manhã/);
  assert.match(msg, /\*TOTAL ESTIMADO:\* R\$ 360,00/);

  assert.equal(msg.includes('*Informações sobre hospedagem:*'), false);
  assert.equal(msg.includes('*Informações sobre restaurante:*'), false);
  assert.equal(msg.includes('• Hospedagem'), false);
  assert.equal(msg.includes('• Restaurante'), false);
});

test('buildWhatsAppMessage handles all 3 services and generates valid encoded wa.me link', () => {
  const allServices: QuestionnaireData = {
    services: ['passeio', 'hospedagem', 'restaurante'],
    adults: 2,
    children: 0,
    tour: { date: '', notes: '', peopleCount: 2, modality: '4h' },
    stay: {
      duration: '3 dias',
      guestsCount: 2,
      guestsManuallyEdited: false,
      arrivalDate: '2027-01-11',
      arrivalTime: '14:00',
    },
    restaurant: {
      date: '2027-01-11',
      notes: 'Almoço com frutos do mar',
      selectedDishes: { 'dish-1': 1 },
    },
    additionalNotes: 'Chegada prevista às 11h.',
    contact: { name: 'Mariana Costa', phone: '' },
  };

  const msg = buildWhatsAppMessage(allServices, { dishes: SAMPLE_DISHES });
  assert.equal(msg.includes('*Informações sobre passeio:*'), true);
  assert.equal(msg.includes('*Informações sobre hospedagem:*'), true);
  assert.equal(msg.includes('*Informações sobre restaurante:*'), true);
  assert.equal(msg.includes('*Observações adicionais:*'), true);
  assert.equal(msg.includes('Data pretendida: Ainda não definida'), true);
  assert.equal(msg.includes('Tempo pretendido (dias ou horas): 3 dias'), true);
  assert.equal(msg.includes('Quantidade de hóspedes: 2'), true);
  assert.equal(msg.includes('1x Moqueca Raízes da Ilha (R$ 140,00)'), true);
  assert.equal(msg.includes('*TOTAL ESTIMADO:* R$ 620,00'), true);

  const url = buildWhatsAppQuoteUrl(allServices, '(98) 98800-1122', {
    dishes: SAMPLE_DISHES,
  });
  assert.ok(url.startsWith('https://wa.me/5598988001122?text='));
  assert.ok(url.includes(encodeURIComponent('*Nome:* Mariana Costa')));
  assert.equal(formatIsoDateBr('2027-01-10'), '10/01/2027');
});

test('resolveOfficialWhatsAppNumber normalizes Brazilian DDD numbers with country code 55', () => {
  assert.equal(resolveOfficialWhatsAppNumber('(98) 99123-4567'), '5598991234567');
  assert.equal(resolveOfficialWhatsAppNumber('098991234567'), '5598991234567');
  assert.equal(resolveOfficialWhatsAppNumber('9832221100'), '559832221100');
  assert.equal(resolveOfficialWhatsAppNumber('5598991234567'), '5598991234567');
  assert.equal(resolveOfficialWhatsAppNumber(''), '5598988001122');
  assert.equal(formatWhatsAppDisplay('98991234567'), '+55 (98) 99123-4567');
});

test('boat tour 8h modality calculates R$ 110 per person and generates WhatsApp schedule inquiry link', () => {
  assert.equal(TOUR_RATES['4h'], 90);
  assert.equal(TOUR_RATES['8h'], 110);

  const tour8h = calculateTourPricing(true, 3, '8h');
  assert.equal(tour8h.unitPrice, 110);
  assert.equal(tour8h.subtotal, 330);
  assert.equal(tour8h.modalityLabel, 'Passeio de 8 horas');

  const msg = buildTourScheduleInquiryMessage('8h', 5);
  assert.equal(
    msg,
    'Olá! Gostaria de consultar os horários e dias disponíveis para o passeio de barco. Tenho interesse no passeio de 8 horas para 5 pessoas.'
  );

  const url = buildTourScheduleInquiryUrl('4h', 2, '(98) 99123-4567');
  assert.ok(url.startsWith('https://wa.me/5598991234567?text='));
  assert.ok(url.includes(encodeURIComponent('passeio de 4 horas para 2 pessoas')));

  assert.equal(
    TOUR_TIDE_MANDATORY_NOTICE,
    'O HORARIO DO PASSEIO DEPENDE DA MARÉ, VOCE PRECISA NOS MANDAR MENSAGEM PARA PODERMOS INFORMAR MELHOR SOBRE OS HÓRARIOS E DIAS DISPONÍVEIS.'
  );
  assert.equal(
    STAY_22H_MANDATORY_NOTICE,
    'OS VALORES APRESENTADOS REFEREM-SE A UM PERÍODO DE 22 HORAS DE PERMANÊNCIA NA CASA.'
  );
});

test('stay arrival schedule validation and WhatsApp message template work accurately', () => {
  assert.equal(validateStayArrivalSchedule('', '14:00').valid, false);
  assert.equal(validateStayArrivalSchedule('2026-12-20', '').valid, false);
  assert.equal(validateStayArrivalSchedule('2026-12-20', '25:99').valid, false);
  assert.equal(validateStayArrivalSchedule('2026-12-20', '14:30').valid, true);

  const msg = buildStayArrivalWhatsAppMessage({
    arrivalDate: '2026-12-20',
    arrivalTime: '14:30',
    guestsCount: 4,
  });
  assert.ok(msg.includes('Data prevista de chegada: 20/12/2026'));
  assert.ok(msg.includes('Horário previsto de chegada: 14:30'));
  assert.ok(msg.includes('Quantidade de hóspedes: 4'));
  assert.ok(msg.includes('preparação da casa com antecedência'));

  const url = buildStayArrivalWhatsAppUrl(
    { arrivalDate: '2026-12-20', arrivalTime: '14:30', guestsCount: 4 },
    '(98) 98800-1122'
  );
  assert.ok(url.startsWith('https://wa.me/5598988001122?text='));
});
