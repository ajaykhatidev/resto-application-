import { useEffect, useState } from 'react';
import { BellRing, CheckCheck, UserCheck } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { PageLoader, Spinner } from '../../components/Loader';
import { OrderStatusBadge, VegIndicator } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { createStaffSocket } from '../../lib/socket';
import { Order, StaffOption } from '../../types';

export function WaiterPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [waiters, setWaiters] = useState<StaffOption[]>([]);
  const [selectedWaiterId, setSelectedWaiterId] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadOrders = async () => {
    try {
      const data = await apiRequest<{ orders: Order[]; waiters: StaffOption[] }>('/waiter/orders');
      setOrders(data.orders);
      setWaiters(data.waiters || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed loading orders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOrders();
  }, []);

  useEffect(() => {
    if (!user?.restaurantId) return;
    const socket = createStaffSocket(user.restaurantId);
    const refresh = () => {
      void loadOrders();
    };
    socket.on('order:created', refresh);
    socket.on('order:updated', refresh);
    return () => {
      socket.disconnect();
    };
  }, [user?.restaurantId]);

  const markServed = async (orderId: string) => {
    setBusyId(orderId);
    setError('');
    try {
      await apiRequest(`/waiter/orders/${orderId}/complete`, {
        method: 'PATCH',
        body: JSON.stringify({
          waiterId: selectedWaiterId !== 'ALL' ? selectedWaiterId : undefined,
        }),
      });
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed completing order');
    } finally {
      setBusyId(null);
    }
  };

  const readyToServe = orders.filter((o) => o.status === 'READY');
  const recentlyCompleted = orders.filter(
    (o) =>
      o.status === 'COMPLETED' &&
      (selectedWaiterId === 'ALL' || o.servedBy?.id === selectedWaiterId)
  );

  return (
    <AppShell
      title="Waiter Service Queue"
      subtitle="Pick up Ready dishes from the kitchen, serve the table, and mark Completed"
    >
      {error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {waiters.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <UserCheck className="h-4 w-4 text-orange-600" />
            Filter by Waiter
          </div>
          <select
            value={selectedWaiterId}
            onChange={(e) => setSelectedWaiterId(e.target.value)}
            className="min-w-[220px] rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm font-semibold text-slate-800 focus:border-orange-500 focus:bg-white focus:outline-none"
          >
            <option value="ALL">All Waiters ({waiters.length})</option>
            {waiters.map((waiter) => (
              <option key={waiter.id} value={waiter.id}>
                {waiter.name} {!waiter.isActive ? '(Disabled)' : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {loading ? (
        <PageLoader label="Loading waiter queue..." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-violet-200/80 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between border-b border-violet-100 pb-3.5">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-violet-900">
                <BellRing className="h-5 w-5 text-violet-600" />
                Ready to Serve
              </h2>
              <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-extrabold text-violet-800">
                {readyToServe.length}
              </span>
            </div>

            {readyToServe.length === 0 ? (
              <div className="py-14 text-center text-sm text-slate-400">
                No ready dishes waiting right now
              </div>
            ) : (
              <div className="space-y-3.5">
                {readyToServe.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-violet-200/80 border-l-4 border-l-violet-500 bg-violet-50/30 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded-lg bg-slate-900 px-2.5 py-1 text-sm font-extrabold text-white">
                          {order.tableLabel || `Table ${order.tableNumber}`}
                        </span>
                        <div className="mt-1.5 text-xs text-slate-500">
                          {order.orderCode} • {order.customerName}
                        </div>
                      </div>
                      <OrderStatusBadge status={order.status} />
                    </div>

                    <ul className="mt-3 space-y-1.5 border-t border-violet-100 pt-2.5">
                      {order.items.map((item) => (
                        <li key={item.id} className="flex items-center justify-between text-sm">
                          <span className="flex items-center gap-2 font-medium text-slate-800">
                            <VegIndicator isVeg={item.isVeg} />
                            {item.itemName}
                          </span>
                          <span className="rounded-lg bg-white px-2 py-0.5 text-xs font-extrabold text-slate-900 ring-1 ring-slate-200">
                            ×{item.quantity}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {order.notes && (
                      <div className="mt-2.5 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
                        Note: {order.notes}
                      </div>
                    )}

                    <button
                      disabled={busyId === order.id}
                      onClick={() => markServed(order.id)}
                      className="mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {busyId === order.id && <Spinner className="h-3.5 w-3.5" />}
                      {busyId === order.id ? 'Updating...' : 'Serve & Mark Completed'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3.5">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                <CheckCheck className="h-5 w-5 text-emerald-600" />
                Recently Served
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-extrabold text-slate-700">
                {recentlyCompleted.length}
              </span>
            </div>

            {recentlyCompleted.length === 0 ? (
              <div className="py-14 text-center text-sm text-slate-400">
                No served orders found
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentlyCompleted.map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-stone-50/70 p-3.5"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {order.tableLabel || `Table ${order.tableNumber}`} — {order.orderCode}
                      </div>
                      <div className="text-xs text-slate-500">
                        {order.customerName}
                        {order.servedBy ? ` • Served by ${order.servedBy.name}` : ''}
                      </div>
                    </div>
                    <OrderStatusBadge status={order.status} />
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
