import { useEffect, useState } from 'react';
import { CheckCircle, ExternalLink, MessageCircle, Send, XCircle } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { OrderStatusBadge, PaymentStatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { createStaffSocket } from '../../lib/socket';
import { TableSession, WhatsAppLog } from '../../types';

export function RestroDashboard() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<TableSession[]>([]);
  const [whatsappLogs, setWhatsappLogs] = useState<WhatsAppLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busySessionId, setBusySessionId] = useState<string | null>(null);

  const currency = user?.restaurant?.currency || 'INR';

  const loadDashboard = async () => {
    try {
      const data = await apiRequest<{
        sessions: TableSession[];
        whatsappLogs: WhatsAppLog[];
      }>('/restro/dashboard');
      setSessions(data.sessions);
      setWhatsappLogs(data.whatsappLogs);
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

  return (
    <AppShell
      title="Live Orders & Billing Dashboard"
      subtitle="Monitor live table orders from Kitchen to Waiter, send Payment QR on WhatsApp, and settle tables"
    >
      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading dashboard...
        </div>
      ) : (
        <div className="space-y-8">
          <section>
            <h2 className="mb-3 text-lg font-bold text-slate-900">
              Active Table Sessions ({openSessions.length})
            </h2>

            {openSessions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                No active dining tables right now. Customers scanning a table QR will appear here in real time.
              </div>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {openSessions.map((session) => (
                  <div
                    key={session.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-lg font-extrabold text-slate-900">
                            {session.tableLabel}
                          </h3>
                          <PaymentStatusBadge status={session.paymentStatus} />
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              session.paymentMethod === 'ONLINE'
                                ? 'bg-blue-100 text-blue-800'
                                : session.paymentMethod === 'CASH'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-200 text-slate-800'
                            }`}
                          >
                            {session.paymentMethod === 'COUNTER'
                              ? 'Counter Pay'
                              : session.paymentMethod === 'CASH'
                                ? 'Cash'
                                : 'Online QR'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          {session.customerName} • +{session.customerPhone}
                        </p>
                        {session.paymentMethod !== 'ONLINE' ? (
                          <p className="mt-1 text-xs font-medium text-slate-500">
                            Customer chose{' '}
                            {session.paymentMethod === 'CASH' ? 'Cash' : 'Pay at Counter'} (auto-WhatsApp QR off)
                          </p>
                        ) : session.whatsappSentAt ? (
                          <p className="mt-1 text-xs font-medium text-emerald-700">
                            WhatsApp QR sent at{' '}
                            {new Date(session.whatsappSentAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        ) : session.whatsappScheduledAt ? (
                          <p className="mt-1 text-xs font-medium text-blue-700">
                            Auto-WhatsApp scheduled for{' '}
                            {new Date(session.whatsappScheduledAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        ) : null}
                      </div>

                      <div className="text-right">
                        <div className="text-xs text-slate-500">Combined Bill</div>
                        <div className="text-xl font-extrabold text-slate-900">
                          {currency} {session.grandTotal.toFixed(2)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 space-y-2.5">
                      {session.orders.map((order) => (
                        <div
                          key={order.id}
                          className="rounded-lg border border-slate-100 bg-slate-50 p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs font-semibold text-slate-700">
                              {order.orderCode} • {currency} {order.totalAmount.toFixed(2)}
                              {order.servedBy ? ` • Served by ${order.servedBy.name}` : ''}
                            </div>
                            <div className="flex items-center gap-2">
                              <OrderStatusBadge status={order.status} />
                              {(order.status === 'PENDING' || order.status === 'PROCESSING') && (
                                <button
                                  onClick={() => cancelOrder(order.id)}
                                  title="Cancel order"
                                  className="text-rose-600 hover:text-rose-800"
                                >
                                  <XCircle className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="mt-1.5 text-xs text-slate-600">
                            {order.items.map((i) => `${i.itemName} x${i.quantity}`).join(', ')}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        disabled={busySessionId === session.id}
                        onClick={() => sendWhatsAppNow(session.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {session.whatsappSentAt
                          ? 'Resend Payment QR (WhatsApp)'
                          : 'Send Payment QR Now'}
                      </button>

                      <button
                        disabled={busySessionId === session.id}
                        onClick={() => markPaid(session.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                      >
                        <CheckCircle className="h-3.5 w-3.5" />
                        Mark Paid & Close Table
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
                <MessageCircle className="h-4 w-4 text-green-600" />
                Recent WhatsApp Payment Logs
              </h2>
              {whatsappLogs.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">
                  No WhatsApp messages triggered yet
                </p>
              ) : (
                <div className="space-y-3">
                  {whatsappLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">+{log.recipientPhone}</span>
                        <span
                          className={`rounded px-2 py-0.5 font-semibold ${
                            log.status === 'FAILED'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {log.status} ({log.provider})
                        </span>
                      </div>
                      <pre className="mt-2 whitespace-pre-wrap font-sans text-slate-700">
                        {log.message}
                      </pre>
                      {log.errorMessage && (
                        <p className="mt-1 text-rose-600">{log.errorMessage}</p>
                      )}
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                        <span>{new Date(log.createdAt).toLocaleString()}</span>
                        <a
                          href={`https://wa.me/${log.recipientPhone}?text=${encodeURIComponent(
                            log.message
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-green-700 hover:underline"
                        >
                          Open in WhatsApp <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 text-base font-bold text-slate-900">
                Recently Settled Tables ({closedSessions.length})
              </h2>
              {closedSessions.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">No closed sessions yet</p>
              ) : (
                <div className="space-y-2.5">
                  {closedSessions.slice(0, 10).map((session) => (
                    <div
                      key={session.id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5 text-sm"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">
                          {session.tableLabel} — {session.customerName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {session.orders.length} order(s) •{' '}
                          {session.paidAt
                            ? new Date(session.paidAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : ''}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-slate-900">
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
        </div>
      )}
    </AppShell>
  );
}
