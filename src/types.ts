export interface SiteSettings {
  name: string;
  logo?: string;
  favicon?: string;

  // Hero Section
  heroBadge?: string;
  heroTitle: string;
  heroSub: string;
  heroImage?: string;
  heroCta1Text?: string;
  heroCta1Link?: string;
  heroCta2Text?: string;
  heroCta2Link?: string;
  heroScrollText?: string;

  // About Section
  aboutEyebrow?: string;
  aboutTitle: string;
  aboutText: string;
  aboutImage?: string;
  aboutChips?: string; // Comma separated or one per line
  aboutBadgeTitle?: string;
  aboutBadgeText?: string;

  // Packages Section
  packagesEyebrow?: string;
  packagesTitle?: string;
  packagesSub?: string;

  // Tour Section
  tourEyebrow?: string;
  tourTitle: string;
  tourSub?: string;
  tourBadge?: string;
  tourImage?: string;

  // Stays Section
  stayEyebrow?: string;
  stayTitle: string;
  staySub?: string;

  // Food Section
  foodEyebrow?: string;
  foodTitle: string;
  foodSub?: string;

  // Gallery Section
  galleryEyebrow?: string;
  galleryTitle?: string;
  gallerySub?: string;

  // Testimonials Section
  testEyebrow?: string;
  testTitle: string;
  testSub?: string;

  // Instagram Banner
  instagramTitle?: string;
  instagramSub?: string;
  instagramCta?: string;

  // Contact Section
  contactEyebrow?: string;
  contactTitle?: string;
  contactSub?: string;
  contactCta?: string;
  whatsapp?: string;
  whatsappAutoRedirect?: boolean;
  whatsappDefaultMsg?: string;
  instagram?: string;
  facebook?: string;
  tiktok?: string;
  youtube?: string;
  email?: string;
  address?: string;

  // Page & Navigation
  pageTitle?: string;
  navHomeLabel?: string;
  navAboutLabel?: string;
  navExperiencesLabel?: string;
  navGalleryLabel?: string;
  navContactLabel?: string;
  navCtaText?: string;
  navWhatsappCtaText?: string;
  aboutCtaText?: string;
  footerWhatsappLabel?: string;

  // Experiences Section (#experiencias)
  experiencesEyebrow?: string;
  experiencesTitle?: string;
  experiencesSub?: string;
  experiencesImage?: string;

  // Plan Your Experience Section (#questionario header + side card)
  planEyebrow?: string;
  planTitle?: string;
  planSub?: string;
  planStep1Title?: string;
  planStep1Desc?: string;
  planStep2Title?: string;
  planStep2Desc?: string;
  planStep3Title?: string;
  planStep3Desc?: string;
  planCardPhrase?: string;
  planCardCtaText?: string;
  planCardImage?: string;

  // Questionnaire Step 1 Cards (Passeio de barco, Hospedagem, Restaurante, Quero aproveitar tudo)
  qCardPasseioTitle?: string;
  qCardPasseioDesc?: string;
  qCardPasseioImage?: string;
  qCardHospedagemTitle?: string;
  qCardHospedagemDesc?: string;
  qCardHospedagemImage?: string;
  qCardRestauranteTitle?: string;
  qCardRestauranteDesc?: string;
  qCardRestauranteImage?: string;
  qCardTudoTitle?: string;
  qCardTudoDesc?: string;
  qCardTudoImage?: string;

  // Questionnaire Step Labels, Headings, Prompts & Buttons
  qStep1Tab?: string;
  qStep2Tab?: string;
  qStep3Tab?: string;
  qStep4Tab?: string;
  qStep5Tab?: string;
  qStep1Title?: string;
  qStep1Sub?: string;
  qCardChooseText?: string;
  qCardSelectedText?: string;
  qEmptySelectionText?: string;
  qStep2Title?: string;
  qStep2Sub?: string;
  qAdultsLabel?: string;
  qAdultsHint?: string;
  qChildrenLabel?: string;
  qChildrenHint?: string;
  qGroupSummaryLabel?: string;
  qStep3Title?: string;
  qStep3Sub?: string;
  qTourDateLabel?: string;
  qTourTideNotice?: string;
  qTourNotesLabel?: string;
  qTourNotesPlaceholder?: string;
  qStayDurationLabel?: string;
  qStayDurationPlaceholder?: string;
  qStayDurationHelp?: string;
  qStayGuestsLabel?: string;
  qStayGuestsHelp?: string;
  qRestDateLabel?: string;
  qRestNotesLabel?: string;
  qRestNotesPlaceholder?: string;
  qAdditionalNotesLabel?: string;
  qAdditionalNotesPlaceholder?: string;
  qStep4Title?: string;
  qStep4SubAuto?: string;
  qStep4SubManual?: string;
  qContactNameLabel?: string;
  qContactNamePlaceholder?: string;
  qContactPhoneLabel?: string;
  qContactPhonePlaceholder?: string;
  qStep4InfoNote?: string;
  qStep5Title?: string;
  qStep5Sub?: string;
  qStep5CtaText?: string;
  qStep5Hint?: string;
  qBtnBackText?: string;
  qBtnNextText?: string;
  qBtnFinishWhatsappText?: string;
  qBtnResetText?: string;
  qWhatsappGreeting?: string;
  qWhatsappOutro?: string;

  // Experience Modal Labels
  modalBackText?: string;
  modalGalleryLinkText?: string;
  modalPlanCtaText?: string;
  modalEmptyTitle?: string;
  modalEmptySub?: string;

  // Footer Section
  footerText: string;
  footerCopyright?: string;
  footerSub?: string;
}

export interface PackageItem {
  _id: string;
  nome: string;
  foto?: string;
  fotos?: string[];
  descricao: string;
  duracao: string;
  pessoas: string;
  inclusos: string;
  preco: number | string;
  promo?: number | string;
  ctaText?: string;
  ordem: number;
  ativo: boolean;
  _demo?: boolean;
}

export interface TourItem {
  _id: string;
  nome: string;
  foto?: string;
  fotos?: string[];
  duracao: string;
  roteiro: string;
  capacidade: string;
  pontos: string;
  horarios: string;
  info: string;
  preco: number | string;
  ctaText?: string;
  ordem: number;
  ativo: boolean;
  _demo?: boolean;
}

export interface StayItem {
  _id: string;
  nome: string;
  foto?: string;
  fotos?: string[];
  descricao: string;
  capacidade: string;
  comodidades: string;
  preco: number | string;
  info: string;
  ctaText?: string;
  ordem: number;
  ativo: boolean;
  _demo?: boolean;
}

export interface DishItem {
  _id: string;
  nome: string;
  foto?: string;
  fotos?: string[];
  descricao: string;
  categoria: string;
  preco: number | string;
  ordem: number;
  ativo: boolean;
  _demo?: boolean;
}

export interface GalleryItem {
  _id: string;
  foto: string;
  titulo: string;
  descricao: string;
  principal?: boolean;
  ordem: number;
  ativo: boolean;
  _demo?: boolean;
}

export interface TestimonialItem {
  _id: string;
  nome: string;
  foto?: string;
  texto: string;
  nota: number;
  data: string;
  ordem: number;
  ativo: boolean;
  _demo?: boolean;
}

export type ExperienceCategoryId = 'roteiros' | 'gastronomia' | 'cultura' | 'natureza';

export interface ExperienceCategoryConfig {
  id: ExperienceCategoryId;
  title: string;
  subtitle: string;
  modalTitle: string;
  modalSubtitle: string;
}

export interface ExperienceCategoryItem {
  _id: string;
  categoryId: ExperienceCategoryId;
  nome: string;
  subtitulo?: string;
  descricao: string;
  detalhe?: string;
  preco?: number | string;
  foto?: string;
  fotos?: string[];
  ordem: number;
  ativo: boolean;
}

export interface DigitalMenuTheme {
  primaryColor: string;
  secondaryColor: string;
  buttonColor: string;
  highlightColor: string;
  textColor: string;
}

export interface ImageCropConfig {
  zoom: number;
  posX: number;
  posY: number;
}

export interface ItemVariation {
  id: string;
  label: string;
  price: number;
  description?: string;
  available?: boolean;
}

export interface ItemAddon {
  id: string;
  name: string;
  price: number;
  available?: boolean;
  maxQty?: number;
}

export interface MilkOption {
  id: string;
  label: string;
  priceDelta?: number;
  priceByVariationId?: Record<string, number>;
}

export interface AvailabilityScheduleRule {
  pausedUntil?: string;
  daysOfWeek?: number[];
  startTime?: string;
  endTime?: string;
  preOrderNotice?: string;
}

export interface DigitalMenuCategory {
  id: string;
  name: string;
  order: number;
  visible?: boolean;
  subtitle?: string;
  image?: string;
  requiresAge18?: boolean;
  specialNotice?: string;
}

export interface DigitalMenuItem {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  price: number;
  photo: string;
  photoCrop?: ImageCropConfig;
  photoIsIllustrative?: boolean;
  available: boolean;
  order: number;
  variations?: ItemVariation[];
  flavors?: string[];
  milkOptions?: MilkOption[];
  accompaniments?: string[];
  customizableAccompaniments?: boolean;
  addons?: ItemAddon[];
  requiresAge18?: boolean;
  isFeatured?: boolean;
  availabilityRule?: AvailabilityScheduleRule;
}

export interface MenuGalleryImage {
  id: string;
  url: string;
  caption?: string;
  crop?: ImageCropConfig;
  order: number;
}

export interface DigitalMenu {
  id: string;
  restaurantId?: string;
  name: string;
  description?: string;
  logo?: string;
  active: boolean;
  isDefault: boolean;
  theme: DigitalMenuTheme;
  categories: DigitalMenuCategory[];
  items: DigitalMenuItem[];
  menuImages?: MenuGalleryImage[];
  updatedAt?: string;
}

export type FulfillmentType = 'delivery' | 'pickup' | 'dine_in';
export type PaymentMethodType = 'pix' | 'cash' | 'debit' | 'credit';
export type RestaurantOrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'delivered'
  | 'cancelled';

export interface WeekdaySchedule {
  day: number; // 0 (Sunday) .. 6 (Saturday)
  label: string;
  open: boolean;
  start: string; // HH:MM
  end: string; // HH:MM
}

export interface RestaurantDeliveryConfig {
  enabledModalities: FulfillmentType[];
  deliveryFee: number;
  freeDeliveryMin?: number;
  minOrderValue?: number;
  servedRegions: string[];
  estimatedPrepMinutes: number;
  acceptedPayments: PaymentMethodType[];
  discountPercent?: number;
  autoMessages?: {
    confirmation?: string;
    preparing?: string;
    ready?: string;
  };
}

export interface RestaurantProfile {
  id: string;
  slug: string;
  name: string;
  description: string;
  logo: string;
  logoCrop?: ImageCropConfig;
  coverImage: string;
  coverCrop?: ImageCropConfig;
  coverIsIllustrative?: boolean;
  address: string;
  phone: string;
  whatsapp: string;
  openingHoursText: string;
  schedule: WeekdaySchedule[];
  forceStatus: 'auto' | 'open' | 'closed';
  specialNotices: string[];
  pricingDisclaimer?: string;
  deliveryConfig: RestaurantDeliveryConfig;
  adminEmails: string[];
  defaultMenuId: string;
  active: boolean;
  isDefault: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface RestaurantCartItemAddon {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

export interface RestaurantCartItem {
  cartItemId: string;
  restaurantId: string;
  menuId: string;
  itemId: string;
  itemName: string;
  categoryId: string;
  categoryName: string;
  variationId?: string;
  variationLabel?: string;
  flavor?: string;
  milkOptionId?: string;
  milkOptionLabel?: string;
  removedAccompaniments?: string[];
  addons?: RestaurantCartItemAddon[];
  unitPrice: number;
  quantity: number;
  notes?: string;
  requiresAge18?: boolean;
  photo?: string;
}

export interface RestaurantOrderItemSnapshot {
  itemId: string;
  itemName: string;
  categoryId: string;
  categoryName: string;
  variationId?: string;
  variationLabel?: string;
  flavor?: string;
  milkOptionId?: string;
  milkOptionLabel?: string;
  removedAccompaniments?: string[];
  addons?: RestaurantCartItemAddon[];
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  notes?: string;
  requiresAge18?: boolean;
}

export interface RestaurantOrder {
  id: string;
  orderNumber: string;
  restaurantId: string;
  restaurantName: string;
  menuId: string;
  customerName: string;
  customerPhone: string;
  fulfillmentType: FulfillmentType;
  deliveryAddress?: string;
  deliveryRegion?: string;
  addressReference?: string;
  paymentMethod: PaymentMethodType;
  cashChangeFor?: number;
  generalNotes?: string;
  ageConfirmed18Plus: boolean;
  ageBirthYear?: number;
  items: RestaurantOrderItemSnapshot[];
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  total: number;
  status: RestaurantOrderStatus;
  statusHistory: Array<{
    status: RestaurantOrderStatus;
    at: string;
    by?: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface PriceHistoryEntry {
  id: string;
  restaurantId: string;
  menuId: string;
  itemId: string;
  itemName: string;
  previousPrice: number;
  newPrice: number;
  fieldChanged: string;
  changedByEmail: string;
  changedAt: string;
}

export interface AdminAuditLogEntry {
  id: string;
  restaurantId?: string;
  action: string;
  targetType: 'restaurant' | 'menu' | 'order' | 'category' | 'item';
  targetId: string;
  summary: string;
  actorEmail: string;
  createdAt: string;
}

export type GuestArrivalStatus = 'whatsapp_opened' | 'confirmed_sent' | 'acknowledged';

export interface GuestArrivalRecord {
  id: string;
  reservationId: string;
  clientName: string;
  clientPhone?: string;
  arrivalDate: string;
  arrivalTime: string;
  guestsCount: number;
  status: GuestArrivalStatus;
  adminNotes?: string;
  createdAt: string;
  confirmedAt?: string;
  updatedAt: string;
}

export interface AppData {
  settings: SiteSettings;
  packages: PackageItem[];
  tours: TourItem[];
  stays: StayItem[];
  dishes: DishItem[];
  gallery: GalleryItem[];
  tests: TestimonialItem[];
  experienceCategories?: ExperienceCategoryConfig[];
  experienceItems?: ExperienceCategoryItem[];
  digitalMenus?: DigitalMenu[];
  restaurants?: RestaurantProfile[];
}


