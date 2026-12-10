import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Flame } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { OrderStatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { createStaffSocket } from '../../lib/socket';
import { Order } from '../../types';

export function KitchenDisplayPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadOrders = async () => {
    try {
      const data = await apiRequest<{ orders: Order[] }>('/kitchen/orders');
      setOrders(data.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed loading kitchen orders');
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
    const handleRefresh = () => {
      void loadOrders();
    };
    socket.on('order:created', handleRefresh);
    socket.on('order:updated', handleRefresh);
    return () => {
      socket.disconnect();
    };
  }, [user?.restaurantId]);

  const updateOrderStatus = async (orderId: string, status: 'PROCESSING' | 'READY') => {
    setBusyId(orderId);
    setError('');
    try {
      await apiRequest(`/kitchen/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating order');
    } finally {
      setBusyId(null);
    }
  };

  const pendingOrders = orders.filter((o) => o.status === 'PENDING');
  const processingOrders = orders.filter((o) => o.status === 'PROCESSING');
  const readyOrders = orders.filter((o) => o.status === 'READY');

  const renderColumn = (
    heading: string,
    list: Order[],
    accentClass: string,
    icon: React.ReactNode
  ) => (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className={`mb-4 flex items-center justify-between border-b pb-3 ${accentClass}`}>
        <div className="flex items-center gap-2 font-bold">
          {icon}
          <span>{heading}</span>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
          {list.length}
        </span>
      </div>

      {list.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-400">No orders here</div>
      ) : (
        <div className="space-y-3">
          {list.map((order) => (
            <div key={order.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-lg font-extrabold text-slate-900">
                    {order.tableLabel || `Table ${order.tableNumber}`}
                  </div>
                  <div className="text-xs text-slate-500">
                    {order.orderCode} • {order.customerName} •{' '}
                    {new Date(order.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
                <OrderStatusBadge status={order.status} />
              </div>

              <ul className="mt-3 space-y-1.5 border-t border-slate-200 pt-2.5">
                {order.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-medium text-slate-800">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          item.isVeg ? 'bg-emerald-600' : 'bg-rose-600'
                        }`}
                      />
                      {item.itemName}
                    </span>
                    <span className="rounded bg-white px-2 py-0.5 font-bold text-slate-900">
                      x{item.quantity}
                    </span>
                  </li>
                ))}
              </ul>

              {order.notes && (
                <div className="mt-2 rounded bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
                  Note: {order.notes}
                </div>
              )}

              <div className="mt-3 flex gap-2">
                {order.status === 'PENDING' && (
                  <button
                    disabled={busyId === order.id}
                    onClick={() => updateOrderStatus(order.id, 'PROCESSING')}
                    className="w-full rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    Start Processing
                  </button>
                )}
                {order.status === 'PROCESSING' && (
                  <button
                    disabled={busyId === order.id}
                    onClick={() => updateOrderStatus(order.id, 'READY')}
                    className="w-full rounded-lg bg-purple-600 px-3 py-2 text-xs font-semibold text-white hover:bg-purple-700 disabled:opacity-60"
                  >
                    Mark Ready for Waiter
                  </button>
                )}
                {order.status === 'READY' && (
                  <div className="w-full rounded-lg bg-purple-50 py-1.5 text-center text-xs font-medium text-purple-700">
                    Waiting for Waiter pickup
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <AppShell
      title="Kitchen Display (KOT)"
      subtitle="Live incoming table orders — update status to Processing and Ready"
    >
      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading kitchen queue...
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          {renderColumn(
            'New Orders (Pending)',
            pendingOrders,
            'border-amber-200 text-amber-800',
            <Clock className="h-5 w-5" />
          )}
          {renderColumn(
            'Cooking (Processing)',
            processingOrders,
            'border-blue-200 text-blue-800',
            <Flame className="h-5 w-5" />
          )}
          {renderColumn(
            'Ready for Pickup',
            readyOrders,
            'border-purple-200 text-purple-800',
            <CheckCircle2 className="h-5 w-5" />
          )}
        </div>
      )}
    </AppShell>
  );
}
