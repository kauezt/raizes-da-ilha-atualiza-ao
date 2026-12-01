import React from 'react';
import {
  Anchor,
  ChevronUp,
  Home,
  MessageCircle,
  ShoppingCart,
  Utensils,
  X,
} from 'lucide-react';
import {
  ReservationPricingSummary,
  ServiceOptionId,
  formatBrl,
} from '../utils/questionnaire';

interface CartSummaryProps {
  pricing: ReservationPricingSummary;
  serviceLabels: Record<ServiceOptionId, string>;
  whatsappUrl: string;
}

const CartDetailsBody: React.FC<CartSummaryProps> = ({
  pricing,
  serviceLabels,
  whatsappUrl,
}) => {
  if (pricing.selectedServicesCount === 0) {
    return (
      <div className="py-5 text-center space-y-2">
        <div className="w-11 h-11 rounded-full bg-[#EDE6D1] text-[#44757A] flex items-center justify-center mx-auto">
          <ShoppingCart size={20} />
        </div>
        <p className="text-sm font-medium text-[#1D373A]">
          Seu resumo está vazio
        </p>
        <p className="text-xs text-[#1C3437]/70 leading-relaxed">
          Selecione passeio, hospedagem ou restaurante para acompanhar os valores em tempo real.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="divide-y divide-[var(--line)]">
        {/* Passeio de barco */}
        {pricing.tour.selected && (
          <div className="py-3 first:pt-0 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1D373A]">
                <Anchor size={15} className="text-[#44757A] shrink-0" />
                <span>{serviceLabels.passeio}</span>
              </div>
              <span
                data-testid="cart-tour-subtotal"
                className="text-sm font-bold text-[#1D373A] tabular-nums shrink-0"
              >
                {formatBrl(pricing.tour.subtotal)}
              </span>
            </div>
            <p className="text-xs text-[#1C3437]/75 pl-6 tabular-nums">
              {pricing.tour.modalityLabel} · {pricing.tour.peopleCount}{' '}
              {pricing.tour.peopleCount === 1 ? 'pessoa' : 'pessoas'} ×{' '}
              {formatBrl(pricing.tour.unitPrice)}
            </p>
            {pricing.tour.peopleCount === 0 && (
              <p className="text-[11px] text-[#B74C1E] font-medium pl-6">
                Defina a quantidade de pessoas para calcular o passeio.
              </p>
            )}
          </div>
        )}

        {/* Hospedagem */}
        {pricing.stay.selected && (
          <div className="py-3 first:pt-0 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1D373A]">
                <Home size={15} className="text-[#44757A] shrink-0" />
                <span>{serviceLabels.hospedagem}</span>
              </div>
              <span
                data-testid="cart-stay-subtotal"
                className={`text-sm font-bold tabular-nums shrink-0 ${
                  pricing.stay.requiresCustomQuote
                    ? 'text-[#B74C1E]'
                    : 'text-[#1D373A]'
                }`}
              >
                {pricing.stay.requiresCustomQuote
                  ? 'Sob consulta'
                  : formatBrl(pricing.stay.subtotal ?? 0)}
              </span>
            </div>
            <p className="text-xs text-[#1C3437]/75 pl-6 tabular-nums">
              {pricing.stay.guestsCount}{' '}
              {pricing.stay.guestsCount === 1 ? 'hóspede' : 'hóspedes'} ·{' '}
              {pricing.stay.tierLabel}
            </p>
            <p className="text-[11px] text-[#1C3437]/65 pl-6">
              Período de 22 horas de permanência
            </p>
            {pricing.stay.showBedsExhaustedNotice && !pricing.stay.requiresCustomQuote && (
              <p className="text-[11px] text-[#9A5B13] font-medium pl-6">
                Grupo a partir de 9 pessoas (redes e colchões disponíveis).
              </p>
            )}
            {pricing.stay.requiresCustomQuote && (
              <div className="pl-6 pt-1">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#B74C1E] hover:underline"
                >
                  <MessageCircle size={12} />
                  <span>Consultar condições no WhatsApp</span>
                </a>
              </div>
            )}
          </div>
        )}

        {/* Restaurante */}
        {pricing.restaurant.selected && (
          <div className="py-3 first:pt-0 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1D373A]">
                <Utensils size={15} className="text-[#DE952F] shrink-0" />
                <span>{serviceLabels.restaurante}</span>
              </div>
              <span
                data-testid="cart-restaurant-subtotal"
                className="text-sm font-bold text-[#1D373A] tabular-nums shrink-0"
              >
                {pricing.restaurant.totalItems > 0
                  ? formatBrl(pricing.restaurant.subtotal)
                  : 'A definir'}
              </span>
            </div>

            {pricing.restaurant.items.length > 0 ? (
              <ul className="pl-6 space-y-1">
                {pricing.restaurant.items.map((item) => (
                  <li
                    key={item.dishId}
                    className="flex items-center justify-between gap-2 text-xs text-[#1C3437]/80"
                  >
                    <span className="truncate">
                      {item.quantity}x {item.nome}
                    </span>
                    <span className="tabular-nums shrink-0 font-medium">
                      {formatBrl(item.lineTotal)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[#1C3437]/65 pl-6">
                Consulte o cardápio do restaurante e combine detalhes no WhatsApp.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Total acumulado */}
      <div className="pt-3 border-t-2 border-[var(--line)] space-y-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-[#1C3437]/75">
            Total acumulado
          </span>
          <span
            data-testid="cart-total-value"
            className="text-xl sm:text-2xl font-serif font-bold text-[#44757A] tabular-nums transition-all duration-200 text-right"
          >
            {pricing.formattedTotal}
          </span>
        </div>

        {pricing.hasPendingRestaurantNote && !pricing.hasCustomStayQuote && (
          <p className="text-[11px] text-[#1C3437]/65 text-right">
            + consumo do restaurante conforme cardápio
          </p>
        )}
      </div>
    </div>
  );
};

export const ReservationCartSidebar: React.FC<CartSummaryProps> = ({
  pricing,
  serviceLabels,
  whatsappUrl,
}) => {
  return (
    <aside
      data-testid="reservation-cart-sidebar"
      aria-label="Resumo financeiro da reserva"
      className="hidden lg:block lg:col-span-4 lg:sticky lg:top-24"
    >
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl shadow-xl shadow-black/10 overflow-hidden">
        <div className="px-5 py-4 bg-[#1D373A] text-[#F6F2E4] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShoppingCart size={18} className="text-[#DE952F]" />
            <h3 className="font-serif text-lg font-semibold">Resumo do Pedido</h3>
          </div>
          <span
            data-testid="cart-services-badge"
            className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#DE952F] text-[#172B2D] tabular-nums"
          >
            {pricing.selectedServicesCount}{' '}
            {pricing.selectedServicesCount === 1 ? 'serviço' : 'serviços'}
          </span>
        </div>

        <div className="p-5">
          <CartDetailsBody
            pricing={pricing}
            serviceLabels={serviceLabels}
            whatsappUrl={whatsappUrl}
          />
        </div>
      </div>
    </aside>
  );
};

interface MobileCartBarProps extends CartSummaryProps {
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
}

export const MobileReservationCartBar: React.FC<MobileCartBarProps> = ({
  pricing,
  serviceLabels,
  whatsappUrl,
  isOpen,
  onOpen,
  onClose,
}) => {
  if (pricing.selectedServicesCount === 0) {
    return null;
  }

  return (
    <>
      {/* Fixed Bottom Delivery Bar on Mobile */}
      <div
        data-testid="mobile-cart-bar"
        className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-[#1D373A] text-[#F6F2E4] border-t border-[#DE952F]/45 shadow-[0_-8px_28px_rgba(0,0,0,0.22)] px-4 py-3"
      >
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#DE952F] text-[#172B2D] flex items-center justify-center shrink-0 relative">
              <ShoppingCart size={17} />
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#F6F2E4] text-[#1D373A] text-[10px] font-bold flex items-center justify-center tabular-nums">
                {pricing.selectedServicesCount}
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider text-[#F6F2E4]/75 font-semibold">
                {pricing.selectedServicesCount}{' '}
                {pricing.selectedServicesCount === 1 ? 'serviço' : 'serviços'}
              </p>
              <p
                data-testid="mobile-cart-total"
                className="font-serif text-base font-bold text-[#F6F2E4] truncate tabular-nums"
              >
                {pricing.formattedTotal}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpen}
            data-testid="mobile-cart-toggle"
            className="shrink-0 inline-flex items-center gap-1.5 bg-[#DE952F] hover:bg-[#e7a242] text-[#172B2D] font-bold text-xs px-4 py-2.5 rounded-full shadow cursor-pointer"
          >
            <span>Detalhes</span>
            <ChevronUp size={15} />
          </button>
        </div>
      </div>

      {/* Expandable Mobile Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden flex flex-col justify-end">
          <div
            onClick={onClose}
            aria-hidden="true"
            className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Detalhes do pedido"
            data-testid="mobile-cart-drawer"
            className="relative bg-[#FAF7EE] text-[#1C3437] rounded-t-3xl max-h-[82vh] overflow-y-auto shadow-2xl border-t border-[var(--line)] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
              <div className="flex items-center gap-2">
                <ShoppingCart size={18} className="text-[#44757A]" />
                <h3 className="font-serif text-xl font-bold text-[#1D373A]">
                  Resumo do Pedido
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar resumo do pedido"
                className="w-9 h-9 rounded-full bg-[#EDE6D1] hover:bg-[#E2D8BA] text-[#1D373A] flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <CartDetailsBody
              pricing={pricing}
              serviceLabels={serviceLabels}
              whatsappUrl={whatsappUrl}
            />
          </div>
        </div>
      )}
    </>
  );
};
