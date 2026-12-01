import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { GuestArrivalRecord, GuestArrivalStatus } from '../types';
import {
  deleteAdminArrival,
  fetchAdminArrivals,
  updateAdminArrival,
} from '../utils/serverApi';
import { formatIsoDateBr } from '../utils/questionnaire';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';

interface AdminArrivalsTabProps {
  showStatus: (type: 'success' | 'error', text: string) => void;
}

const STATUS_BADGES: Record<
  GuestArrivalStatus,
  { label: string; className: string }
> = {
  whatsapp_opened: {
    label: 'WhatsApp aberto (aguardando envio)',
    className: 'bg-amber-100 text-amber-900 border-amber-200',
  },
  confirmed_sent: {
    label: 'Hóspede confirmou envio',
    className: 'bg-blue-100 text-blue-900 border-blue-200',
  },
  acknowledged: {
    label: 'Confirmado pela equipe',
    className: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  },
};

export const AdminArrivalsTab: React.FC<AdminArrivalsTabProps> = ({ showStatus }) => {
  const { firebaseUser } = useApp();
  const [arrivals, setArrivals] = useState<GuestArrivalRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadArrivals = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAdminArrivals(firebaseUser);
      setArrivals(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao consultar agendamentos de chegada.'
      );
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    void loadArrivals();
  }, [loadArrivals]);

  const handleMarkAcknowledged = async (record: GuestArrivalRecord) => {
    if (!firebaseUser) return;
    try {
      const updated = await updateAdminArrival(firebaseUser, record.id, {
        status: 'acknowledged',
      });
      setArrivals((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      showStatus('success', 'Chegada marcada como recebida pela equipe.');
    } catch (err) {
      showStatus(
        'error',
        err instanceof Error ? err.message : 'Erro ao atualizar registro de chegada.'
      );
    }
  };

  const handleDelete = async (id: string) => {
    if (!firebaseUser) return;
    try {
      await deleteAdminArrival(firebaseUser, id);
      setArrivals((prev) => prev.filter((a) => a.id !== id));
      showStatus('success', 'Registro de chegada removido.');
    } catch (err) {
      showStatus(
        'error',
        err instanceof Error ? err.message : 'Erro ao excluir registro.'
      );
    }
  };

  return (
    <div
      data-testid="admin-arrivals-tab"
      className="bg-[var(--card)] border border-[var(--line)] rounded-3xl p-6 sm:p-8 shadow-xl space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--line)]">
        <div>
          <h2 className="font-serif text-2xl text-[var(--g)] font-bold">
            Agendamentos de Chegada (Hospedagem)
          </h2>
          <p className="text-xs sm:text-sm text-[var(--ink)]/70 mt-1">
            Registros enviados pelos clientes para organização da casa antes da chegada. Visível apenas para administradores autenticados.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadArrivals()}
          disabled={loading}
          className="px-4 py-2 rounded-full border border-[var(--line)] bg-[var(--off)] hover:bg-[var(--sand)] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          <span>Atualizar lista</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-xs sm:text-sm text-red-800 font-medium">
          {error}
        </div>
      )}

      {loading && arrivals.length === 0 ? (
        <div className="py-12 text-center text-xs text-[var(--ink)]/65 flex items-center justify-center gap-2">
          <Loader2 size={18} className="animate-spin" />
          <span>Carregando registros de chegada...</span>
        </div>
      ) : arrivals.length === 0 ? (
        <div className="py-12 text-center space-y-2 rounded-2xl bg-[var(--off)] border border-[var(--line)]">
          <Calendar size={26} className="mx-auto text-[var(--g)]/60" />
          <p className="text-sm font-semibold text-[var(--ink)]">
            Nenhum agendamento de chegada registrado ainda.
          </p>
          <p className="text-xs text-[var(--ink)]/65">
            Quando os hóspedes informarem dia e horário previstos no questionário, os dados aparecerão aqui.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {arrivals.map((record) => {
            const badge = STATUS_BADGES[record.status] || STATUS_BADGES.whatsapp_opened;
            return (
              <div
                key={record.id}
                className="rounded-2xl bg-[var(--off)] border border-[var(--line)] p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-[240px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-serif text-lg font-bold text-[var(--g)]">
                      {record.clientName || 'Visitante'}
                    </h4>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--ink)]/80">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Calendar size={13} className="text-[var(--gm)]" />
                      {formatIsoDateBr(record.arrivalDate)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Clock size={13} className="text-[var(--gm)]" />
                      {record.arrivalTime}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Users size={13} className="text-[var(--gm)]" />
                      {record.guestsCount}{' '}
                      {record.guestsCount === 1 ? 'hóspede' : 'hóspedes'}
                    </span>
                  </div>

                  <p className="text-[11px] text-[var(--ink)]/60">
                    {record.clientPhone ? `WhatsApp: ${record.clientPhone} · ` : ''}
                    Registrado em {new Date(record.createdAt).toLocaleString('pt-BR')}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {record.status !== 'acknowledged' && (
                    <button
                      type="button"
                      onClick={() => void handleMarkAcknowledged(record)}
                      className="px-3.5 py-2 rounded-xl bg-[var(--g)] hover:bg-[var(--gd)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 size={14} />
                      <span>Marcar recebido</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleDelete(record.id)}
                    title="Excluir registro"
                    className="p-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
