import { DishItem, SiteSettings, StayItem, TourItem } from '../types';
import { SERVICE_LABELS, ServiceOptionId } from './questionnaire';

export type QuestionnaireCardId = ServiceOptionId | 'tudo';

export interface ResolvedQuestionnaireCard {
  id: QuestionnaireCardId;
  title: string;
  description: string;
  imageUrl?: string;
}

const pickNonEmpty = (...candidates: Array<string | undefined>): string | undefined => {
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim() !== '') {
      return candidate;
    }
  }
  return undefined;
};

export function resolveServiceLabels(settings: Partial<SiteSettings>): Record<ServiceOptionId, string> {
  return {
    passeio: pickNonEmpty(settings.qCardPasseioTitle) ?? SERVICE_LABELS.passeio,
    hospedagem: pickNonEmpty(settings.qCardHospedagemTitle) ?? SERVICE_LABELS.hospedagem,
    restaurante: pickNonEmpty(settings.qCardRestauranteTitle) ?? SERVICE_LABELS.restaurante,
  };
}

export function resolveQuestionnaireCards(
  settings: Partial<SiteSettings>,
  tours: TourItem[] = [],
  stays: StayItem[] = [],
  dishes: DishItem[] = []
): ResolvedQuestionnaireCard[] {
  const labels = resolveServiceLabels(settings);

  return [
    {
      id: 'passeio',
      title: labels.passeio,
      description:
        pickNonEmpty(settings.qCardPasseioDesc) ??
        'Navegação pelos igarapés, manguezais e paisagens naturais da Raposa.',
      imageUrl: pickNonEmpty(settings.qCardPasseioImage, tours[0]?.foto, settings.tourImage),
    },
    {
      id: 'hospedagem',
      title: labels.hospedagem,
      description:
        pickNonEmpty(settings.qCardHospedagemDesc) ??
        'Descanso acolhedor em contato com a tranquilidade das águas.',
      imageUrl: pickNonEmpty(settings.qCardHospedagemImage, stays[0]?.foto, settings.aboutImage),
    },
    {
      id: 'restaurante',
      title: labels.restaurante,
      description:
        pickNonEmpty(settings.qCardRestauranteDesc) ??
        'Gastronomia regional preparada com ingredientes frescos locais.',
      imageUrl: pickNonEmpty(settings.qCardRestauranteImage, dishes[0]?.foto, settings.aboutImage),
    },
    {
      id: 'tudo',
      title: pickNonEmpty(settings.qCardTudoTitle) ?? 'Quero aproveitar tudo',
      description:
        pickNonEmpty(settings.qCardTudoDesc) ??
        'Seleciona passeio de barco + hospedagem + restaurante para uma vivência completa.',
      imageUrl: pickNonEmpty(settings.qCardTudoImage, settings.aboutImage, settings.heroImage),
    },
  ];
}

export function resolveStepTitles(settings: Partial<SiteSettings>): string[] {
  return [
    pickNonEmpty(settings.qStep1Tab) ?? 'Experiências',
    pickNonEmpty(settings.qStep2Tab) ?? 'Pessoas',
    pickNonEmpty(settings.qStep3Tab) ?? 'Detalhes',
    pickNonEmpty(settings.qStep4Tab) ?? 'Contato',
    pickNonEmpty(settings.qStep5Tab) ?? 'Resumo',
  ];
}

export const DEFAULT_HERO_INSTAGRAM_CTA_TEXT = 'Veja nossa hospedagem e barcos';

const LEGACY_HERO_CTA2_TEXT_RE =
  /^(reserve sua visita|fale\s+conosco[!.\s]*|veja nossa hospedagem e os barcos aqui)$/i;

export function normalizeHeroCta2Settings<
  T extends { heroCta2Text?: string; heroCta2Link?: string }
>(settings: T): T {
  const rawText = typeof settings.heroCta2Text === 'string' ? settings.heroCta2Text.trim() : '';
  const nextText =
    !rawText || LEGACY_HERO_CTA2_TEXT_RE.test(rawText)
      ? DEFAULT_HERO_INSTAGRAM_CTA_TEXT
      : settings.heroCta2Text;

  const rawLink = typeof settings.heroCta2Link === 'string' ? settings.heroCta2Link.trim() : '';
  const nextLink =
    rawLink.startsWith('#') || rawLink === 'https://instagram.com/raizesdailha'
      ? ''
      : settings.heroCta2Link;

  if (nextText === settings.heroCta2Text && nextLink === settings.heroCta2Link) {
    return settings;
  }

  return {
    ...settings,
    heroCta2Text: nextText,
    heroCta2Link: nextLink,
  };
}

export function resolveHeroInstagramUrl(settings: Partial<SiteSettings>): string {
  const customLink =
    typeof settings.heroCta2Link === 'string' &&
    settings.heroCta2Link.trim() !== '' &&
    !settings.heroCta2Link.trim().startsWith('#')
      ? settings.heroCta2Link
      : undefined;

  const raw = pickNonEmpty(customLink, settings.instagram) ?? 'https://instagram.com/raizesdailha';
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const cleanHandle = trimmed.replace(/^@+/, '').replace(/^instagram\.com\//i, '');
  return cleanHandle ? `https://instagram.com/${cleanHandle}` : 'https://instagram.com/raizesdailha';
}
