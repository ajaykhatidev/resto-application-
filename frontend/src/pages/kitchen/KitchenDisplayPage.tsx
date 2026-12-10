import React, { useEffect, useState } from 'react';
import { CheckCircle2, ChefHat, Clock, Flame, UtensilsCrossed } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { PageLoader, Spinner } from '../../components/Loader';
import { OrderStatusBadge, VegIndicator } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { createStaffSocket } from '../../lib/socket';
import { Order, StaffOption } from '../../types';

function formatElapsed(isoDate: string): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / 60000));
  if (diffMin < 1) return 'Just now';
  return `${diffMin}m ago`;
}

export function KitchenDisplayPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [kitchenStaff, setKitchenStaff] = useState<StaffOption[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadOrders = async () => {
    try {
      const data = await apiRequest<{ orders: Order[]; kitchenStaff: StaffOption[] }>(
        '/kitchen/orders'
      );
      setOrders(data.orders);
      setKitchenStaff(data.kitchenStaff || []);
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
        body: JSON.stringify({
          status,
          kitchenStaffId: selectedStaffId !== 'ALL' ? selectedStaffId : undefined,
        }),
      });
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating order');
    } finally {
      setBusyId(null);
    }
  };

  const pendingOrders = orders.filter((o) => o.status === 'PENDING');
  const processingOrders = orders.filter(
    (o) =>
      o.status === 'PROCESSING' &&
      (selectedStaffId === 'ALL' || o.preparedBy?.id === selectedStaffId)
  );
  const readyOrders = orders.filter(
    (o) =>
      o.status === 'READY' &&
      (selectedStaffId === 'ALL' || o.preparedBy?.id === selectedStaffId)
  );

  const renderColumn = (
    heading: string,
    list: Order[],
    headerColor: string,
    topBorderColor: string,
    icon: React.ReactNode
  ) => (
    <div className="flex flex-col rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
      <div
        className={`mb-4 flex items-center justify-between border-b border-slate-100 pb-3 ${headerColor}`}
      >
        <div className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide">
          {icon}
          <span>{heading}</span>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-extrabold text-slate-700">
          {list.length}
        </span>
      </div>

      {list.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-14 text-center text-slate-400">
          <UtensilsCrossed className="mb-2 h-8 w-8 opacity-40" />
          <span className="text-xs font-medium">No tickets in this stage</span>
        </div>
      ) : (
        <div className="space-y-3.5">
          {list.map((order) => (
            <div
              key={order.id}
              className={`rounded-2xl border border-slate-200 border-t-4 ${topBorderColor} bg-stone-50/70 p-4 shadow-2xs`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-sm font-extrabold text-white">
                      {order.tableLabel || `Table ${order.tableNumber}`}
                    </span>
                    <span className="text-xs font-bold text-slate-500">
                      {formatElapsed(order.createdAt)}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-slate-500">
                    {order.orderCode} • {order.customerName}
                    {order.preparedBy ? ` • Chef: ${order.preparedBy.name}` : ''}
                  </div>
                </div>
                <OrderStatusBadge status={order.status} />
              </div>

              <ul className="mt-3.5 space-y-2 border-t border-slate-200/80 pt-3">
                {order.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-semibold text-slate-800">
                      <VegIndicator isVeg={item.isVeg} />
                      {item.itemName}
                    </span>
                    <span className="rounded-lg bg-white px-2.5 py-0.5 text-xs font-extrabold text-slate-900 ring-1 ring-slate-200">
                      ×{item.quantity}
                    </span>
                  </li>
                ))}
              </ul>

              {order.notes && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                  <span className="font-bold">Chef Note:</span> {order.notes}
                </div>
              )}

              <div className="mt-4">
                {order.status === 'PENDING' && (
                  <button
                    disabled={busyId === order.id}
                    onClick={() => updateOrderStatus(order.id, 'PROCESSING')}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-60"
                  >
                    {busyId === order.id && <Spinner className="h-3.5 w-3.5" />}
                    Start Cooking (Processing)
                  </button>
                )}
                {order.status === 'PROCESSING' && (
                  <button
                    disabled={busyId === order.id}
                    onClick={() => updateOrderStatus(order.id, 'READY')}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-violet-700 disabled:opacity-60"
                  >
                    {busyId === order.id && <Spinner className="h-3.5 w-3.5" />}
                    Mark Ready for Waiter
                  </button>
                )}
                {order.status === 'READY' && (
                  <div className="w-full rounded-xl border border-violet-200 bg-violet-50 py-2 text-center text-xs font-semibold text-violet-700">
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
      subtitle="Live incoming order tickets — move orders from New → Cooking → Ready for Waiter"
    >
      {error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {kitchenStaff.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <ChefHat className="h-4 w-4 text-orange-600" />
            Filter by Kitchen Staff
          </div>
          <select
            value={selectedStaffId}
            onChange={(e) => setSelectedStaffId(e.target.value)}
            className="min-w-[220px] rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm font-semibold text-slate-800 focus:border-orange-500 focus:bg-white focus:outline-none"
          >
            <option value="ALL">All Kitchen Staff ({kitchenStaff.length})</option>
            {kitchenStaff.map((staff) => (
              <option key={staff.id} value={staff.id}>
                {staff.name} {!staff.isActive ? '(Disabled)' : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {loading ? (
        <PageLoader label="Loading kitchen queue..." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          {renderColumn(
            'New Tickets',
            pendingOrders,
            'text-amber-700',
            'border-t-amber-500',
            <Clock className="h-4 w-4" />
          )}
          {renderColumn(
            'Cooking Now',
            processingOrders,
            'text-blue-700',
            'border-t-blue-500',
            <Flame className="h-4 w-4" />
          )}
          {renderColumn(
            'Ready for Pickup',
            readyOrders,
            'text-violet-700',
            'border-t-violet-500',
            <CheckCircle2 className="h-4 w-4" />
          )}
        </div>
      )}
    </AppShell>
  );
}
