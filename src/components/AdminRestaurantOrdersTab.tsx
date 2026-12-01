import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  RestaurantOrder,
  RestaurantOrderStatus,
  RestaurantProfile,
} from '../types';
import { formatMenuPriceBrl } from '../utils/digitalMenu';
import {
  buildRestaurantOrderWhatsAppUrl,
  FULFILLMENT_LABELS,
  PAYMENT_LABELS,
} from '../utils/restaurantCatalog';
import { fetchAdminOrders, updateAdminOrderStatus } from '../utils/serverApi';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  History,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';

interface AdminRestaurantOrdersTabProps {
  restaurantId: string;
  restaurant?: RestaurantProfile;
  showStatus: (type: 'success' | 'error', text: string) => void;
}

const ORDER_STATUS_LABELS: Record<RestaurantOrderStatus, string> = {
  pending: 'Pendente',
  confirmed: 'Confirmado',
  preparing: 'Em preparo',
  ready: 'Pronto / Saiu p/ entrega',
  delivered: 'Finalizado / Entregue',
  cancelled: 'Cancelado',
};

const ORDER_STATUS_COLORS: Record<RestaurantOrderStatus, string> = {
  pending: 'bg-amber-100 text-amber-900 border-amber-200',
  confirmed: 'bg-teal-100 text-teal-900 border-teal-200',
  preparing: 'bg-blue-100 text-blue-900 border-blue-200',
  ready: 'bg-indigo-100 text-indigo-900 border-indigo-200',
  delivered: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  cancelled: 'bg-red-100 text-red-900 border-red-200',
};

export const AdminRestaurantOrdersTab: React.FC<AdminRestaurantOrdersTabProps> = ({
  restaurantId,
  restaurant,
  showStatus,
}) => {
  const { firebaseUser, restaurantPriceHistory, restaurantAuditLogs } = useApp();
  const [orders, setOrders] = useState<RestaurantOrder[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [selectedOrder, setSelectedOrder] = useState<RestaurantOrder | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!firebaseUser) return;
    setIsLoading(true);
    try {
      const list = await fetchAdminOrders(firebaseUser, {
        restaurantId,
        status: statusFilter || undefined,
        date: dateFilter || undefined,
      });
      setOrders(list);
    } catch (err) {
      showStatus(
        'error',
        err instanceof Error ? err.message : 'Erro ao carregar pedidos do restaurante.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [firebaseUser, restaurantId, statusFilter, dateFilter, showStatus]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleStatusChange = async (orderId: string, nextStatus: RestaurantOrderStatus) => {
    if (!firebaseUser) return;
    setUpdatingOrderId(orderId);
    try {
      const updated = await updateAdminOrderStatus(firebaseUser, orderId, nextStatus);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      if (selectedOrder?.id === orderId) {
        setSelectedOrder(updated);
      }
      showStatus(
        'success',
        `Pedido #${updated.orderNumber} atualizado para "${ORDER_STATUS_LABELS[nextStatus]}".`
      );
    } catch (err) {
      showStatus(
        'error',
        err instanceof Error ? err.message : 'Erro ao atualizar status do pedido.'
      );
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const filteredPriceHistory = restaurantPriceHistory.filter(
    (h) => !restaurantId || h.restaurantId === restaurantId
  );
  const filteredAuditLogs = restaurantAuditLogs.filter(
    (log) => !log.restaurantId || log.restaurantId === restaurantId
  );

  return (
    <div className="space-y-8" data-testid="admin-restaurant-orders-panel">
      {/* Orders Section */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl p-5 sm:p-6 shadow-xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ClipboardList size={20} className="text-[var(--g)]" />
            <div>
              <h3 className="font-serif text-xl font-bold text-[var(--g)]">
                Pedidos Recebidos ({orders.length})
              </h3>
              <p className="text-xs text-[var(--ink)]/70">
                Acompanhe pedidos registrados no cardápio digital com valores calculados pelo servidor.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadOrders()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--sand)] hover:bg-[var(--line)] text-xs font-semibold border border-[var(--line)] cursor-pointer disabled:opacity-50"
          >
            {isLoading ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <RefreshCw size={14} />
            )}
            <span>Atualizar Pedidos</span>
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filtrar pedidos por status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-[var(--off)] border border-[var(--line)] rounded-xl px-3 py-2 text-xs font-semibold"
          >
            <option value="">Todos os status</option>
            {(Object.keys(ORDER_STATUS_LABELS) as RestaurantOrderStatus[]).map((st) => (
              <option key={st} value={st}>
                {ORDER_STATUS_LABELS[st]}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="Filtrar pedidos por data"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="bg-[var(--off)] border border-[var(--line)] rounded-xl px-3 py-2 text-xs font-semibold"
          />

          {(statusFilter || dateFilter) && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('');
                setDateFilter('');
              }}
              className="text-xs font-semibold text-red-700 underline cursor-pointer"
            >
              Limpar filtros
            </button>
          )}
        </div>

        {/* Orders List */}
        {isLoading && orders.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--ink)]/65 flex items-center justify-center gap-2">
            <Loader2 size={16} className="animate-spin" />
            <span>Carregando pedidos...</span>
          </div>
        ) : orders.length === 0 ? (
          <div className="py-10 text-center rounded-2xl bg-[var(--off)] border border-[var(--line)] text-xs text-[var(--ink)]/70">
            Nenhum pedido encontrado para os filtros selecionados.
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((order) => (
              <div
                key={order.id}
                data-testid={`admin-order-row-${order.id}`}
                className="rounded-2xl bg-[var(--off)] border border-[var(--line)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-serif font-bold text-base text-[var(--ink)]">
                      #{order.orderNumber}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                        ORDER_STATUS_COLORS[order.status]
                      }`}
                    >
                      {ORDER_STATUS_LABELS[order.status]}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--ink)]/65">
                      {FULFILLMENT_LABELS[order.fulfillmentType]} · {PAYMENT_LABELS[order.paymentMethod]}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[var(--ink)]">
                    {order.customerName} · {order.customerPhone}
                  </p>
                  <p className="text-[11px] text-[var(--ink)]/65 tabular-nums">
                    {order.items.reduce((s, i) => s + i.quantity, 0)} item(ns) ·{' '}
                    <strong className="text-[#B91C1C]">
                      {formatMenuPriceBrl(order.total)}
                    </strong>{' '}
                    · {new Date(order.createdAt).toLocaleString('pt-BR')}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label={`Status do pedido #${order.orderNumber}`}
                    disabled={updatingOrderId === order.id}
                    value={order.status}
                    onChange={(e) =>
                      void handleStatusChange(
                        order.id,
                        e.target.value as RestaurantOrderStatus
                      )
                    }
                    className="bg-white border border-[var(--line)] rounded-xl px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    {(Object.keys(ORDER_STATUS_LABELS) as RestaurantOrderStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {ORDER_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setSelectedOrder(order)}
                    className="px-3 py-1.5 rounded-xl bg-[var(--g)] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eye size={13} />
                    <span>Detalhes</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Price Change History */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex items-center gap-2">
          <History size={18} className="text-[var(--g)]" />
          <h3 className="font-serif text-lg font-bold text-[var(--g)]">
            Histórico de Alterações de Preço ({filteredPriceHistory.length})
          </h3>
        </div>

        {filteredPriceHistory.length === 0 ? (
          <p className="text-xs text-[var(--ink)]/65">
            Nenhuma alteração de preço registrada recentemente.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--gm)] uppercase text-[10px]">
                  <th className="py-2 pr-3">Data</th>
                  <th className="py-2 pr-3">Produto</th>
                  <th className="py-2 pr-3">Anterior</th>
                  <th className="py-2 pr-3">Novo</th>
                  <th className="py-2">Autor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]/60 tabular-nums">
                {filteredPriceHistory.slice(0, 25).map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2 pr-3 whitespace-nowrap text-[var(--ink)]/70">
                      {new Date(entry.changedAt).toLocaleString('pt-BR')}
                    </td>
                    <td className="py-2 pr-3 font-semibold text-[var(--ink)]">
                      {entry.itemName}
                      {entry.fieldChanged ? ` (${entry.fieldChanged})` : ''}
                    </td>
                    <td className="py-2 pr-3 text-gray-500">
                      {formatMenuPriceBrl(entry.previousPrice)}
                    </td>
                    <td className="py-2 pr-3 font-bold text-[#B91C1C]">
                      {formatMenuPriceBrl(entry.newPrice)}
                    </td>
                    <td className="py-2 text-[var(--ink)]/75">{entry.changedByEmail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Admin Audit Log */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck size={18} className="text-[var(--g)]" />
          <h3 className="font-serif text-lg font-bold text-[var(--g)]">
            Registro de Auditoria Administrativa ({filteredAuditLogs.length})
          </h3>
        </div>

        {filteredAuditLogs.length === 0 ? (
          <p className="text-xs text-[var(--ink)]/65">Nenhuma ação registrada ainda.</p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {filteredAuditLogs.slice(0, 30).map((log) => (
              <div
                key={log.id}
                className="rounded-xl bg-[var(--off)] border border-[var(--line)] px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-[var(--ink)]">{log.summary}</span>
                  <span className="text-[11px] text-[var(--ink)]/65 ml-2">
                    ({log.actorEmail})
                  </span>
                </div>
                <span className="text-[11px] text-[var(--ink)]/60 flex items-center gap-1 tabular-nums">
                  <Clock size={11} />
                  {new Date(log.createdAt).toLocaleString('pt-BR')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-[90] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Detalhes do pedido #${selectedOrder.orderNumber}`}
          onClick={() => setSelectedOrder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white text-gray-900 rounded-3xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-gray-200"
          >
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h4 className="font-serif text-xl font-bold">
                  Pedido #{selectedOrder.orderNumber}
                </h4>
                <p className="text-xs text-gray-500">
                  {new Date(selectedOrder.createdAt).toLocaleString('pt-BR')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Fechar detalhes do pedido"
                className="w-8 h-8 rounded-full border border-gray-200 flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-gray-50 border border-gray-200 p-3.5">
                <div>
                  <span className="text-gray-500 block">Cliente</span>
                  <strong className="text-gray-900">{selectedOrder.customerName}</strong>
                </div>
                <div>
                  <span className="text-gray-500 block">Telefone</span>
                  <strong className="text-gray-900">{selectedOrder.customerPhone}</strong>
                </div>
                <div>
                  <span className="text-gray-500 block">Modalidade</span>
                  <strong className="text-gray-900">
                    {FULFILLMENT_LABELS[selectedOrder.fulfillmentType]}
                  </strong>
                </div>
                <div>
                  <span className="text-gray-500 block">Pagamento</span>
                  <strong className="text-gray-900">
                    {PAYMENT_LABELS[selectedOrder.paymentMethod]}
                    {selectedOrder.cashChangeFor
                      ? ` (troco p/ ${formatMenuPriceBrl(selectedOrder.cashChangeFor)})`
                      : ''}
                  </strong>
                </div>
                {selectedOrder.deliveryAddress && (
                  <div className="col-span-2">
                    <span className="text-gray-500 block">Endereço</span>
                    <strong className="text-gray-900">
                      {selectedOrder.deliveryAddress}
                      {selectedOrder.deliveryRegion ? ` · ${selectedOrder.deliveryRegion}` : ''}
                      {selectedOrder.addressReference
                        ? ` (Ref.: ${selectedOrder.addressReference})`
                        : ''}
                    </strong>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <p className="font-bold uppercase tracking-wider text-gray-700 text-[11px]">
                  Itens (Snapshot imutável)
                </p>
                {selectedOrder.items.map((line, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-gray-200 p-3 flex justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <p className="font-semibold text-gray-900">
                        {line.quantity}x {line.itemName}
                        {line.variationLabel ? ` (${line.variationLabel})` : ''}
                      </p>
                      {(line.flavor || line.milkOptionLabel) && (
                        <p className="text-gray-600">
                          {[line.flavor, line.milkOptionLabel].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {line.removedAccompaniments && line.removedAccompaniments.length > 0 && (
                        <p className="text-amber-800">
                          Retirar: {line.removedAccompaniments.join(', ')}
                        </p>
                      )}
                      {line.notes && <p className="italic text-gray-500">Obs.: {line.notes}</p>}
                    </div>
                    <span className="font-bold text-[#B91C1C] tabular-nums shrink-0">
                      {formatMenuPriceBrl(line.lineTotal)}
                    </span>
                  </div>
                ))}
              </div>

              {selectedOrder.ageConfirmed18Plus && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-amber-900 flex items-center gap-2">
                  <CheckCircle2 size={14} className="shrink-0" />
                  <span>
                    Cliente confirmou maioridade (+18)
                    {selectedOrder.ageBirthYear ? ` · Ano: ${selectedOrder.ageBirthYear}` : ''}
                  </span>
                </div>
              )}

              <div className="rounded-2xl bg-gray-50 border border-gray-200 p-3.5 space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatMenuPriceBrl(selectedOrder.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Taxa de entrega</span>
                  <span>{formatMenuPriceBrl(selectedOrder.deliveryFee)}</span>
                </div>
                {selectedOrder.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Desconto</span>
                    <span>-{formatMenuPriceBrl(selectedOrder.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm pt-1 border-t border-gray-200">
                  <span>Total</span>
                  <span className="text-[#B91C1C]">{formatMenuPriceBrl(selectedOrder.total)}</span>
                </div>
              </div>

              <a
                href={buildRestaurantOrderWhatsAppUrl(
                  selectedOrder,
                  restaurant?.whatsapp || restaurant?.phone
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 rounded-xl bg-[#25d366] text-white font-bold flex items-center justify-center gap-2"
              >
                <MessageCircle size={16} />
                <span>Abrir Resumo no WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
