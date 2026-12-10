import { useEffect, useState } from 'react';
import {
  CheckCircle,
  Clock,
  Flame,
  MessageCircle,
  Send,
  Utensils,
  XCircle,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { PageLoader, Spinner } from '../../components/Loader';
import { OrderStatusBadge, PaymentStatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { createStaffSocket } from '../../lib/socket';
import { TableSession } from '../../types';

export function RestroDashboard() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<TableSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busySessionId, setBusySessionId] = useState<string | null>(null);

  const currency = user?.restaurant?.currency || 'INR';

  const loadDashboard = async () => {
    try {
      const data = await apiRequest<{
        sessions: TableSession[];
      }>('/restro/dashboard');
      setSessions(data.sessions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed loading dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  useEffect(() => {
    if (!user?.restaurantId) return;
    const socket = createStaffSocket(user.restaurantId);
    const refresh = () => {
      void loadDashboard();
    };
    socket.on('order:created', refresh);
    socket.on('order:updated', refresh);
    socket.on('session:updated', refresh);
    socket.on('whatsapp:sent', refresh);
    return () => {
      socket.disconnect();
    };
  }, [user?.restaurantId]);

  const sendWhatsAppNow = async (sessionId: string) => {
    setBusySessionId(sessionId);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{
        result: { status: string; recipientPhone: string; errorMessage: string | null };
      }>(`/restro/sessions/${sessionId}/send-whatsapp`, { method: 'POST' });

      if (res.result.status === 'FAILED') {
        setError(`WhatsApp send failed: ${res.result.errorMessage}`);
      } else {
        setNotice(
          `WhatsApp payment QR (${res.result.status}) triggered for +${res.result.recipientPhone}.`
        );
      }
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed sending WhatsApp message');
    } finally {
      setBusySessionId(null);
    }
  };

  const markPaid = async (sessionId: string) => {
    setBusySessionId(sessionId);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/restro/sessions/${sessionId}/mark-paid`, { method: 'POST' });
      setNotice('Table session marked as Paid and closed.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed marking paid');
    } finally {
      setBusySessionId(null);
    }
  };

  const cancelOrder = async (orderId: string) => {
    setError('');
    try {
      await apiRequest(`/restro/orders/${orderId}/cancel`, { method: 'PATCH' });
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed cancelling order');
    }
  };

  const openSessions = sessions.filter((s) => s.status === 'OPEN');
  const closedSessions = sessions.filter((s) => s.status === 'CLOSED');
  const activeOrdersCount = openSessions.reduce(
    (acc, s) =>
      acc +
      s.orders.filter((o) => ['PENDING', 'PROCESSING', 'READY'].includes(o.status)).length,
    0
  );

  return (
    <AppShell
      title="Live Orders & Billing"
      subtitle="Real-time table sessions, kitchen-to-waiter progress, WhatsApp QR bills, and settlement"
    >
      {error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {notice}
        </div>
      )}

      {/* Live Overview Strip */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
            <span>Occupied Tables</span>
            <Utensils className="h-4 w-4 text-orange-500" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900">{openSessions.length}</div>
        </div>
        <div className="rounded-2xl border border-blue-200/80 bg-blue-50/40 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-blue-700">
            <span>In-Progress Orders</span>
            <Flame className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900">{activeOrdersCount}</div>
        </div>
      </div>

      {loading ? (
        <PageLoader label="Loading live dashboard..." />
      ) : (
        <div className="space-y-8">
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-900">
                Active Table Sessions ({openSessions.length})
              </h2>
            </div>

            {openSessions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <Utensils className="mx-auto mb-3 h-10 w-10 text-slate-300" />
                <p className="text-sm font-semibold text-slate-600">No active dining tables right now</p>
                <p className="mt-1 text-xs text-slate-400">
                  As soon as a guest scans a table QR and places an order, it appears here live.
                </p>
              </div>
            ) : (
              <div className="grid gap-5 lg:grid-cols-2">
                {openSessions.map((session) => (
                  <div
                    key={session.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:shadow-md"
                  >
                    <div>
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-xl bg-slate-900 px-3 py-1 text-sm font-extrabold text-white">
                              {session.tableLabel}
                            </span>
                            <PaymentStatusBadge status={session.paymentStatus} />
                            <span
                              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                session.paymentMethod === 'ONLINE'
                                  ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                                  : session.paymentMethod === 'CASH'
                                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                                    : 'bg-slate-100 text-slate-700 ring-1 ring-slate-200'
                              }`}
                            >
                              {session.paymentMethod === 'COUNTER'
                                ? 'Counter Pay'
                                : session.paymentMethod === 'CASH'
                                  ? 'Cash'
                                  : 'Online QR'}
                            </span>
                          </div>
                          <p className="mt-2 text-sm font-semibold text-slate-800">
                            {session.customerName}{' '}
                            <span className="font-normal text-slate-500">
                              • +{session.customerPhone}
                            </span>
                          </p>
                          {session.paymentMethod !== 'ONLINE' ? (
                            <p className="mt-1 flex items-center gap-1 text-xs font-medium text-slate-500">
                              <Clock className="h-3.5 w-3.5" />
                              Customer chose{' '}
                              {session.paymentMethod === 'CASH' ? 'Cash' : 'Pay at Counter'} (auto-QR off)
                            </p>
                          ) : session.whatsappSentAt ? (
                            <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-emerald-700">
                              <MessageCircle className="h-3.5 w-3.5" />
                              WhatsApp QR sent at{' '}
                              {new Date(session.whatsappSentAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          ) : session.whatsappScheduledAt ? (
                            <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-blue-700">
                              <Clock className="h-3.5 w-3.5" />
                              Auto-WhatsApp scheduled for{' '}
                              {new Date(session.whatsappScheduledAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          ) : null}
                        </div>

                        <div className="rounded-xl bg-stone-50 px-3.5 py-2 text-right">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                            Combined Bill
                          </div>
                          <div className="text-xl font-extrabold text-slate-900">
                            {currency} {session.grandTotal.toFixed(2)}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 space-y-2.5">
                        {session.orders.map((order) => (
                          <div
                            key={order.id}
                            className="rounded-xl border border-slate-100 bg-stone-50/70 p-3.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-xs font-bold text-slate-800">
                                {order.orderCode} • {currency} {order.totalAmount.toFixed(2)}
                                {order.servedBy ? (
                                  <span className="font-medium text-slate-500">
                                    {' '}
                                    • Served by {order.servedBy.name}
                                  </span>
                                ) : null}
                              </div>
                              <div className="flex items-center gap-2">
                                <OrderStatusBadge status={order.status} />
                                {(order.status === 'PENDING' || order.status === 'PROCESSING') && (
                                  <button
                                    onClick={() => cancelOrder(order.id)}
                                    title="Cancel order"
                                    className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                                  >
                                    <XCircle className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="mt-1.5 text-xs text-slate-600">
                              {order.items.map((i) => `${i.itemName} ×${i.quantity}`).join(' • ')}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2.5 border-t border-slate-100 pt-4">
                      <button
                        disabled={busySessionId === session.id}
                        onClick={() => sendWhatsAppNow(session.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {busySessionId === session.id ? (
                          <Spinner className="h-3.5 w-3.5" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        {session.whatsappSentAt
                          ? 'Resend Payment QR'
                          : 'Send Payment QR Now'}
                      </button>

                      <button
                        disabled={busySessionId === session.id}
                        onClick={() => markPaid(session.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-60"
                      >
                        {busySessionId === session.id ? (
                          <Spinner className="h-3.5 w-3.5" />
                        ) : (
                          <CheckCircle className="h-3.5 w-3.5" />
                        )}
                        Mark Paid &amp; Close
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <h2 className="mb-4 text-base font-extrabold text-slate-900">
              Recently Settled Tables ({closedSessions.length})
            </h2>
            {closedSessions.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">No closed sessions yet</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {closedSessions.slice(0, 10).map((session) => (
                  <div
                    key={session.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-stone-50/70 px-4 py-3 text-sm"
                  >
                    <div>
                      <div className="font-bold text-slate-900">
                        {session.tableLabel} — {session.customerName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {session.orders.length} order(s) • {session.paymentMethod}
                        {session.paidAt
                          ? ` • ${new Date(session.paidAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}`
                          : ''}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-extrabold text-slate-900">
                        {currency} {session.grandTotal.toFixed(2)}
                      </div>
                      <PaymentStatusBadge status={session.paymentStatus} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
