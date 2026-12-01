import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { formatWhatsAppDisplay } from '../config/whatsapp';
import {
  ALL_SERVICE_IDS,
  INITIAL_QUESTIONNAIRE_DATA,
  MenuCatalogDish,
  QuestionnaireData,
  STAY_22H_MANDATORY_NOTICE,
  STAY_ARRIVAL_EXPLANATORY_TEXT,
  STAY_ARRIVAL_QUICK_TIMES,
  STAY_BEDS_EXHAUSTED_MESSAGE,
  STAY_OVER_LIMIT_MESSAGE,
  ServiceOptionId,
  TOUR_MAX_PEOPLE,
  TOUR_MIN_PEOPLE,
  TOUR_MODALITY_LABELS,
  TOUR_RATES,
  TOUR_TIDE_MANDATORY_NOTICE,
  TourModality,
  buildStayArrivalWhatsAppUrl,
  buildTourScheduleInquiryUrl,
  buildWhatsAppQuoteUrl,
  calculateReservationSummary,
  clampStayGuestsCount,
  clampTourPeopleCount,
  formatBrl,
  formatIsoDateBr,
  formatPeopleSummary,
  getTotalPeople,
  isAllServicesSelected,
  toggleAllServices,
  toggleSingleService,
  validateStayArrivalSchedule,
  validateStep,
} from '../utils/questionnaire';
import {
  confirmGuestArrivalWhatsApp,
  submitGuestArrival,
} from '../utils/serverApi';
import {
  resolveQuestionnaireCards,
  resolveServiceLabels,
  resolveStepTitles,
} from '../utils/siteContent';
import { QuestionnaireMenuSpace } from './QuestionnaireMenuSpace';
import { SectionEditBadge } from './SectionEditBadge';
import {
  MobileReservationCartBar,
  ReservationCartSidebar,
} from './ReservationCartSummary';
import {
  Anchor,
  Home,
  Utensils,
  Sparkles,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Minus,
  Plus,
  Calendar,
  Users,
  MessageCircle,
  Edit3,
  Edit2,
  RotateCcw,
  AlertCircle,
  AlertTriangle,
  Search,
  Heart,
  ArrowRight,
  Loader2,
} from 'lucide-react';

interface ServiceCardMeta {
  id: ServiceOptionId | 'tudo';
  title: string;
  description: string;
  icon: React.ReactNode;
  imageUrl?: string;
}

interface BookingQuestionnaireProps {
  preselectedService?: ServiceOptionId | null;
  onClearPreselectedService?: () => void;
}

export const BookingQuestionnaire: React.FC<BookingQuestionnaireProps> = ({
  preselectedService,
  onClearPreselectedService,
}) => {
  const {
    settings,
    tours,
    stays,
    dishes,
    activeDishes,
    digitalMenus,
    activeDigitalMenus,
    isCloudAdmin,
    isRestaurantAdmin,
    editMode,
    openAdminTo,
    setHasMobileCartBar,
  } = useApp();

  const [currentStep, setCurrentStep] = useState<number>(1);
  const [maxReachedStep, setMaxReachedStep] = useState<number>(1);
  const [formData, setFormData] = useState<QuestionnaireData>(INITIAL_QUESTIONNAIRE_DATA);
  const [stepError, setStepError] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [autoForwardedNotice, setAutoForwardedNotice] = useState<boolean>(false);
  const [isMobileCartOpen, setIsMobileCartOpen] = useState<boolean>(false);
  const [arrivalSubmitting, setArrivalSubmitting] = useState<boolean>(false);
  const [arrivalError, setArrivalError] = useState<string | null>(null);
  const [arrivalSubmission, setArrivalSubmission] = useState<{
    id: string;
    confirmToken: string;
    whatsappUrl: string;
    confirmedSent: boolean;
  } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const autoForwardLinkRef = useRef<HTMLAnchorElement>(null);
  const arrivalWhatsappLinkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!preselectedService) return;
    setFormData((prev) => ({
      ...prev,
      services: prev.services.includes(preselectedService)
        ? prev.services
        : [...prev.services, preselectedService],
    }));
    setCurrentStep(1);
    setStepError(null);
    onClearPreselectedService?.();
  }, [preselectedService, onClearPreselectedService]);

  useEffect(() => {
    setHasMobileCartBar(formData.services.length > 0);
    if (formData.services.length === 0) {
      setIsMobileCartOpen(false);
    }
    return () => {
      setHasMobileCartBar(false);
    };
  }, [formData.services.length, setHasMobileCartBar]);

  const scrollCardIntoView = () => {
    cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const stepTitles = useMemo(() => resolveStepTitles(settings), [settings]);
  const serviceLabels = useMemo(() => resolveServiceLabels(settings), [settings]);

  const serviceCards: ServiceCardMeta[] = useMemo(() => {
    const resolved = resolveQuestionnaireCards(settings, tours, stays, dishes);
    const icons: Record<ServiceOptionId | 'tudo', React.ReactNode> = {
      passeio: <Anchor size={20} />,
      hospedagem: <Home size={20} />,
      restaurante: <Utensils size={20} />,
      tudo: <Sparkles size={20} />,
    };
    return resolved.map((card) => ({
      ...card,
      icon: icons[card.id],
    }));
  }, [settings, tours, stays, dishes]);

  // Reset image error cache whenever custom card image URLs change
  useEffect(() => {
    setFailedImages({});
  }, [
    settings.qCardPasseioImage,
    settings.qCardHospedagemImage,
    settings.qCardRestauranteImage,
    settings.qCardTudoImage,
  ]);

  const allSelected = isAllServicesSelected(formData.services);
  const totalPeople = getTotalPeople(formData);
  const progressPercent = Math.round((currentStep / 5) * 100);

  const menuCatalogItems = useMemo<MenuCatalogDish[]>(() => {
    if (activeDigitalMenus.length > 0) {
      const seen = new Set<string>();
      const collected: MenuCatalogDish[] = [];
      for (const menu of activeDigitalMenus) {
        for (const item of menu.items) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            collected.push(item);
          }
        }
      }
      return collected;
    }
    return activeDishes;
  }, [activeDigitalMenus, activeDishes]);

  const pricing = useMemo(
    () => calculateReservationSummary(formData, menuCatalogItems),
    [formData, menuCatalogItems]
  );

  const whatsappMessageOptions = useMemo(
    () => ({
      serviceLabels,
      greeting: settings.qWhatsappGreeting,
      outro: settings.qWhatsappOutro,
      dishes: menuCatalogItems,
    }),
    [serviceLabels, settings.qWhatsappGreeting, settings.qWhatsappOutro, menuCatalogItems]
  );
  const whatsappUrl = useMemo(
    () => buildWhatsAppQuoteUrl(formData, settings.whatsapp, whatsappMessageOptions),
    [formData, settings.whatsapp, whatsappMessageOptions]
  );

  const tourScheduleInquiryUrl = useMemo(
    () =>
      buildTourScheduleInquiryUrl(
        formData.tour.modality || '4h',
        pricing.tour.peopleCount,
        settings.whatsapp
      ),
    [formData.tour.modality, pricing.tour.peopleCount, settings.whatsapp]
  );

  const handleToggleCard = (cardId: ServiceOptionId | 'tudo') => {
    setStepError(null);
    setFormData((prev) => {
      const nextServices =
        cardId === 'tudo'
          ? toggleAllServices(prev.services)
          : toggleSingleService(prev.services, cardId);
      return {
        ...prev,
        services: nextServices,
      };
    });
  };

  const handleAdultsChange = (delta: number) => {
    setStepError(null);
    setFormData((prev) => {
      const nextAdults = Math.max(1, Math.min(40, prev.adults + delta));
      const nextTotal = nextAdults + prev.children;
      return {
        ...prev,
        adults: nextAdults,
        stay: {
          ...prev.stay,
          guestsCount: prev.stay.guestsManuallyEdited
            ? prev.stay.guestsCount
            : nextTotal,
        },
      };
    });
  };

  const handleChildrenChange = (delta: number) => {
    setStepError(null);
    setFormData((prev) => {
      const nextChildren = Math.max(0, Math.min(30, prev.children + delta));
      const nextTotal = prev.adults + nextChildren;
      return {
        ...prev,
        children: nextChildren,
        stay: {
          ...prev.stay,
          guestsCount: prev.stay.guestsManuallyEdited
            ? prev.stay.guestsCount
            : nextTotal,
        },
      };
    });
  };

  const handleTourModalityChange = (modality: TourModality) => {
    setStepError(null);
    setFormData((prev) => ({
      ...prev,
      tour: {
        ...prev.tour,
        modality,
      },
    }));
  };

  const handleTourPeopleDelta = (delta: number) => {
    setStepError(null);
    setFormData((prev) => ({
      ...prev,
      tour: {
        ...prev.tour,
        peopleCount: clampTourPeopleCount(prev.tour.peopleCount + delta),
      },
    }));
  };

  const handleTourPeopleInput = (rawValue: string) => {
    setStepError(null);
    const nextValue = rawValue.trim() === '' ? 0 : clampTourPeopleCount(rawValue);
    setFormData((prev) => ({
      ...prev,
      tour: {
        ...prev.tour,
        peopleCount: nextValue,
      },
    }));
  };

  const handleStayGuestsChange = (delta: number) => {
    setStepError(null);
    setFormData((prev) => ({
      ...prev,
      stay: {
        ...prev.stay,
        guestsManuallyEdited: true,
        guestsCount: clampStayGuestsCount(prev.stay.guestsCount + delta),
      },
    }));
  };

  const handleStayGuestsInput = (rawValue: string) => {
    setStepError(null);
    const nextValue = rawValue.trim() === '' ? 1 : clampStayGuestsCount(rawValue);
    setFormData((prev) => ({
      ...prev,
      stay: {
        ...prev.stay,
        guestsManuallyEdited: true,
        guestsCount: nextValue,
      },
    }));
  };

  const handleDishQuantityChange = (dishId: string, delta: number) => {
    setStepError(null);
    setFormData((prev) => {
      const currentQty = prev.restaurant.selectedDishes[dishId] || 0;
      const nextQty = Math.max(0, Math.min(50, currentQty + delta));
      const nextMap = { ...prev.restaurant.selectedDishes };
      if (nextQty <= 0) {
        delete nextMap[dishId];
      } else {
        nextMap[dishId] = nextQty;
      }
      return {
        ...prev,
        restaurant: {
          ...prev.restaurant,
          selectedDishes: nextMap,
        },
      };
    });
  };

  const handleSubmitStayArrival = async () => {
    setArrivalError(null);
    const validation = validateStayArrivalSchedule(
      formData.stay.arrivalDate,
      formData.stay.arrivalTime
    );
    if (!validation.valid) {
      setArrivalError(validation.error || 'Preencha data e horário de chegada.');
      return;
    }

    const targetUrl = buildStayArrivalWhatsAppUrl(
      {
        arrivalDate: formData.stay.arrivalDate,
        arrivalTime: formData.stay.arrivalTime,
        guestsCount: formData.stay.guestsCount,
      },
      settings.whatsapp
    );

    setArrivalSubmitting(true);
    try {
      const saved = await submitGuestArrival({
        clientName: formData.contact.name.trim() || 'Hóspede do site',
        clientPhone: formData.contact.phone.trim(),
        arrivalDate: formData.stay.arrivalDate,
        arrivalTime: formData.stay.arrivalTime,
        guestsCount: formData.stay.guestsCount,
      });

      setArrivalSubmission({
        id: saved.arrival.id,
        confirmToken: saved.confirmToken,
        whatsappUrl: targetUrl,
        confirmedSent: false,
      });

      if (arrivalWhatsappLinkRef.current) {
        arrivalWhatsappLinkRef.current.href = targetUrl;
        arrivalWhatsappLinkRef.current.click();
      }
    } catch (err) {
      setArrivalError(
        err instanceof Error
          ? err.message
          : 'Não foi possível registrar os dados de chegada.'
      );
    } finally {
      setArrivalSubmitting(false);
    }
  };

  const handleConfirmArrivalSent = async () => {
    if (!arrivalSubmission) return;
    try {
      await confirmGuestArrivalWhatsApp(
        arrivalSubmission.id,
        arrivalSubmission.confirmToken
      );
      setArrivalSubmission((prev) =>
        prev ? { ...prev, confirmedSent: true } : null
      );
    } catch (err) {
      setArrivalError(
        err instanceof Error ? err.message : 'Erro ao confirmar envio.'
      );
    }
  };

  const autoRedirectEnabled = settings.whatsappAutoRedirect !== false;
  const formattedDestinationNumber = formatWhatsAppDisplay(settings.whatsapp);

  const goToNextStep = () => {
    const result = validateStep(currentStep, formData);
    if (!result.valid) {
      setStepError(result.error || 'Verifique os campos antes de avançar.');
      scrollCardIntoView();
      return;
    }
    setStepError(null);
    const nextStep = Math.min(5, currentStep + 1);

    // Ao concluir o questionário (etapa 4 -> etapa 5), encaminha para o WhatsApp configurado
    if (currentStep === 4 && nextStep === 5 && autoRedirectEnabled) {
      const targetUrl = buildWhatsAppQuoteUrl(
        formData,
        settings.whatsapp,
        whatsappMessageOptions
      );
      setAutoForwardedNotice(true);
      if (autoForwardLinkRef.current) {
        autoForwardLinkRef.current.href = targetUrl;
        autoForwardLinkRef.current.click();
      }
    } else {
      setAutoForwardedNotice(false);
    }

    setCurrentStep(nextStep);
    setMaxReachedStep((prev) => Math.max(prev, nextStep));
    scrollCardIntoView();
  };

  const goToPrevStep = () => {
    setStepError(null);
    setAutoForwardedNotice(false);
    setCurrentStep((prev) => Math.max(1, prev - 1));
    scrollCardIntoView();
  };

  const jumpToStep = (targetStep: number) => {
    if (targetStep === currentStep) return;
    // Allow going back freely; going forward validates intermediate steps
    if (targetStep < currentStep) {
      setStepError(null);
      setAutoForwardedNotice(false);
      setCurrentStep(targetStep);
      scrollCardIntoView();
      return;
    }
    if (targetStep <= maxReachedStep) {
      for (let s = currentStep; s < targetStep; s += 1) {
        const res = validateStep(s, formData);
        if (!res.valid) {
          setStepError(res.error || 'Complete esta etapa antes de avançar.');
          setCurrentStep(s);
          scrollCardIntoView();
          return;
        }
      }
      setStepError(null);
      setAutoForwardedNotice(false);
      setCurrentStep(targetStep);
      scrollCardIntoView();
    }
  };

  const handleReset = () => {
    setFormData(INITIAL_QUESTIONNAIRE_DATA);
    setStepError(null);
    setAutoForwardedNotice(false);
    setIsMobileCartOpen(false);
    setArrivalSubmission(null);
    setArrivalError(null);
    setCurrentStep(1);
    setMaxReachedStep(1);
  };

  const cardPriceHints: Record<ServiceOptionId | 'tudo', string> = {
    passeio: '4h: R$ 90,00 · 8h: R$ 110,00 / pessoa',
    hospedagem: 'A partir de R$ 150,00 (22 horas)',
    restaurante: 'Confira o cardápio do restaurante',
    tudo: 'Monte seu pacote completo',
  };

  const renderTourPeopleControl = () => (
    <div
      data-testid="tour-people-control"
      className="rounded-2xl bg-[var(--card)] border border-[var(--line)] p-4 sm:p-5 space-y-4"
    >
      {/* Modalidades 4 horas (R$ 90) vs 8 horas (R$ 110) */}
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-[#44757A]">
          Escolha a duração do passeio de barco:
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {(['4h', '8h'] as TourModality[]).map((mod) => {
            const isSelected = pricing.tour.modality === mod;
            const rate = TOUR_RATES[mod];
            return (
              <button
                key={mod}
                type="button"
                data-testid={`tour-modality-${mod}`}
                aria-pressed={isSelected}
                onClick={() => handleTourModalityChange(mod)}
                className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer ${
                  isSelected
                    ? 'bg-[#44757A] text-[#F6F2E4] border-[#44757A] shadow-sm'
                    : 'bg-[var(--off)] text-[#1D373A] border-[var(--line)] hover:border-[#44757A]/50'
                }`}
              >
                <div>
                  <span className="block text-sm font-bold">
                    {TOUR_MODALITY_LABELS[mod]}
                  </span>
                  <span
                    className={`block text-[11px] ${
                      isSelected ? 'text-[#F6F2E4]/85' : 'text-[#1C3437]/70'
                    }`}
                  >
                    Por pessoa · embarque conforme maré
                  </span>
                </div>
                <span
                  className={`text-sm font-extrabold tabular-nums shrink-0 ${
                    isSelected ? 'text-[#DE952F]' : 'text-[#44757A]'
                  }`}
                >
                  {formatBrl(rate)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-start justify-between gap-4 pt-1 border-t border-[var(--line)]">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#1D373A]">
            Quantas pessoas irão no passeio de barco?
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
            <span
              data-testid="tour-unit-price-badge"
              className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#44757A]/12 text-[#1D373A] font-semibold tabular-nums"
            >
              {formatBrl(pricing.tour.unitPrice)} por pessoa ({pricing.tour.modality === '8h' ? '8 horas' : '4 horas'})
            </span>
            <span className="text-[#1C3437]/75 font-medium">
              Limite máximo: 35 pessoas
            </span>
          </div>
        </div>

        <div className="text-right shrink-0">
          <p className="text-[11px] uppercase tracking-wider text-[#1C3437]/65 font-semibold">
            Subtotal do passeio
          </p>
          <p
            data-testid="tour-subtotal"
            className="text-lg font-serif font-bold text-[#44757A] tabular-nums"
          >
            {formatBrl(pricing.tour.subtotal)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            data-testid="tour-people-minus"
            aria-label="Diminuir pessoas no passeio"
            disabled={pricing.tour.peopleCount <= TOUR_MIN_PEOPLE}
            onClick={() => handleTourPeopleDelta(-1)}
            className="w-10 h-10 rounded-full border border-[var(--line)] bg-[var(--off)] hover:bg-[var(--sand)] disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Minus size={16} />
          </button>

          <input
            type="number"
            min={TOUR_MIN_PEOPLE}
            max={TOUR_MAX_PEOPLE}
            step={1}
            inputMode="numeric"
            data-testid="tour-people-input"
            aria-label="Quantidade de pessoas no passeio de barco"
            value={pricing.tour.peopleCount}
            onChange={(e) => handleTourPeopleInput(e.target.value)}
            className="w-16 text-center font-bold text-base bg-[var(--off)] border border-[var(--line)] rounded-xl py-2 text-[#1D373A] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#44757A]"
          />

          <button
            type="button"
            data-testid="tour-people-plus"
            aria-label="Aumentar pessoas no passeio"
            disabled={pricing.tour.isMaxReached}
            onClick={() => handleTourPeopleDelta(1)}
            className="w-10 h-10 rounded-full border border-[var(--line)] bg-[#44757A] text-white hover:bg-[#31575B] disabled:opacity-35 disabled:bg-[#44757A]/50 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Plus size={16} />
          </button>

          <span className="text-xs text-[#1C3437]/75 font-medium tabular-nums">
            {pricing.tour.peopleCount === 1 ? '1 pessoa' : `${pricing.tour.peopleCount} pessoas`}
          </span>
        </div>

        <span className="text-xs text-[#1C3437]/65 tabular-nums">
          {pricing.tour.peopleCount} × {formatBrl(pricing.tour.unitPrice)}
        </span>
      </div>

      {pricing.tour.isMaxReached && (
        <div
          data-testid="tour-max-reached"
          role="status"
          className="rounded-xl bg-[#DE952F]/18 border border-[#DE952F]/50 px-3.5 py-2.5 text-xs text-[#1D373A] font-semibold flex items-center gap-2"
        >
          <AlertCircle size={15} className="text-[#B74C1E] shrink-0" />
          <span>Capacidade máxima do barco atingida (limite máximo: 35 pessoas).</span>
        </div>
      )}

      {/* Aviso obrigatório sobre maré e horários + botão CONSULTAR HORÁRIOS DISPONÍVEIS */}
      <div
        data-testid="tour-tide-notice"
        role="note"
        className="rounded-2xl bg-amber-50 border-2 border-amber-300 p-4 space-y-3 text-amber-950"
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-xs sm:text-sm font-bold leading-relaxed tracking-wide">
              {settings.qTourTideNotice || TOUR_TIDE_MANDATORY_NOTICE}
            </p>
            <p className="text-[11px] text-amber-900/80">
              A seleção neste formulário não confirma automaticamente o horário nem o dia do passeio. Consulte nossa equipe para confirmar a tábua da maré.
            </p>
          </div>
        </div>

        <a
          href={tourScheduleInquiryUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="tour-consult-schedule-btn"
          className="inline-flex items-center justify-center gap-2 bg-[#25d366] hover:bg-[#20ba5a] text-white font-bold text-xs uppercase tracking-wider px-4 py-2.5 rounded-full shadow-sm transition-colors"
        >
          <MessageCircle size={15} />
          <span>CONSULTAR HORÁRIOS DISPONÍVEIS</span>
        </a>
      </div>
    </div>
  );

  const renderStayGuestsControl = () => (
    <div
      data-testid="stay-guests-control"
      className="rounded-2xl bg-[var(--card)] border border-[var(--line)] p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#1D373A]">
            {settings.qStayGuestsLabel || 'Quantas pessoas ficarão hospedadas?'}
          </p>
          <p className="text-xs text-[#1C3437]/70 mt-0.5">
            {settings.qStayGuestsHelp || 'Valor por faixa de ocupação (não multiplicado por pessoa).'}
          </p>
        </div>

        <div className="text-right shrink-0">
          <p className="text-[11px] uppercase tracking-wider text-[#1C3437]/65 font-semibold">
            Subtotal da hospedagem
          </p>
          <p
            data-testid="stay-subtotal"
            className={`text-lg font-serif font-bold tabular-nums ${
              pricing.stay.requiresCustomQuote ? 'text-[#B74C1E]' : 'text-[#44757A]'
            }`}
          >
            {pricing.stay.requiresCustomQuote
              ? 'Sob consulta no WhatsApp'
              : formatBrl(pricing.stay.subtotal ?? 0)}
          </p>
        </div>
      </div>

      {/* Aviso obrigatório sobre período de 22 horas */}
      <div
        data-testid="stay-22h-notice"
        role="note"
        className="rounded-xl bg-[#44757A]/10 border border-[#44757A]/35 px-3.5 py-2.5 text-xs font-bold text-[#1D373A] flex items-start gap-2"
      >
        <Clock size={16} className="text-[#44757A] shrink-0 mt-0.5" />
        <span>{STAY_22H_MANDATORY_NOTICE}</span>
      </div>

      {/* Faixas de ocupação */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
        <div
          className={`px-2.5 py-1.5 rounded-lg border font-medium ${
            pricing.stay.guestsCount === 1
              ? 'bg-[#44757A] text-[#F6F2E4] border-[#44757A]'
              : 'bg-[var(--off)] text-[#1C3437]/75 border-[var(--line)]'
          }`}
        >
          1 pessoa: R$ 150,00
        </div>
        <div
          className={`px-2.5 py-1.5 rounded-lg border font-medium ${
            pricing.stay.guestsCount >= 2 && pricing.stay.guestsCount <= 4
              ? 'bg-[#44757A] text-[#F6F2E4] border-[#44757A]'
              : 'bg-[var(--off)] text-[#1C3437]/75 border-[var(--line)]'
          }`}
        >
          2 a 4 pessoas: R$ 300,00
        </div>
        <div
          className={`px-2.5 py-1.5 rounded-lg border font-medium ${
            pricing.stay.guestsCount >= 5 && pricing.stay.guestsCount <= 10
              ? 'bg-[#44757A] text-[#F6F2E4] border-[#44757A]'
              : 'bg-[var(--off)] text-[#1C3437]/75 border-[var(--line)]'
          }`}
        >
          5 a 10 pessoas: R$ 600,00
        </div>
        <div
          className={`px-2.5 py-1.5 rounded-lg border font-medium ${
            pricing.stay.requiresCustomQuote
              ? 'bg-[#B74C1E] text-white border-[#B74C1E]'
              : 'bg-[var(--off)] text-[#1C3437]/75 border-[var(--line)]'
          }`}
        >
          11+ pessoas: WhatsApp
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            data-testid="stay-guests-minus"
            aria-label="Diminuir hóspedes"
            disabled={pricing.stay.guestsCount <= 1}
            onClick={() => handleStayGuestsChange(-1)}
            className="w-10 h-10 rounded-full border border-[var(--line)] bg-[var(--off)] hover:bg-[var(--sand)] disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Minus size={16} />
          </button>

          <input
            type="number"
            min={1}
            max={50}
            step={1}
            inputMode="numeric"
            data-testid="stay-guests-input"
            aria-label="Quantidade de hóspedes na hospedagem"
            value={pricing.stay.guestsCount}
            onChange={(e) => handleStayGuestsInput(e.target.value)}
            className="w-16 text-center font-bold text-base bg-[var(--off)] border border-[var(--line)] rounded-xl py-2 text-[#1D373A] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#44757A]"
          />

          <button
            type="button"
            data-testid="stay-guests-plus"
            aria-label="Aumentar hóspedes"
            disabled={pricing.stay.guestsCount >= 50}
            onClick={() => handleStayGuestsChange(1)}
            className="w-10 h-10 rounded-full border border-[var(--line)] bg-[#44757A] text-white hover:bg-[#31575B] disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Plus size={16} />
          </button>

          <span
            data-testid="stay-guests-count"
            className="text-xs text-[#1C3437]/75 font-medium tabular-nums"
          >
            {pricing.stay.guestsCount === 1
              ? '1 pessoa'
              : `${pricing.stay.guestsCount} pessoas`}
          </span>
        </div>

        <span className="text-xs font-medium text-[#44757A]">
          {pricing.stay.tierLabel}
        </span>
      </div>

      {/* Aviso obrigatório a partir de 9 pessoas (camas e redes - texto integral preservado) */}
      {pricing.stay.showBedsExhaustedNotice && (
        <div
          data-testid="stay-beds-warning"
          role="note"
          className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 text-xs leading-relaxed text-amber-950 flex items-start gap-2.5"
        >
          <AlertTriangle size={17} className="text-amber-600 shrink-0 mt-0.5" />
          <p className="font-medium">{STAY_BEDS_EXHAUSTED_MESSAGE}</p>
        </div>
      )}

      {/* Orientação para mais de 10 pessoas */}
      {pricing.stay.requiresCustomQuote && (
        <div
          data-testid="stay-over-limit-notice"
          role="status"
          className="rounded-xl bg-[#B74C1E]/10 border border-[#B74C1E]/35 p-4 text-xs sm:text-sm leading-relaxed text-[#1D373A] space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <MessageCircle size={18} className="text-[#B74C1E] shrink-0 mt-0.5" />
            <p className="font-semibold">{STAY_OVER_LIMIT_MESSAGE}</p>
          </div>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="stay-over-limit-whatsapp"
            className="inline-flex items-center gap-2 bg-[#25d366] hover:bg-[#20ba5a] text-white font-bold text-xs px-4 py-2.5 rounded-full shadow-sm transition-colors"
          >
            <MessageCircle size={15} />
            <span>Consultar orçamento no WhatsApp</span>
          </a>
        </div>
      )}
    </div>
  );

  const renderRestaurantMenuControl = () => (
    <div data-testid="restaurant-menu-control" className="space-y-3">
      <QuestionnaireMenuSpace
        menus={activeDigitalMenus.length > 0 ? activeDigitalMenus : digitalMenus}
        selectedDishes={formData.restaurant.selectedDishes}
        onQuantityChange={handleDishQuantityChange}
        isAdmin={isCloudAdmin || isRestaurantAdmin || editMode}
        onManageMenu={() => openAdminTo('digital-menus')}
      />
    </div>
  );

  return (
    <section
      id="questionario"
      className={`scroll-mt-20 py-20 sm:py-24 bg-[#F6F2E4] text-[#1C3437] relative ${
        formData.services.length > 0 ? 'pb-32 lg:pb-24' : ''
      }`}
    >
      <div className="max-w-[1180px] mx-auto px-5 sm:px-6">
        <div className="flex justify-end mb-3">
          <SectionEditBadge
            tab="questionnaire"
            label="Editar Cards, Imagens & Textos do Questionário"
          />
        </div>

        {/* Reference-matched Header: 3-step roadmap left + Atmospheric CTA card right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center mb-14 sm:mb-16">
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="w-7 h-0.5 bg-[#DE952F] rounded-full" />
                <p className="eyebrow uppercase tracking-[0.2em] text-xs font-bold text-[#B74C1E]">
                  {settings.planEyebrow || 'Planeje sua experiência'}
                </p>
              </div>
              <h2 className="font-serif text-3xl sm:text-4xl lg:text-[2.75rem] font-bold text-[#1D373A] leading-tight">
                {settings.planTitle || 'Da ideia ao passeio perfeito'}
              </h2>
              <p className="text-sm sm:text-base text-[#1C3437]/85 max-w-xl">
                {settings.planSub || 'Siga alguns passos simples e comece sua jornada pela ilha.'}
              </p>
            </div>

            {/* 3 Visual Steps */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-3 relative">
              <div
                className="hidden sm:block absolute top-6 left-[18%] right-[18%] h-px bg-[#DE952F]/65"
                aria-hidden="true"
              />

              <div className="flex flex-col items-center text-center gap-2 relative z-10">
                <span className="w-7 h-7 rounded-full bg-[#44757A] text-[#F6F2E4] text-xs font-bold flex items-center justify-center shadow tabular-nums">
                  1
                </span>
                <Search size={24} strokeWidth={1.8} className="text-[#44757A] mt-1" />
                <h3 className="font-serif text-lg font-bold text-[#1D373A]">
                  {settings.planStep1Title || 'Explore'}
                </h3>
                <p className="text-xs text-[#1C3437]/80 leading-snug">
                  {settings.planStep1Desc || 'Conheça nossas opções de passeios'}
                </p>
              </div>

              <div className="flex flex-col items-center text-center gap-2 relative z-10">
                <span className="w-7 h-7 rounded-full bg-[#44757A] text-[#F6F2E4] text-xs font-bold flex items-center justify-center shadow tabular-nums">
                  2
                </span>
                <Calendar size={24} strokeWidth={1.8} className="text-[#44757A] mt-1" />
                <h3 className="font-serif text-lg font-bold text-[#1D373A]">
                  {settings.planStep2Title || 'Escolha'}
                </h3>
                <p className="text-xs text-[#1C3437]/80 leading-snug">
                  {settings.planStep2Desc || 'Reserve a experiência que mais combina com você'}
                </p>
              </div>

              <div className="flex flex-col items-center text-center gap-2 relative z-10">
                <span className="w-7 h-7 rounded-full bg-[#44757A] text-[#F6F2E4] text-xs font-bold flex items-center justify-center shadow tabular-nums">
                  3
                </span>
                <Heart size={24} strokeWidth={1.8} className="text-[#44757A] mt-1" />
                <h3 className="font-serif text-lg font-bold text-[#1D373A]">
                  {settings.planStep3Title || 'Viva'}
                </h3>
                <p className="text-xs text-[#1C3437]/80 leading-snug">
                  {settings.planStep3Desc || 'Aproveite cada momento na Raposa!'}
                </p>
              </div>
            </div>
          </div>

          {/* Right Atmospheric Blue CTA Card */}
          <div className="lg:col-span-5">
            <div className="relative rounded-3xl overflow-hidden bg-[#44757A] text-[#F6F2E4] p-8 sm:p-10 text-center shadow-xl shadow-black/20 border border-[#578B90] flex flex-col items-center justify-center min-h-[260px]">
              {(settings.planCardImage || settings.heroImage) && (
                <img
                  src={settings.planCardImage || settings.heroImage}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-15 mix-blend-luminosity"
                />
              )}
              <div className="relative z-10 space-y-4 max-w-xs mx-auto">
                <h3 className="font-serif text-2xl sm:text-3xl font-bold text-[#F6F2E4]">
                  {settings.name}
                </h3>
                <p className="font-serif italic text-base sm:text-lg text-[#F6F2E4]/92 leading-snug whitespace-pre-line">
                  {settings.planCardPhrase || 'Mais que um destino,\numa conexão.'}
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={scrollCardIntoView}
                    className="inline-flex items-center gap-2 bg-[#F6F2E4] hover:bg-white text-[#44757A] font-bold text-xs sm:text-sm px-6 py-2.5 rounded-full shadow-md transition-all hover:-translate-y-0.5 cursor-pointer"
                  >
                    <span>{settings.planCardCtaText || 'Reserve agora'}</span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Main Interactive Questionnaire + Real-time Delivery Cart Grid */}
        <div
          ref={cardRef}
          className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start"
        >
        <div
          data-testid="questionnaire-card"
          data-step={currentStep}
          className="lg:col-span-8 bg-[var(--card)] border border-[var(--line)] rounded-3xl shadow-xl shadow-black/10 overflow-hidden"
        >
          {/* Progress Header */}
          <div className="px-5 sm:px-8 pt-6 pb-5 border-b border-[var(--line)] bg-[#EDE6D1]/65 space-y-4">
            <div className="flex items-center justify-between gap-4 text-xs sm:text-sm">
              <span className="font-semibold text-[var(--g)]">
                Etapa {currentStep} de 5 · {stepTitles[currentStep - 1]}
              </span>
              <span className="text-[#B74C1E] font-semibold tabular-nums">
                {progressPercent}% concluído
              </span>
            </div>

            {/* Smooth Progress Bar */}
            <div
              className="w-full h-2 bg-[var(--line)] rounded-full overflow-hidden"
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progresso do questionário"
            >
              <div
                className="h-full bg-gradient-to-r from-[#DE952F] to-[#44757A] rounded-full transition-all duration-300 ease-out"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {/* Step Breadcrumbs */}
            <div className="grid grid-cols-5 gap-1.5 sm:gap-2 pt-1">
              {stepTitles.map((label, idx) => {
                const stepNum = idx + 1;
                const isActive = stepNum === currentStep;
                const isCompleted = stepNum < currentStep;
                const isReachable = stepNum <= maxReachedStep;

                return (
                  <button
                    key={label}
                    type="button"
                    disabled={!isReachable}
                    onClick={() => jumpToStep(stepNum)}
                    className={`py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-medium transition-all flex items-center justify-center gap-1.5 whitespace-nowrap truncate ${
                      isActive
                        ? 'bg-[#44757A] text-[#F6F2E4] shadow-xs'
                        : isCompleted
                        ? 'bg-[#EDE6D1] text-[#44757A] hover:bg-[#DE952F]/25 cursor-pointer'
                        : 'text-[var(--ink)]/50 cursor-default'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-full text-[10px] font-bold inline-flex items-center justify-center shrink-0 tabular-nums ${
                        isActive
                          ? 'bg-[#DE952F] text-[#172B2D]'
                          : isCompleted
                          ? 'bg-[#44757A] text-[#F6F2E4]'
                          : 'bg-[var(--line)] text-[var(--ink)]/65'
                      }`}
                    >
                      {isCompleted ? <Check size={10} /> : stepNum}
                    </span>
                    <span className="hidden sm:inline truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step Content Area */}
          <div className="p-5 sm:p-8 md:p-10">
            {/* Step Validation Error */}
            {stepError && (
              <div
                role="alert"
                className="mb-6 px-4 py-3 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm font-medium flex items-center gap-2.5 animate-fadeIn"
              >
                <AlertCircle size={18} className="shrink-0 text-red-600" />
                <span>{stepError}</span>
              </div>
            )}

            {/* ETAPA 1: O que gostaria de aproveitar na Raposa */}
            {currentStep === 1 && (
              <div className="space-y-6 animate-fadeIn">
                <div className="space-y-2">
                  <h3 className="font-serif text-2xl sm:text-3xl text-[var(--g)] font-semibold">
                    {settings.qStep1Title || 'O que você gostaria de aproveitar na Raposa?'}
                  </h3>
                  <p className="text-sm text-[var(--ink)]/75">
                    {settings.qStep1Sub ||
                      'Você pode escolher um serviço específico ou combinar vários. Ao clicar em “Quero aproveitar tudo”, os três são marcados automaticamente e você continua livre para ajustar como preferir.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                  {serviceCards.map((card) => {
                    const isSelected =
                      card.id === 'tudo'
                        ? allSelected
                        : formData.services.includes(card.id);
                    const imgFailed = failedImages[card.id] || !card.imageUrl;

                    return (
                      <div key={card.id} className="relative flex flex-col">
                        {editMode && (
                          <button
                            type="button"
                            onClick={() => openAdminTo('questionnaire')}
                            className="absolute top-3 left-3 z-20 inline-flex items-center gap-1 bg-[#F6F2E4]/95 hover:bg-white text-[#1D373A] text-[11px] font-bold px-2.5 py-1 rounded-full shadow border border-[#1D373A]/20 cursor-pointer"
                          >
                            <Edit2 size={11} />
                            <span>Editar foto/texto</span>
                          </button>
                        )}
                        <button
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => handleToggleCard(card.id)}
                          data-testid={`qcard-${card.id}`}
                          className={`group flex-1 text-left rounded-2xl overflow-hidden border transition-all duration-200 flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#eb9d1f] cursor-pointer ${
                            isSelected
                              ? 'border-2 border-[var(--g)] ring-2 ring-[#eb9d1f]/45 bg-[var(--off)] shadow-md -translate-y-0.5'
                              : 'border-[var(--line)] bg-[var(--card)] hover:border-[var(--gm)] hover:shadow-md'
                          }`}
                        >
                          {/* Visual Card Header Photo */}
                          <div className="relative h-36 sm:h-40 w-full overflow-hidden bg-gradient-to-br from-[#31575B] to-[#1D373A]">
                            {!imgFailed && card.imageUrl ? (
                              <img
                                src={card.imageUrl}
                                alt={card.title}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedImages((prev) => ({
                                    ...prev,
                                    [card.id]: true,
                                  }))
                                }
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[#f4efe3]/60">
                                {card.icon}
                              </div>
                            )}

                            {/* Measured Contrast Scrim */}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

                            {/* Selection Check Circle */}
                            <div
                              className={`absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center transition-all shadow ${
                                isSelected
                                  ? 'bg-[#eb9d1f] text-[#172B2D] scale-105'
                                  : 'bg-black/45 text-white/85 border border-white/40'
                              }`}
                            >
                              {isSelected ? <Check size={15} strokeWidth={3} /> : card.icon}
                            </div>

                            <div className="absolute bottom-3 left-4 right-4 flex items-center gap-2 text-[#f4efe3]">
                              <span className="text-[#eb9d1f]">{card.icon}</span>
                              <span className="font-serif text-xl sm:text-2xl font-semibold leading-tight">
                                {card.title}
                              </span>
                            </div>
                          </div>

                          {/* Card Copy */}
                          <div className="p-4 flex-1 flex items-center justify-between gap-3">
                            <div className="space-y-1">
                              <p className="text-xs sm:text-sm text-[var(--ink)]/80 leading-relaxed">
                                {card.description}
                              </p>
                              <p className="text-[11px] font-bold text-[#44757A]">
                                {cardPriceHints[card.id]}
                              </p>
                            </div>
                            <span
                              className={`text-xs font-semibold shrink-0 px-2.5 py-1 rounded-md ${
                                isSelected
                                  ? 'bg-[var(--g)] text-white'
                                  : 'text-[var(--gm)]'
                              }`}
                            >
                              {isSelected
                                ? settings.qCardSelectedText || 'Selecionado'
                                : settings.qCardChooseText || 'Escolher'}
                            </span>
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Controles rápidos em tempo real ao selecionar os serviços */}
                {formData.services.length > 0 && (
                  <div className="space-y-4 pt-2 border-t border-[var(--line)]">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#B74C1E]">
                        Ajuste quantidades e confira as opções em tempo real
                      </p>
                    </div>
                    {formData.services.includes('passeio') && renderTourPeopleControl()}
                    {formData.services.includes('hospedagem') && renderStayGuestsControl()}
                    {formData.services.includes('restaurante') && renderRestaurantMenuControl()}
                  </div>
                )}

                {/* Selected Summary Strip */}
                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink)]/75">
                  <span>
                    {formData.services.length === 0
                      ? settings.qEmptySelectionText || 'Nenhuma experiência selecionada ainda.'
                      : `Selecionado: ${formData.services
                          .map((id) => serviceLabels[id])
                          .join(' · ')}`}
                  </span>
                </div>
              </div>
            )}

            {/* ETAPA 2: Quantas pessoas participarão */}
            {currentStep === 2 && (
              <div className="space-y-6 animate-fadeIn">
                <div className="space-y-2">
                  <h3 className="font-serif text-2xl sm:text-3xl text-[var(--g)] font-semibold">
                    {settings.qStep2Title || 'Quantas pessoas participarão dessa experiência?'}
                  </h3>
                  <p className="text-sm text-[var(--ink)]/75">
                    {settings.qStep2Sub ||
                      'Separe entre adultos e crianças (se houver) para que nossa equipe prepare a melhor opção para o seu grupo.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Adultos */}
                  <div className="p-5 rounded-2xl bg-[var(--off)] border border-[var(--line)] flex items-center justify-between gap-4">
                    <div>
                      <p className="font-serif text-xl font-semibold text-[var(--g)]">
                        {settings.qAdultsLabel || 'Adultos'}
                      </p>
                      <p className="text-xs text-[var(--ink)]/65">
                        {settings.qAdultsHint || 'A partir de 12 anos · Mínimo 1'}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        aria-label="Diminuir adultos"
                        disabled={formData.adults <= 1}
                        onClick={() => handleAdultsChange(-1)}
                        className="w-11 h-11 rounded-full border border-[var(--line)] bg-[var(--card)] hover:bg-[var(--sand)] disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Minus size={18} />
                      </button>
                      <span
                        data-testid="adults-count"
                        className="w-8 text-center font-semibold text-lg tabular-nums"
                      >
                        {formData.adults}
                      </span>
                      <button
                        type="button"
                        aria-label="Aumentar adultos"
                        onClick={() => handleAdultsChange(1)}
                        className="w-11 h-11 rounded-full border border-[var(--line)] bg-[var(--g)] text-white hover:bg-[var(--gd)] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Plus size={18} />
                      </button>
                    </div>
                  </div>

                  {/* Crianças */}
                  <div className="p-5 rounded-2xl bg-[var(--off)] border border-[var(--line)] flex items-center justify-between gap-4">
                    <div>
                      <p className="font-serif text-xl font-semibold text-[var(--g)]">
                        {settings.qChildrenLabel || 'Crianças'}
                      </p>
                      <p className="text-xs text-[var(--ink)]/65">
                        {settings.qChildrenHint || 'Opcional · Menores de 12 anos'}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        aria-label="Diminuir crianças"
                        disabled={formData.children <= 0}
                        onClick={() => handleChildrenChange(-1)}
                        className="w-11 h-11 rounded-full border border-[var(--line)] bg-[var(--card)] hover:bg-[var(--sand)] disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Minus size={18} />
                      </button>
                      <span
                        data-testid="children-count"
                        className="w-8 text-center font-semibold text-lg tabular-nums"
                      >
                        {formData.children}
                      </span>
                      <button
                        type="button"
                        aria-label="Aumentar crianças"
                        onClick={() => handleChildrenChange(1)}
                        className="w-11 h-11 rounded-full border border-[var(--line)] bg-[var(--g)] text-white hover:bg-[var(--gd)] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Plus size={18} />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[var(--sand)]/70 border border-[var(--line)] flex items-center gap-3 text-sm text-[var(--ink)]">
                  <Users size={18} className="text-[var(--g)] shrink-0" />
                  <span>
                    {settings.qGroupSummaryLabel || 'Resumo do grupo:'}{' '}
                    <strong className="text-[var(--g)] tabular-nums">
                      {formatPeopleSummary(formData.adults, formData.children)}
                    </strong>{' '}
                    ({totalPeople} {totalPeople === 1 ? 'pessoa' : 'pessoas'} no total).
                  </span>
                </div>
              </div>
            )}

            {/* ETAPA 3: Informações específicas sobre os serviços selecionados */}
            {currentStep === 3 && (
              <div className="space-y-6 animate-fadeIn">
                <div className="space-y-2">
                  <h3 className="font-serif text-2xl sm:text-3xl text-[var(--g)] font-semibold">
                    {settings.qStep3Title || 'Detalhes dos serviços selecionados'}
                  </h3>
                  <p className="text-sm text-[var(--ink)]/75">
                    {settings.qStep3Sub ||
                      'As datas e o tempo de hospedagem são opcionais — se você ainda estiver planejando a viagem, pode deixar em branco e avançar normalmente.'}
                  </p>
                </div>

                <div className="space-y-6">
                  {/* Passeio de barco */}
                  {formData.services.includes('passeio') && (
                    <div
                      data-testid="details-passeio"
                      className="p-5 sm:p-6 rounded-2xl bg-[var(--off)] border border-[var(--line)] space-y-4"
                    >
                      <div className="flex items-center gap-2.5 text-[var(--g)]">
                        <Anchor size={20} className="text-[var(--gm)]" />
                        <h4 className="font-serif text-xl sm:text-2xl font-semibold">
                          {serviceLabels.passeio}
                        </h4>
                      </div>

                      {renderTourPeopleControl()}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="tour-date"
                            className="block text-xs font-semibold uppercase tracking-wide text-[var(--gm)]"
                          >
                            {settings.qTourDateLabel ||
                              'Qual data pretende realizar o passeio? (opcional)'}
                          </label>
                          <input
                            id="tour-date"
                            type="date"
                            value={formData.tour.date}
                            onChange={(e) =>
                              setFormData((prev) => ({
                                ...prev,
                                tour: { ...prev.tour, date: e.target.value },
                              }))
                            }
                            className="w-full bg-[var(--card)] border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g)]"
                          />
                        </div>

                        <div className="space-y-1.5 md:col-span-2">
                          <label
                            htmlFor="tour-notes"
                            className="block text-xs font-semibold uppercase tracking-wide text-[var(--gm)]"
                          >
                            {settings.qTourNotesLabel ||
                              'Existe alguma preferência ou observação sobre o passeio?'}
                          </label>
                          <textarea
                            id="tour-notes"
                            rows={2}
                            placeholder={
                              settings.qTourNotesPlaceholder ||
                              'Ex.: preferência de turno, passeio mais tranquilo, interesse em fotografia...'
                            }
                            value={formData.tour.notes}
                            onChange={(e) =>
                              setFormData((prev) => ({
                                ...prev,
                                tour: { ...prev.tour, notes: e.target.value },
                              }))
                            }
                            className="w-full bg-[var(--card)] border border-[var(--line)] rounded-xl p-3 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g)]"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Hospedagem */}
                  {formData.services.includes('hospedagem') && (
                    <div
                      data-testid="details-hospedagem"
                      className="p-5 sm:p-6 rounded-2xl bg-[var(--off)] border border-[var(--line)] space-y-5"
                    >
                      <div className="flex items-center gap-2.5 text-[var(--g)]">
                        <Home size={20} className="text-[var(--gm)]" />
                        <h4 className="font-serif text-xl sm:text-2xl font-semibold">
                          {serviceLabels.hospedagem}
                        </h4>
                      </div>

                      <div className="space-y-4">
                        {renderStayGuestsControl()}

                        <div className="space-y-1.5">
                          <label
                            htmlFor="stay-duration"
                            className="block text-xs font-semibold uppercase tracking-wide text-[var(--gm)]"
                          >
                            {settings.qStayDurationLabel ||
                              'Quantos dias ou horas pretende se hospedar? (opcional)'}
                          </label>
                          <input
                            id="stay-duration"
                            type="text"
                            placeholder={
                              settings.qStayDurationPlaceholder ||
                              'Ex.: 2 dias, 1 fim de semana, 6 horas...'
                            }
                            value={formData.stay.duration}
                            onChange={(e) => {
                              setStepError(null);
                              setFormData((prev) => ({
                                ...prev,
                                stay: { ...prev.stay, duration: e.target.value },
                              }));
                            }}
                            className="w-full bg-[var(--card)] border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g)]"
                          />
                          <p className="text-xs text-[var(--ink)]/75">
                            {settings.qStayDurationHelp ||
                              'Os valores da hospedagem são calculados automaticamente por faixa de pessoas. Confirme disponibilidade de datas pelo WhatsApp.'}
                          </p>
                        </div>

                        {/* Agendamento da Chegada na Hospedagem */}
                        <div
                          data-testid="stay-arrival-card"
                          className="rounded-2xl bg-[var(--card)] border border-[var(--line)] p-4 sm:p-5 space-y-4"
                        >
                          <div className="space-y-1">
                            <p className="text-sm font-bold text-[#1D373A] flex items-center gap-2">
                              <Calendar size={16} className="text-[#44757A]" />
                              <span>Agendamento da Chegada na Hospedagem</span>
                            </p>
                            <p className="text-xs text-[#1C3437]/80 leading-relaxed">
                              {STAY_ARRIVAL_EXPLANATORY_TEXT}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <label
                                htmlFor="stay-arrival-date"
                                className="block text-xs font-semibold uppercase tracking-wide text-[var(--gm)]"
                              >
                                Dia previsto de chegada
                              </label>
                              <input
                                id="stay-arrival-date"
                                data-testid="stay-arrival-date"
                                type="date"
                                value={formData.stay.arrivalDate}
                                onChange={(e) => {
                                  setArrivalError(null);
                                  setArrivalSubmission(null);
                                  setFormData((prev) => ({
                                    ...prev,
                                    stay: { ...prev.stay, arrivalDate: e.target.value },
                                  }));
                                }}
                                className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[#44757A]"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label
                                htmlFor="stay-arrival-time"
                                className="block text-xs font-semibold uppercase tracking-wide text-[var(--gm)]"
                              >
                                Horário previsto de chegada
                              </label>
                              <input
                                id="stay-arrival-time"
                                data-testid="stay-arrival-time"
                                type="time"
                                value={formData.stay.arrivalTime}
                                onChange={(e) => {
                                  setArrivalError(null);
                                  setArrivalSubmission(null);
                                  setFormData((prev) => ({
                                    ...prev,
                                    stay: { ...prev.stay, arrivalTime: e.target.value },
                                  }));
                                }}
                                className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[#44757A]"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-semibold text-[#1C3437]/70 mr-1">
                              Horários comuns:
                            </span>
                            {STAY_ARRIVAL_QUICK_TIMES.map((timeOpt) => {
                              const activeTime = formData.stay.arrivalTime === timeOpt;
                              return (
                                <button
                                  key={timeOpt}
                                  type="button"
                                  data-testid={`arrival-quick-time-${timeOpt}`}
                                  onClick={() => {
                                    setArrivalError(null);
                                    setArrivalSubmission(null);
                                    setFormData((prev) => ({
                                      ...prev,
                                      stay: { ...prev.stay, arrivalTime: timeOpt },
                                    }));
                                  }}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer tabular-nums ${
                                    activeTime
                                      ? 'bg-[#44757A] text-white border-[#44757A]'
                                      : 'bg-[var(--off)] text-[#1D373A] border-[var(--line)] hover:bg-[var(--sand)]'
                                  }`}
                                >
                                  {timeOpt}
                                </button>
                              );
                            })}
                          </div>

                          {arrivalError && (
                            <div
                              role="alert"
                              className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800 font-medium flex items-center gap-2"
                            >
                              <AlertCircle size={15} className="shrink-0 text-red-600" />
                              <span>{arrivalError}</span>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <button
                              type="button"
                              disabled={arrivalSubmitting}
                              onClick={() => void handleSubmitStayArrival()}
                              data-testid="stay-arrival-submit-btn"
                              className="inline-flex items-center justify-center gap-2 bg-[#25d366] hover:bg-[#20ba5a] text-white font-bold text-xs uppercase tracking-wider px-5 py-3 rounded-full shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                            >
                              {arrivalSubmitting ? (
                                <Loader2 size={15} className="animate-spin" />
                              ) : (
                                <MessageCircle size={15} />
                              )}
                              <span>INFORMAR MINHA CHEGADA PELO WHATSAPP</span>
                            </button>

                            <a
                              ref={arrivalWhatsappLinkRef}
                              href={
                                arrivalSubmission?.whatsappUrl ||
                                buildStayArrivalWhatsAppUrl(
                                  {
                                    arrivalDate: formData.stay.arrivalDate,
                                    arrivalTime: formData.stay.arrivalTime,
                                    guestsCount: formData.stay.guestsCount,
                                  },
                                  settings.whatsapp
                                )
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              tabIndex={-1}
                              aria-hidden="true"
                              className="sr-only"
                            >
                              Abrir WhatsApp chegada
                            </a>
                          </div>

                          {arrivalSubmission && (
                            <div
                              data-testid="stay-arrival-status-box"
                              className="rounded-xl bg-[#44757A]/10 border border-[#44757A]/30 p-3.5 space-y-2.5 text-xs text-[#1D373A]"
                            >
                              <p className="font-semibold">
                                Dados de chegada registrados! O WhatsApp foi preparado para que você envie os dados à nossa equipe.
                              </p>
                              <div className="flex flex-wrap items-center gap-2.5">
                                <a
                                  href={arrivalSubmission.whatsappUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 font-bold text-[#44757A] hover:underline"
                                >
                                  <MessageCircle size={13} />
                                  <span>Abrir conversa no WhatsApp</span>
                                </a>

                                {!arrivalSubmission.confirmedSent ? (
                                  <button
                                    type="button"
                                    data-testid="stay-arrival-confirm-btn"
                                    onClick={() => void handleConfirmArrivalSent()}
                                    className="inline-flex items-center gap-1.5 bg-[#44757A] hover:bg-[#31575B] text-white font-semibold px-3.5 py-1.5 rounded-full cursor-pointer"
                                  >
                                    <Check size={13} />
                                    <span>Já enviei a mensagem no WhatsApp</span>
                                  </button>
                                ) : (
                                  <span
                                    data-testid="stay-arrival-confirmed-badge"
                                    className="inline-flex items-center gap-1.5 bg-emerald-100 text-emerald-900 border border-emerald-200 font-bold px-3 py-1 rounded-full"
                                  >
                                    <CheckCircle2 size={13} />
                                    <span>Envio confirmado para a equipe</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Restaurante */}
                  {formData.services.includes('restaurante') && (
                    <div
                      data-testid="details-restaurante"
                      className="p-5 sm:p-6 rounded-2xl bg-[var(--off)] border border-[var(--line)] space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 text-[var(--g)]">
                          <Utensils size={20} className="text-[#c9a56a]" />
                          <h4 className="font-serif text-xl sm:text-2xl font-semibold">
                            {serviceLabels.restaurante}
                          </h4>
                        </div>
                        <SectionEditBadge
                          tab="digital-menus"
                          label="+ Adicionar / Editar Cardápio"
                        />
                      </div>

                      {renderRestaurantMenuControl()}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="rest-date"
                            className="block text-xs font-semibold uppercase tracking-wide text-[var(--gm)]"
                          >
                            {settings.qRestDateLabel ||
                              'Para qual data deseja o atendimento? (opcional)'}
                          </label>
                          <input
                            id="rest-date"
                            type="date"
                            value={formData.restaurant.date}
                            onChange={(e) =>
                              setFormData((prev) => ({
                                ...prev,
                                restaurant: {
                                  ...prev.restaurant,
                                  date: e.target.value,
                                },
                              }))
                            }
                            className="w-full bg-[var(--card)] border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g)]"
                          />
                        </div>

                        <div className="space-y-1.5 md:col-span-2">
                          <label
                            htmlFor="rest-notes"
                            className="block text-xs font-semibold uppercase tracking-wide text-[var(--gm)]"
                          >
                            {settings.qRestNotesLabel ||
                              'Existe alguma observação ou preferência?'}
                          </label>
                          <textarea
                            id="rest-notes"
                            rows={2}
                            placeholder={
                              settings.qRestNotesPlaceholder ||
                              'Ex.: almoço ou jantar, restrições alimentares, ocasião especial...'
                            }
                            value={formData.restaurant.notes}
                            onChange={(e) =>
                              setFormData((prev) => ({
                                ...prev,
                                restaurant: {
                                  ...prev.restaurant,
                                  notes: e.target.value,
                                },
                              }))
                            }
                            className="w-full bg-[var(--card)] border border-[var(--line)] rounded-xl p-3 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g)]"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Observações adicionais */}
                  <div className="space-y-1.5 pt-2">
                    <label
                      htmlFor="additional-notes"
                      className="block text-xs font-semibold uppercase tracking-wide text-[var(--gm)]"
                    >
                      {settings.qAdditionalNotesLabel || 'Observações adicionais (opcional)'}
                    </label>
                    <textarea
                      id="additional-notes"
                      rows={2}
                      placeholder={
                        settings.qAdditionalNotesPlaceholder ||
                        'Deseja informar horário previsto de chegada na Raposa ou algum detalhe extra?'
                      }
                      value={formData.additionalNotes}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          additionalNotes: e.target.value,
                        }))
                      }
                      className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl p-3 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g)]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ETAPA 4: Informações de contato */}
            {currentStep === 4 && (
              <div className="space-y-6 animate-fadeIn">
                <div className="space-y-2">
                  <h3 className="font-serif text-2xl sm:text-3xl text-[var(--g)] font-semibold">
                    {settings.qStep4Title || 'Seus dados de contato'}
                  </h3>
                  <p className="text-sm text-[var(--ink)]/75">
                    {autoRedirectEnabled
                      ? (
                          settings.qStep4SubAuto ||
                          'Ao finalizar esta etapa, você será encaminhado para o WhatsApp {numero} com o resumo completo das suas respostas para receber valores e disponibilidade.'
                        ).replace('{numero}', formattedDestinationNumber)
                      : settings.qStep4SubManual ||
                        'Na próxima tela você verá o resumo completo para encaminhar diretamente ao WhatsApp do Raízes da Ilha. Nossa equipe responderá com valores, disponibilidade e opções personalizadas.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="contact-name"
                      className="block text-xs font-semibold uppercase tracking-wide text-[var(--gm)]"
                    >
                      {settings.qContactNameLabel || 'Seu nome *'}
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      placeholder={settings.qContactNamePlaceholder || 'Ex.: Mariana Silva'}
                      value={formData.contact.name}
                      onChange={(e) => {
                        setStepError(null);
                        setFormData((prev) => ({
                          ...prev,
                          contact: { ...prev.contact, name: e.target.value },
                        }));
                      }}
                      className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl px-4 py-3 text-sm sm:text-base text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g)]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="contact-phone"
                      className="block text-xs font-semibold uppercase tracking-wide text-[var(--gm)]"
                    >
                      {settings.qContactPhoneLabel || 'Telefone ou WhatsApp (opcional)'}
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      placeholder={settings.qContactPhonePlaceholder || 'Ex.: (98) 99999-9999'}
                      value={formData.contact.phone}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          contact: { ...prev.contact, phone: e.target.value },
                        }))
                      }
                      className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl px-4 py-3 text-sm sm:text-base text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g)]"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[var(--sand)]/65 border border-[var(--line)] text-xs sm:text-sm text-[var(--ink)]/85 flex items-start gap-3">
                  <MessageCircle size={18} className="text-[var(--g)] shrink-0 mt-0.5" />
                  <p>
                    {settings.qStep4InfoNote ||
                      'Não exibimos preços fixos aqui porque cada roteiro varia conforme maré, época do ano e composição do grupo. Nossa equipe enviará a proposta detalhada no WhatsApp.'}
                  </p>
                </div>
              </div>
            )}

            {/* ETAPA 5: Resumo da solicitação */}
            {currentStep === 5 && (
              <div className="space-y-6 animate-fadeIn">
                <div className="space-y-2">
                  <h3 className="font-serif text-2xl sm:text-3xl text-[var(--g)] font-semibold">
                    {settings.qStep5Title || 'Resumo da sua solicitação'}
                  </h3>
                  <p className="text-sm text-[var(--ink)]/75">
                    {settings.qStep5Sub ||
                      'Confira as informações abaixo antes de abrir o WhatsApp. Se precisar ajustar qualquer detalhe, basta clicar em editar.'}
                  </p>
                </div>

                <div
                  data-testid="summary-review"
                  className="rounded-2xl border border-[var(--line)] bg-[var(--off)] divide-y divide-[var(--line)]"
                >
                  {/* Cliente */}
                  <div className="p-4 sm:p-5 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--gm)]">
                        Solicitante
                      </p>
                      <p className="text-base font-semibold text-[var(--g)] mt-1">
                        {formData.contact.name.trim()}
                      </p>
                      {formData.contact.phone.trim() && (
                        <p className="text-xs sm:text-sm text-[var(--ink)]/75 mt-0.5">
                          WhatsApp / Telefone: {formData.contact.phone.trim()}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => jumpToStep(4)}
                      className="text-xs font-semibold text-[var(--g)] hover:underline inline-flex items-center gap-1 shrink-0 py-1 px-2 cursor-pointer"
                    >
                      <Edit3 size={13} />
                      Editar
                    </button>
                  </div>

                  {/* Pessoas */}
                  <div className="p-4 sm:p-5 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--gm)]">
                        Quantidade de pessoas
                      </p>
                      <p className="text-sm sm:text-base font-medium text-[var(--ink)] mt-1 tabular-nums">
                        {formatPeopleSummary(formData.adults, formData.children)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => jumpToStep(2)}
                      className="text-xs font-semibold text-[var(--g)] hover:underline inline-flex items-center gap-1 shrink-0 py-1 px-2 cursor-pointer"
                    >
                      <Edit3 size={13} />
                      Editar
                    </button>
                  </div>

                  {/* Serviços selecionados */}
                  <div className="p-4 sm:p-5 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--gm)]">
                        Serviços selecionados
                      </p>
                      <ul className="mt-1.5 space-y-1 text-sm sm:text-base font-medium text-[var(--ink)]">
                        {ALL_SERVICE_IDS.filter((id) =>
                          formData.services.includes(id)
                        ).map((id) => (
                          <li key={id} className="flex items-center gap-2">
                            <Check size={15} className="text-[var(--gm)] shrink-0" />
                            <span>{serviceLabels[id]}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <button
                      type="button"
                      onClick={() => jumpToStep(1)}
                      className="text-xs font-semibold text-[var(--g)] hover:underline inline-flex items-center gap-1 shrink-0 py-1 px-2 cursor-pointer"
                    >
                      <Edit3 size={13} />
                      Editar
                    </button>
                  </div>

                  {/* Datas e Observações por serviço */}
                  <div className="p-4 sm:p-5 flex items-start justify-between gap-4">
                    <div className="space-y-3 flex-1">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--gm)] flex items-center gap-1.5">
                        <Calendar size={14} />
                        Datas e observações
                      </p>

                      {formData.services.includes('passeio') && (
                        <div className="text-sm space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-[var(--g)]">
                              {serviceLabels.passeio} ({pricing.tour.modalityLabel})
                            </p>
                            <span className="font-bold text-[#1D373A] tabular-nums">
                              {formatBrl(pricing.tour.subtotal)}
                            </span>
                          </div>
                          <p className="text-[var(--ink)]/80 tabular-nums">
                            Pessoas: {pricing.tour.peopleCount} ({formatBrl(pricing.tour.unitPrice)} por pessoa)
                          </p>
                          <p className="text-[var(--ink)]/80">
                            Data pretendida: {formatIsoDateBr(formData.tour.date)}
                          </p>
                          {formData.tour.notes.trim() && (
                            <p className="text-[var(--ink)]/80">
                              Observações: {formData.tour.notes.trim()}
                            </p>
                          )}
                        </div>
                      )}

                      {formData.services.includes('hospedagem') && (
                        <div className="text-sm space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-[var(--g)]">{serviceLabels.hospedagem}</p>
                            <span className="font-bold text-[#1D373A] tabular-nums">
                              {pricing.stay.requiresCustomQuote
                                ? 'Sob consulta no WhatsApp'
                                : formatBrl(pricing.stay.subtotal ?? 0)}
                            </span>
                          </div>
                          <p className="text-[var(--ink)]/80">
                            Período base: 22 horas de permanência · Tempo pretendido:{' '}
                            {formData.stay.duration.trim() || 'Ainda não definido'}
                          </p>
                          <p className="text-[var(--ink)]/80 tabular-nums">
                            Hóspedes: {pricing.stay.guestsCount} ({pricing.stay.tierLabel})
                          </p>
                          {(formData.stay.arrivalDate || formData.stay.arrivalTime) && (
                            <p className="text-[var(--ink)]/80">
                              Chegada prevista: {formatIsoDateBr(formData.stay.arrivalDate)} às{' '}
                              {formData.stay.arrivalTime || 'horário a confirmar'}
                            </p>
                          )}
                          {pricing.stay.showBedsExhaustedNotice && (
                            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                              {STAY_BEDS_EXHAUSTED_MESSAGE}
                            </p>
                          )}
                          {pricing.stay.requiresCustomQuote && (
                            <p className="text-xs text-[#B74C1E] font-semibold">
                              {STAY_OVER_LIMIT_MESSAGE}
                            </p>
                          )}
                        </div>
                      )}

                      {formData.services.includes('restaurante') && (
                        <div className="text-sm space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-[var(--g)]">{serviceLabels.restaurante}</p>
                            <span className="font-bold text-[#1D373A] tabular-nums">
                              {pricing.restaurant.totalItems > 0
                                ? formatBrl(pricing.restaurant.subtotal)
                                : 'A definir no cardápio'}
                            </span>
                          </div>
                          {pricing.restaurant.items.length > 0 && (
                            <ul className="text-xs text-[var(--ink)]/80 space-y-0.5 py-0.5">
                              {pricing.restaurant.items.map((item) => (
                                <li key={item.dishId} className="tabular-nums">
                                  • {item.quantity}x {item.nome} — {formatBrl(item.lineTotal)}
                                </li>
                              ))}
                            </ul>
                          )}
                          <p className="text-[var(--ink)]/80">
                            Data desejada: {formatIsoDateBr(formData.restaurant.date)}
                          </p>
                          {formData.restaurant.notes.trim() && (
                            <p className="text-[var(--ink)]/80">
                              Observações: {formData.restaurant.notes.trim()}
                            </p>
                          )}
                        </div>
                      )}

                      {formData.additionalNotes.trim() && (
                        <div className="text-sm space-y-0.5 pt-1 border-t border-[var(--line)]">
                          <p className="font-semibold text-[var(--g)]">
                            Observações adicionais
                          </p>
                          <p className="text-[var(--ink)]/80">
                            {formData.additionalNotes.trim()}
                          </p>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => jumpToStep(3)}
                      className="text-xs font-semibold text-[var(--g)] hover:underline inline-flex items-center gap-1 shrink-0 py-1 px-2 cursor-pointer"
                    >
                      <Edit3 size={13} />
                      Editar
                    </button>
                  </div>

                  {/* Resumo financeiro final */}
                  <div className="p-4 sm:p-5 bg-[#EDE6D1]/65 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--gm)]">
                        Valor total estimado da reserva
                      </p>
                      {pricing.hasPendingRestaurantNote && !pricing.hasCustomStayQuote && (
                        <p className="text-xs text-[var(--ink)]/70">
                          + itens do restaurante conforme consumo no cardápio
                        </p>
                      )}
                    </div>
                    <p
                      data-testid="summary-total-value"
                      className="font-serif text-2xl font-bold text-[#44757A] tabular-nums"
                    >
                      {pricing.formattedTotal}
                    </p>
                  </div>
                </div>

                {/* Aviso de encaminhamento automático e botão de acesso direto */}
                <div className="pt-2 space-y-3 text-center">
                  {autoForwardedNotice && (
                    <div
                      data-testid="whatsapp-autoforward-banner"
                      className="rounded-2xl bg-[#44757A]/10 border border-[#44757A]/25 px-4 py-3 text-xs sm:text-sm text-[#1D373A] flex items-center justify-center gap-2 text-left sm:text-center"
                    >
                      <Check size={16} className="text-[#44757A] shrink-0" />
                      <span>
                        Encaminhando seu atendimento para o WhatsApp{' '}
                        <strong className="font-semibold">{formattedDestinationNumber}</strong>.
                        Caso a conversa não tenha aberto automaticamente, toque no botão abaixo.
                      </span>
                    </div>
                  )}
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="whatsapp-submit-link"
                    className="btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-full font-bold text-sm sm:text-base uppercase tracking-wider shadow-lg"
                  >
                    <MessageCircle size={20} />
                    {settings.qStep5CtaText || 'Solicitar orçamento pelo WhatsApp'}
                  </a>
                  <p className="text-xs text-[var(--ink)]/65">
                    {(
                      settings.qStep5Hint ||
                      'O WhatsApp ({numero}) abrirá com a mensagem preenchida para você revisar e enviar.'
                    ).replace('{numero}', formattedDestinationNumber)}
                  </p>
                </div>
              </div>
            )}

            {/* Link oculto usado para encaminhamento síncrono via gesto do clique sem usar window.open */}
            <a
              ref={autoForwardLinkRef}
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              tabIndex={-1}
              aria-hidden="true"
              data-testid="whatsapp-autoforward-anchor"
              className="sr-only"
            >
              Encaminhar para WhatsApp
            </a>

            {/* Step Footer Controls */}
            <div className="mt-8 pt-6 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
              {currentStep > 1 ? (
                <button
                  type="button"
                  onClick={goToPrevStep}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-[var(--line)] text-xs sm:text-sm font-semibold text-[var(--ink)] hover:bg-[var(--sand)] transition-colors cursor-pointer"
                >
                  <ChevronLeft size={16} />
                  {settings.qBtnBackText || 'Voltar'}
                </button>
              ) : (
                <div />
              )}

              {currentStep < 5 ? (
                <button
                  type="button"
                  onClick={goToNextStep}
                  className="btn-green inline-flex items-center gap-2 px-7 py-3 rounded-full text-xs sm:text-sm font-semibold uppercase tracking-wider shadow-md"
                >
                  <span>
                    {currentStep === 4 && autoRedirectEnabled
                      ? settings.qBtnFinishWhatsappText || 'Finalizar e ir para o WhatsApp'
                      : settings.qBtnNextText || 'Avançar'}
                  </span>
                  <ChevronRight size={16} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink)]/65 hover:text-[var(--g)] py-2 px-3 cursor-pointer"
                >
                  <RotateCcw size={14} />
                  {settings.qBtnResetText || 'Nova simulação'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Desktop Delivery Cart Sidebar */}
        <ReservationCartSidebar
          pricing={pricing}
          serviceLabels={serviceLabels}
          whatsappUrl={whatsappUrl}
        />
        </div>
      </div>

      {/* Fixed Mobile Bottom Delivery Cart Bar & Expandable Sheet */}
      <MobileReservationCartBar
        pricing={pricing}
        serviceLabels={serviceLabels}
        whatsappUrl={whatsappUrl}
        isOpen={isMobileCartOpen}
        onOpen={() => setIsMobileCartOpen(true)}
        onClose={() => setIsMobileCartOpen(false)}
      />
    </section>
  );
};
