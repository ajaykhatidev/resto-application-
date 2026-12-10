import { useEffect, useState } from 'react';
import { BellRing, CheckCheck } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { OrderStatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { createStaffSocket } from '../../lib/socket';
import { Order } from '../../types';

export function WaiterPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadOrders = async () => {
    try {
      const data = await apiRequest<{ orders: Order[] }>('/waiter/orders');
      setOrders(data.orders);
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
      await apiRequest(`/waiter/orders/${orderId}/complete`, { method: 'PATCH' });
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed completing order');
    } finally {
      setBusyId(null);
    }
  };

  const readyToServe = orders.filter((o) => o.status === 'READY');
  const recentlyCompleted = orders.filter((o) => o.status === 'COMPLETED');

  return (
    <AppShell
      title="Waiter Service Queue"
      subtitle="Pick up Ready orders from the kitchen, serve to the table, and mark Completed"
    >
      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading waiter queue...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-purple-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between border-b border-purple-100 pb-3">
              <h2 className="flex items-center gap-2 text-lg font-bold text-purple-900">
                <BellRing className="h-5 w-5 text-purple-600" />
                Ready to Serve ({readyToServe.length})
              </h2>
            </div>

            {readyToServe.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                No ready orders waiting right now
              </div>
            ) : (
              <div className="space-y-3">
                {readyToServe.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-xl border border-purple-100 bg-purple-50/50 p-4"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-lg font-extrabold text-slate-900">
                          {order.tableLabel || `Table ${order.tableNumber}`}
                        </div>
                        <div className="text-xs text-slate-500">
                          {order.orderCode} • {order.customerName}
                        </div>
                      </div>
                      <OrderStatusBadge status={order.status} />
                    </div>

                    <ul className="mt-3 space-y-1 border-t border-purple-100 pt-2">
                      {order.items.map((item) => (
                        <li key={item.id} className="flex justify-between text-sm text-slate-800">
                          <span>{item.itemName}</span>
                          <span className="font-bold">x{item.quantity}</span>
                        </li>
                      ))}
                    </ul>

                    {order.notes && (
                      <div className="mt-2 rounded bg-amber-50 px-2 py-1 text-xs text-amber-800">
                        Note: {order.notes}
                      </div>
                    )}

                    <button
                      disabled={busyId === order.id}
                      onClick={() => markServed(order.id)}
                      className="mt-3 w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {busyId === order.id ? 'Updating...' : 'Serve & Mark Completed'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <CheckCheck className="h-5 w-5 text-emerald-600" />
                Recently Served ({recentlyCompleted.length})
              </h2>
            </div>

            {recentlyCompleted.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                No served orders yet
              </div>
            ) : (
              <div className="space-y-3">
                {recentlyCompleted.map((order) => (
                  <div key={order.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-bold text-slate-900">
                          {order.tableLabel || `Table ${order.tableNumber}`} — {order.orderCode}
                        </div>
                        <div className="text-xs text-slate-500">
                          Customer: {order.customerName}
                          {order.servedBy ? ` • Served by ${order.servedBy.name}` : ''}
                        </div>
                      </div>
                      <OrderStatusBadge status={order.status} />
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
