import { createWhatsAppLink } from '../config/whatsapp';
import { DigitalMenuItem, DishItem } from '../types';
import { getStartingPriceForItem } from './restaurantCatalog';

export type ServiceOptionId = 'passeio' | 'hospedagem' | 'restaurante';

export const ALL_SERVICE_IDS: ServiceOptionId[] = [
  'passeio',
  'hospedagem',
  'restaurante',
];

export const SERVICE_LABELS: Record<ServiceOptionId, string> = {
  passeio: 'Passeio de barco',
  hospedagem: 'Hospedagem',
  restaurante: 'Restaurante',
};

// --- Dynamic Pricing & Mandatory Notices (Single Source of Truth) ---
export type TourModality = '4h' | '8h';

export const TOUR_RATES: Record<TourModality, number> = {
  '4h': 90,
  '8h': 110,
};

export const TOUR_MODALITY_LABELS: Record<TourModality, string> = {
  '4h': 'Passeio de 4 horas',
  '8h': 'Passeio de 8 horas',
};

export const TOUR_PRICE_PER_PERSON = TOUR_RATES['4h'];
export const TOUR_MIN_PEOPLE = 0;
export const TOUR_MAX_PEOPLE = 35;

export const TOUR_TIDE_MANDATORY_NOTICE =
  'O HORARIO DO PASSEIO DEPENDE DA MARÉ, VOCE PRECISA NOS MANDAR MENSAGEM PARA PODERMOS INFORMAR MELHOR SOBRE OS HÓRARIOS E DIAS DISPONÍVEIS.';

export const STAY_MIN_GUESTS = 1;
export const STAY_MAX_GUESTS_INPUT = 50;
export const STAY_BEDS_WARNING_MIN_GUESTS = 9;
export const STAY_MAX_AUTO_PRICING_GUESTS = 10;

export const STAY_22H_MANDATORY_NOTICE =
  'OS VALORES APRESENTADOS REFEREM-SE A UM PERÍODO DE 22 HORAS DE PERMANÊNCIA NA CASA.';

export const STAY_ARRIVAL_EXPLANATORY_TEXT =
  'Informe o dia e o horário previsto para sua chegada. Essas informações são importantes para que nossa equipe possa organizar e preparar a casa com antecedência para receber você.';

export const STAY_ARRIVAL_QUICK_TIMES = [
  '08:00',
  '10:00',
  '12:00',
  '14:00',
  '16:00',
  '18:00',
] as const;

export const STAY_BEDS_EXHAUSTED_MESSAGE =
  'Gostariamos de informar que o limites de camas foram esgotados, portanto, em cada quarto possui uma escapa para adicionar rede e temos um total de 11 espaços para adicionar redes e temos 8 colchoes';

export const STAY_OVER_LIMIT_MESSAGE =
  'Para hospedagens com mais de 10 pessoas, precisamos consultar a disponibilidade e as condições especiais. Entre em contato conosco pelo WhatsApp para receber um orçamento.';

export interface TourAnswers {
  date: string;
  notes: string;
  peopleCount: number;
  modality: TourModality;
}

export interface StayAnswers {
  duration: string;
  guestsCount: number;
  guestsManuallyEdited: boolean;
  arrivalDate: string;
  arrivalTime: string;
}

export interface RestaurantAnswers {
  date: string;
  notes: string;
  selectedDishes: Record<string, number>;
  dishNotes?: Record<string, string>;
}

export interface ContactAnswers {
  name: string;
  phone: string;
}

export interface QuestionnaireData {
  services: ServiceOptionId[];
  adults: number;
  children: number;
  tour: TourAnswers;
  stay: StayAnswers;
  restaurant: RestaurantAnswers;
  additionalNotes: string;
  contact: ContactAnswers;
}

export const INITIAL_QUESTIONNAIRE_DATA: QuestionnaireData = {
  services: [],
  adults: 2,
  children: 0,
  tour: {
    date: '',
    notes: '',
    peopleCount: TOUR_MIN_PEOPLE,
    modality: '4h',
  },
  stay: {
    duration: '',
    guestsCount: 2,
    guestsManuallyEdited: false,
    arrivalDate: '',
    arrivalTime: '',
  },
  restaurant: {
    date: '',
    notes: '',
    selectedDishes: {},
    dishNotes: {},
  },
  additionalNotes: '',
  contact: {
    name: '',
    phone: '',
  },
};

export function formatBrl(amount: number): string {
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

export function parseDishPrice(raw: number | string | undefined): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? raw : 0;
  }
  if (typeof raw !== 'string') return 0;
  const cleaned = raw.replace(/[^\d.,-]/g, '').trim();
  if (!cleaned) return 0;

  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.includes(',')) {
    normalized = cleaned.replace(',', '.');
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function clampTourPeopleCount(value: number | string): number {
  const parsed = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(parsed)) return TOUR_MIN_PEOPLE;
  return Math.max(TOUR_MIN_PEOPLE, Math.min(TOUR_MAX_PEOPLE, Math.floor(parsed)));
}

export function clampStayGuestsCount(value: number | string): number {
  const parsed = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(parsed)) return STAY_MIN_GUESTS;
  return Math.max(STAY_MIN_GUESTS, Math.min(STAY_MAX_GUESTS_INPUT, Math.floor(parsed)));
}

export function getTourRate(modality: TourModality = '4h'): number {
  return modality === '8h' ? TOUR_RATES['8h'] : TOUR_RATES['4h'];
}

export interface TourPricingResult {
  selected: boolean;
  modality: TourModality;
  modalityLabel: string;
  peopleCount: number;
  unitPrice: number;
  subtotal: number;
  isMaxReached: boolean;
}

export function calculateTourPricing(
  selected: boolean,
  rawPeopleCount: number,
  modality: TourModality = '4h'
): TourPricingResult {
  const resolvedModality: TourModality = modality === '8h' ? '8h' : '4h';
  const peopleCount = clampTourPeopleCount(rawPeopleCount);
  const unitPrice = getTourRate(resolvedModality);
  const subtotal = selected ? peopleCount * unitPrice : 0;
  return {
    selected,
    modality: resolvedModality,
    modalityLabel: TOUR_MODALITY_LABELS[resolvedModality],
    peopleCount,
    unitPrice,
    subtotal,
    isMaxReached: peopleCount >= TOUR_MAX_PEOPLE,
  };
}

export function buildTourScheduleInquiryMessage(
  modality: TourModality,
  rawPeopleCount: number
): string {
  const hours = modality === '8h' ? '8' : '4';
  const peopleCount = clampTourPeopleCount(rawPeopleCount);
  return `Olá! Gostaria de consultar os horários e dias disponíveis para o passeio de barco. Tenho interesse no passeio de ${hours} horas para ${peopleCount} pessoas.`;
}

export function buildTourScheduleInquiryUrl(
  modality: TourModality,
  rawPeopleCount: number,
  customWhatsAppNumber?: string
): string {
  return createWhatsAppLink(
    buildTourScheduleInquiryMessage(modality, rawPeopleCount),
    customWhatsAppNumber
  );
}

export interface StayPricingResult {
  selected: boolean;
  guestsCount: number;
  subtotal: number | null;
  tierLabel: string;
  showBedsExhaustedNotice: boolean;
  requiresCustomQuote: boolean;
}

export function calculateStayPricing(
  selected: boolean,
  rawGuestsCount: number
): StayPricingResult {
  const guestsCount = clampStayGuestsCount(rawGuestsCount);
  const showBedsExhaustedNotice = guestsCount >= STAY_BEDS_WARNING_MIN_GUESTS;

  if (guestsCount > STAY_MAX_AUTO_PRICING_GUESTS) {
    return {
      selected,
      guestsCount,
      subtotal: null,
      tierLabel: 'Acima de 10 pessoas · Sob consulta no WhatsApp',
      showBedsExhaustedNotice,
      requiresCustomQuote: true,
    };
  }

  let price = 150;
  let tierLabel = '1 pessoa · R$ 150,00';
  if (guestsCount >= 5) {
    price = 600;
    tierLabel = '5 a 10 pessoas · R$ 600,00';
  } else if (guestsCount >= 2) {
    price = 300;
    tierLabel = '2 a 4 pessoas · R$ 300,00';
  }

  return {
    selected,
    guestsCount,
    subtotal: selected ? price : 0,
    tierLabel,
    showBedsExhaustedNotice,
    requiresCustomQuote: false,
  };
}

export interface StayArrivalInquiryParams {
  arrivalDate: string;
  arrivalTime: string;
  guestsCount: number;
}

export function validateStayArrivalSchedule(
  arrivalDate: string,
  arrivalTime: string
): { valid: boolean; error?: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(arrivalDate.trim())) {
    return {
      valid: false,
      error: 'Selecione o dia previsto para sua chegada à hospedagem.',
    };
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(arrivalTime.trim())) {
    return {
      valid: false,
      error: 'Informe o horário previsto para sua chegada à hospedagem.',
    };
  }
  return { valid: true };
}

export function buildStayArrivalWhatsAppMessage(
  params: StayArrivalInquiryParams
): string {
  const dateText = formatIsoDateBr(params.arrivalDate);
  const timeText = params.arrivalTime.trim() || 'Não informado';
  const guestsCount = clampStayGuestsCount(params.guestsCount);

  return [
    'Olá! Estou preenchendo minha reserva e gostaria de informar os dados da minha chegada à hospedagem.',
    '',
    `Data prevista de chegada: ${dateText}`,
    '',
    `Horário previsto de chegada: ${timeText}`,
    '',
    `Quantidade de hóspedes: ${guestsCount}`,
    '',
    'Gostaria de informar esses dados para que a equipe possa organizar a preparação da casa com antecedência.',
    '',
    'Obrigado!',
  ].join('\n');
}

export function buildStayArrivalWhatsAppUrl(
  params: StayArrivalInquiryParams,
  customWhatsAppNumber?: string
): string {
  return createWhatsAppLink(buildStayArrivalWhatsAppMessage(params), customWhatsAppNumber);
}

export type MenuCatalogDish = DishItem | DigitalMenuItem;

function getCatalogDishId(dish: MenuCatalogDish): string {
  return '_id' in dish ? dish._id : dish.id;
}

function getCatalogDishName(dish: MenuCatalogDish): string {
  return 'nome' in dish ? dish.nome : dish.name;
}

function getCatalogDishPrice(dish: MenuCatalogDish): number {
  if ('preco' in dish) {
    return parseDishPrice(dish.preco);
  }
  const basePrice = parseDishPrice(dish.price);
  if (basePrice > 0) return basePrice;
  if (Array.isArray(dish.variations) && dish.variations.length > 0) {
    return getStartingPriceForItem(dish);
  }
  return basePrice;
}

function isCatalogDishAvailable(dish: MenuCatalogDish): boolean {
  return 'ativo' in dish ? dish.ativo !== false : dish.available !== false;
}

export interface RestaurantLineItem {
  dishId: string;
  nome: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  note?: string;
}

export interface RestaurantPricingResult {
  selected: boolean;
  items: RestaurantLineItem[];
  totalItems: number;
  subtotal: number;
  hasAvailableMenuPrices: boolean;
}

export function calculateRestaurantPricing(
  selected: boolean,
  selectedDishes: Record<string, number> = {},
  dishes: MenuCatalogDish[] = [],
  dishNotes: Record<string, string> = {}
): RestaurantPricingResult {
  const dishMap = new Map(dishes.map((d) => [getCatalogDishId(d), d]));
  const items: RestaurantLineItem[] = [];
  let subtotal = 0;
  let totalItems = 0;

  if (selected) {
    for (const [dishId, rawQty] of Object.entries(selectedDishes)) {
      const qty = Math.max(0, Math.min(50, Math.floor(Number(rawQty) || 0)));
      if (qty <= 0) continue;
      const dish = dishMap.get(dishId);
      if (!dish || !isCatalogDishAvailable(dish)) continue;
      const unitPrice = getCatalogDishPrice(dish);
      const lineTotal = unitPrice * qty;
      const note = dishNotes[dishId]?.trim();
      items.push({
        dishId,
        nome: getCatalogDishName(dish),
        quantity: qty,
        unitPrice,
        lineTotal,
        ...(note ? { note } : {}),
      });
      subtotal += lineTotal;
      totalItems += qty;
    }
  }

  const hasAvailableMenuPrices = dishes.some(
    (d) => isCatalogDishAvailable(d) && getCatalogDishPrice(d) > 0
  );

  return {
    selected,
    items,
    totalItems,
    subtotal,
    hasAvailableMenuPrices,
  };
}

export interface ReservationPricingSummary {
  tour: TourPricingResult;
  stay: StayPricingResult;
  restaurant: RestaurantPricingResult;
  knownSubtotal: number;
  hasCustomStayQuote: boolean;
  hasPendingRestaurantNote: boolean;
  selectedServicesCount: number;
  formattedTotal: string;
}

export function calculateReservationSummary(
  data: QuestionnaireData,
  dishes: MenuCatalogDish[] = []
): ReservationPricingSummary {
  const hasTour = data.services.includes('passeio');
  const hasStay = data.services.includes('hospedagem');
  const hasRest = data.services.includes('restaurante');

  const tour = calculateTourPricing(
    hasTour,
    data.tour.peopleCount,
    data.tour.modality || '4h'
  );
  const stay = calculateStayPricing(hasStay, data.stay.guestsCount);
  const restaurant = calculateRestaurantPricing(
    hasRest,
    data.restaurant.selectedDishes,
    dishes,
    data.restaurant.dishNotes || {}
  );

  const knownSubtotal =
    (hasTour ? tour.subtotal : 0) +
    (hasStay && stay.subtotal !== null ? stay.subtotal : 0) +
    (hasRest ? restaurant.subtotal : 0);

  const hasCustomStayQuote = hasStay && stay.requiresCustomQuote;
  const hasPendingRestaurantNote = hasRest && restaurant.totalItems === 0;

  let formattedTotal = formatBrl(knownSubtotal);
  if (data.services.length === 0) {
    formattedTotal = formatBrl(0);
  } else if (hasCustomStayQuote) {
    formattedTotal =
      knownSubtotal > 0
        ? `${formatBrl(knownSubtotal)} + hospedagem sob consulta`
        : 'Sob consulta no WhatsApp';
  }

  return {
    tour,
    stay,
    restaurant,
    knownSubtotal,
    hasCustomStayQuote,
    hasPendingRestaurantNote,
    selectedServicesCount: data.services.length,
    formattedTotal,
  };
}

export function toggleSingleService(
  current: ServiceOptionId[],
  service: ServiceOptionId
): ServiceOptionId[] {
  if (current.includes(service)) {
    return current.filter((item) => item !== service);
  }
  return ALL_SERVICE_IDS.filter((id) => id === service || current.includes(id));
}

export function toggleAllServices(current: ServiceOptionId[]): ServiceOptionId[] {
  const hasAll = ALL_SERVICE_IDS.every((id) => current.includes(id));
  return hasAll ? [] : [...ALL_SERVICE_IDS];
}

export function isAllServicesSelected(current: ServiceOptionId[]): boolean {
  return ALL_SERVICE_IDS.every((id) => current.includes(id));
}

export function getTotalPeople(data: Pick<QuestionnaireData, 'adults' | 'children'>): number {
  return Math.max(1, data.adults) + Math.max(0, data.children);
}

export interface StepValidationResult {
  valid: boolean;
  error?: string;
}

export function validateStep(
  step: number,
  data: QuestionnaireData
): StepValidationResult {
  switch (step) {
    case 1: {
      if (data.services.length === 0) {
        return {
          valid: false,
          error: 'Selecione pelo menos uma experiência para continuar.',
        };
      }
      return { valid: true };
    }
    case 2: {
      if (data.adults < 1) {
        return {
          valid: false,
          error: 'Informe pelo menos 1 adulto participante.',
        };
      }
      if (data.children < 0) {
        return {
          valid: false,
          error: 'A quantidade de crianças não pode ser negativa.',
        };
      }
      return { valid: true };
    }
    case 3: {
      if (data.services.includes('hospedagem') && data.stay.guestsCount < 1) {
        return {
          valid: false,
          error: 'Informe pelo menos 1 hóspede para a hospedagem.',
        };
      }
      return { valid: true };
    }
    case 4: {
      if (data.contact.name.trim().length < 2) {
        return {
          valid: false,
          error: 'Por favor, informe seu nome para prepararmos seu atendimento.',
        };
      }
      return { valid: true };
    }
    default:
      return { valid: true };
  }
}

export function formatIsoDateBr(isoDate?: string): string {
  if (!isoDate) return 'Ainda não definida';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatPeopleSummary(adults: number, children: number): string {
  const adultWord = adults === 1 ? 'adulto' : 'adultos';
  const childWord = children === 1 ? 'criança' : 'crianças';
  return `${adults} ${adultWord} e ${children} ${childWord}`;
}

export interface WhatsAppMessageOptions {
  serviceLabels?: Partial<Record<ServiceOptionId, string>>;
  greeting?: string;
  outro?: string;
  dishes?: MenuCatalogDish[];
}

export function buildWhatsAppMessage(
  data: QuestionnaireData,
  options?: WhatsAppMessageOptions
): string {
  const clientName = data.contact.name.trim() || 'Visitante';
  const clientPhone = data.contact.phone.trim();
  const peopleText = formatPeopleSummary(data.adults, data.children);
  const labels = {
    passeio: options?.serviceLabels?.passeio?.trim() || SERVICE_LABELS.passeio,
    hospedagem: options?.serviceLabels?.hospedagem?.trim() || SERVICE_LABELS.hospedagem,
    restaurante: options?.serviceLabels?.restaurante?.trim() || SERVICE_LABELS.restaurante,
  };

  const pricing = calculateReservationSummary(data, options?.dishes || []);
  const selectedLabels = data.services.map((id) => `• ${labels[id]}`);

  const lines: string[] = [
    options?.greeting?.trim() ||
      'Olá! Gostaria de solicitar um orçamento para conhecer a Raposa com o Raízes da Ilha.',
    '',
    `*Nome:* ${clientName}`,
  ];

  if (clientPhone) {
    lines.push(`*Telefone/WhatsApp:* ${clientPhone}`);
  }

  lines.push(
    '',
    `*Quantidade de pessoas:* ${peopleText}.`,
    '',
    '*Serviços desejados:*',
    ...selectedLabels
  );

  if (data.services.includes('passeio')) {
    lines.push(
      '',
      '*Informações sobre passeio:*',
      `Modalidade: ${pricing.tour.modalityLabel} (${formatBrl(pricing.tour.unitPrice)} por pessoa)`,
      `Pessoas no passeio: ${pricing.tour.peopleCount} (${formatBrl(pricing.tour.unitPrice)} por pessoa)`,
      `Subtotal do passeio: ${formatBrl(pricing.tour.subtotal)}`,
      `Data pretendida: ${formatIsoDateBr(data.tour.date)}`,
      `Observações: ${data.tour.notes.trim() || 'Nenhuma observação informada'}`,
      'Obs.: Horário sujeito à confirmação conforme a tábua da maré.'
    );
  }

  if (data.services.includes('hospedagem')) {
    const stayValueText = pricing.stay.requiresCustomQuote
      ? 'Mais de 10 pessoas — consultar valor especial e disponibilidade'
      : `${formatBrl(pricing.stay.subtotal ?? 0)} (${pricing.stay.tierLabel})`;

    lines.push(
      '',
      '*Informações sobre hospedagem:*',
      `Período base: 22 horas de permanência na casa`,
      `Tempo pretendido (dias ou horas): ${data.stay.duration.trim() || 'Ainda não definido'}`,
      `Quantidade de hóspedes: ${pricing.stay.guestsCount}`,
      `Valor da hospedagem: ${stayValueText}`
    );

    if (data.stay.arrivalDate || data.stay.arrivalTime) {
      lines.push(
        `Previsão de chegada: ${formatIsoDateBr(data.stay.arrivalDate)} às ${
          data.stay.arrivalTime.trim() || 'horário a confirmar'
        }`
      );
    }

    if (pricing.stay.showBedsExhaustedNotice) {
      lines.push('Aviso de acomodação: grupo a partir de 9 pessoas (redes e colchões adicionais).');
    }
  }

  if (data.services.includes('restaurante')) {
    lines.push(
      '',
      '*Informações sobre restaurante:*',
      `Data desejada: ${formatIsoDateBr(data.restaurant.date)}`
    );
    if (pricing.restaurant.items.length > 0) {
      lines.push('Itens pré-selecionados:');
      for (const item of pricing.restaurant.items) {
        lines.push(`- ${item.quantity}x ${item.nome} (${formatBrl(item.lineTotal)})`);
        if (item.note) {
          lines.push(`  Obs.: ${item.note}`);
        }
      }
      lines.push(`Subtotal do restaurante: ${formatBrl(pricing.restaurant.subtotal)}`);
    } else {
      lines.push('Subtotal do restaurante: A definir conforme consumo no cardápio');
    }
    lines.push(
      `Observações: ${data.restaurant.notes.trim() || 'Nenhuma observação informada'}`
    );
  }

  if (data.services.length > 0) {
    lines.push('', '*Resumo financeiro estimado:*');
    if (data.services.includes('passeio')) {
      lines.push(`• ${labels.passeio}: ${formatBrl(pricing.tour.subtotal)}`);
    }
    if (data.services.includes('hospedagem')) {
      lines.push(
        `• ${labels.hospedagem}: ${
          pricing.stay.requiresCustomQuote
            ? 'Sob consulta no WhatsApp'
            : formatBrl(pricing.stay.subtotal ?? 0)
        }`
      );
    }
    if (data.services.includes('restaurante')) {
      lines.push(
        `• ${labels.restaurante}: ${
          pricing.restaurant.totalItems > 0
            ? formatBrl(pricing.restaurant.subtotal)
            : 'A definir no cardápio'
        }`
      );
    }
    lines.push(
      `*TOTAL ESTIMADO:* ${pricing.formattedTotal}${
        pricing.hasPendingRestaurantNote && !pricing.hasCustomStayQuote
          ? ' (+ restaurante)'
          : ''
      }`
    );
  }

  if (data.additionalNotes.trim()) {
    lines.push('', '*Observações adicionais:*', data.additionalNotes.trim());
  }

  lines.push(
    '',
    options?.outro?.trim() ||
      'Gostaria de receber informações sobre valores, disponibilidade e opções de pacotes.'
  );

  return lines.join('\n');
}

export function buildWhatsAppQuoteUrl(
  data: QuestionnaireData,
  customWhatsAppNumber?: string,
  options?: WhatsAppMessageOptions
): string {
  const message = buildWhatsAppMessage(data, options);
  return createWhatsAppLink(message, customWhatsAppNumber);
}
