import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Minus,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import { OrderStatusBadge, PaymentStatusBadge } from '../../components/StatusBadge';
import { apiRequest, getAssetUrl } from '../../lib/api';
import { createCustomerSessionSocket, createPublicMenuSocket } from '../../lib/socket';
import { MenuCategory, MenuItem, Order, PaymentMethod } from '../../types';

interface PublicMenuResponse {
  restaurant: {
    id: string;
    name: string;
    slug: string;
    address: string | null;
    phone: string | null;
    taxPercent: number;
    currency: string;
  };
  table: {
    id: string;
    tableNumber: number;
    label: string;
  };
  categories: MenuCategory[];
  items: MenuItem[];
  activeSession: {
    id: string;
    customerName: string;
    customerPhone: string;
    paymentStatus: 'UNPAID' | 'PAID';
    paymentMethod: PaymentMethod;
    whatsappSentAt: string | null;
  } | null;
}

interface SessionDetailsResponse {
  session: {
    id: string;
    customerName: string;
    customerPhone: string;
    status: 'OPEN' | 'CLOSED';
    paymentStatus: 'UNPAID' | 'PAID';
    paymentMethod: PaymentMethod;
    whatsappScheduledAt: string | null;
    whatsappSentAt: string | null;
    paidAt: string | null;
    grandTotal: number;
    restaurantName: string;
    currency: string;
    paymentQrUrl: string | null;
    upiId: string | null;
    tableLabel: string;
  };
  orders: Order[];
}

export function CustomerMenuPage() {
  const { slug = '', qrToken = '' } = useParams();

  const [menuData, setMenuData] = useState<PublicMenuResponse | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionDetails, setSessionDetails] = useState<SessionDetailsResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [orderNotice, setOrderNotice] = useState('');

  const [activeTab, setActiveTab] = useState<'menu' | 'orders'>('menu');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [vegOnly, setVegOnly] = useState(false);
  const [search, setSearch] = useState('');

  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('ONLINE');
  const [notes, setNotes] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);

  const storageKey = `restro_customer_${slug}_${qrToken}`;

  const loadSessionDetails = async (id: string) => {
    try {
      const data = await apiRequest<SessionDetailsResponse>(`/public/sessions/${id}`, {
        skipAuth: true,
      });
      setSessionDetails(data);
      if (data.session.status === 'CLOSED') {
        localStorage.removeItem(storageKey);
        setSessionId(null);
      }
    } catch {
      // Ignore if session no longer valid
    }
  };

  const fetchMenuData = async () => {
    const data = await apiRequest<PublicMenuResponse>(`/public/menu/${slug}/${qrToken}`, {
      skipAuth: true,
    });
    setMenuData(data);

    // Drop items from cart if Restro Admin marked them unavailable or removed them
    setCart((prev) => {
      const availableIds = new Set(
        data.items.filter((i) => i.isAvailableToday).map((i) => i.id)
      );
      const next: Record<string, number> = {};
      for (const [id, qty] of Object.entries(prev)) {
        if (availableIds.has(id) && qty > 0) {
          next[id] = qty;
        }
      }
      return next;
    });

    return data;
  };

  useEffect(() => {
    const loadMenu = async () => {
      try {
        const data = await fetchMenuData();

        const savedRaw = localStorage.getItem(storageKey);
        if (savedRaw) {
          try {
            const saved = JSON.parse(savedRaw) as {
              customerName?: string;
              customerPhone?: string;
              paymentMethod?: PaymentMethod;
              sessionId?: string;
            };
            if (saved.customerName) setCustomerName(saved.customerName);
            if (saved.customerPhone) setCustomerPhone(saved.customerPhone);
            if (
              saved.paymentMethod === 'ONLINE' ||
              saved.paymentMethod === 'COUNTER' ||
              saved.paymentMethod === 'CASH'
            ) {
              setPaymentMethod(saved.paymentMethod);
            }
            if (saved.sessionId && data.activeSession?.id === saved.sessionId) {
              setSessionId(saved.sessionId);
            }
          } catch {
            // Ignore malformed storage
          }
        }

        if (data.activeSession) {
          setSessionId(data.activeSession.id);
          setCustomerName((prev) => prev || data.activeSession!.customerName);
          setCustomerPhone((prev) => prev || data.activeSession!.customerPhone);
          if (data.activeSession.paymentMethod) {
            setPaymentMethod(data.activeSession.paymentMethod);
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load menu');
      } finally {
        setLoading(false);
      }
    };

    void loadMenu();
  }, [slug, qrToken, storageKey]);

  const restaurantId = menuData?.restaurant.id;
  useEffect(() => {
    if (!restaurantId) return;
    const socket = createPublicMenuSocket(restaurantId);
    socket.on('menu:updated', () => {
      void fetchMenuData();
    });
    return () => {
      socket.disconnect();
    };
  }, [restaurantId, slug, qrToken]);

  useEffect(() => {
    if (!sessionId) return;
    void loadSessionDetails(sessionId);

    const socket = createCustomerSessionSocket(sessionId);
    const refresh = () => {
      void loadSessionDetails(sessionId);
    };
    socket.on('order:created', refresh);
    socket.on('order:updated', refresh);
    socket.on('session:updated', refresh);

    return () => {
      socket.disconnect();
    };
  }, [sessionId]);

  const filteredItems = useMemo(() => {
    if (!menuData) return [];
    return menuData.items.filter((item) => {
      if (selectedCategoryId !== 'ALL' && item.categoryId !== selectedCategoryId) return false;
      if (vegOnly && !item.isVeg) return false;
      if (search.trim() && !item.name.toLowerCase().includes(search.trim().toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [menuData, selectedCategoryId, vegOnly, search]);

  const cartItems = useMemo(() => {
    if (!menuData) return [];
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, qty]) => {
        const item = menuData.items.find((i) => i.id === itemId);
        return item ? { item, qty } : null;
      })
      .filter((entry): entry is { item: MenuItem; qty: number } => entry !== null);
  }, [cart, menuData]);

  const totalCartCount = cartItems.reduce((acc, c) => acc + c.qty, 0);
  const cartSubtotal = cartItems.reduce((acc, c) => acc + c.item.price * c.qty, 0);
  const taxRate = (menuData?.restaurant.taxPercent ?? 0) / 100;
  const cartTax = cartSubtotal * taxRate;
  const cartTotal = cartSubtotal + cartTax;

  const updateCartQty = (itemId: string, delta: number) => {
    setCart((prev) => {
      const next = (prev[itemId] || 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: next };
    });
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!menuData || cartItems.length === 0) return;
    setError('');
    setOrderNotice('');
    setPlacingOrder(true);

    try {
      const res = await apiRequest<{
        sessionId: string;
        order: { orderCode: string };
      }>('/public/orders', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          slug,
          qrToken,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          paymentMethod,
          notes: notes.trim() || undefined,
          items: cartItems.map((c) => ({
            menuItemId: c.item.id,
            quantity: c.qty,
          })),
        }),
      });

      localStorage.setItem(
        storageKey,
        JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          paymentMethod,
          sessionId: res.sessionId,
        })
      );

      setSessionId(res.sessionId);
      setCart({});
      setNotes('');
      setCartOpen(false);
      setActiveTab('orders');
      setOrderNotice(`Order ${res.order.orderCode} sent to the kitchen!`);
      await loadSessionDetails(res.sessionId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed placing order');
    } finally {
      setPlacingOrder(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-sm text-slate-500">
        Loading table menu...
      </div>
    );
  }

  if (!menuData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-sm rounded-2xl border border-rose-200 bg-white p-6 text-center">
          <UtensilsCrossed className="mx-auto mb-3 h-10 w-10 text-rose-500" />
          <h1 className="text-lg font-bold text-slate-900">QR Code Unavailable</h1>
          <p className="mt-1 text-sm text-slate-600">{error || 'Invalid table QR code'}</p>
        </div>
      </div>
    );
  }

  const currency = menuData.restaurant.currency;
  const paymentQrUrl = getAssetUrl(sessionDetails?.session.paymentQrUrl);

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-2xl px-4 py-3">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">
                {menuData.restaurant.name}
              </h1>
              <p className="text-xs font-medium text-orange-600">{menuData.table.label}</p>
            </div>

            <div className="flex rounded-lg bg-slate-100 p-1 text-xs font-semibold">
              <button
                onClick={() => setActiveTab('menu')}
                className={`rounded-md px-3 py-1.5 ${
                  activeTab === 'menu' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Menu
              </button>
              <button
                onClick={() => setActiveTab('orders')}
                className={`rounded-md px-3 py-1.5 ${
                  activeTab === 'orders' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                My Orders {sessionDetails ? `(${sessionDetails.orders.length})` : ''}
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-4">
        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}
        {orderNotice && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {orderNotice}
          </div>
        )}

        {activeTab === 'menu' ? (
          <>
            <div className="mb-4 space-y-3">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search dishes..."
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <button
                  onClick={() => setVegOnly((v) => !v)}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    vegOnly
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  Veg Only
                </button>
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1">
                <button
                  onClick={() => setSelectedCategoryId('ALL')}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    selectedCategoryId === 'ALL'
                      ? 'bg-orange-600 text-white'
                      : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  All
                </button>
                {menuData.categories.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                      selectedCategoryId === cat.id
                        ? 'bg-orange-600 text-white'
                        : 'bg-white text-slate-700 border border-slate-200'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {filteredItems.map((item) => {
                const qty = cart[item.id] || 0;
                const imgUrl = getAssetUrl(item.imageUrl);
                return (
                  <div
                    key={item.id}
                    className={`flex gap-3 rounded-2xl border bg-white p-3.5 shadow-2xs ${
                      item.isAvailableToday
                        ? 'border-slate-200'
                        : 'border-slate-200 opacity-60'
                    }`}
                  >
                    {imgUrl && (
                      <img
                        src={imgUrl}
                        alt={item.name}
                        className="h-20 w-20 shrink-0 rounded-xl object-cover"
                      />
                    )}
                    <div className="flex flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-2.5 w-2.5 rounded-full ${
                              item.isVeg ? 'bg-emerald-600' : 'bg-rose-600'
                            }`}
                          />
                          <h3 className="font-bold text-slate-900">{item.name}</h3>
                        </div>
                        {item.description && (
                          <p className="mt-0.5 text-xs text-slate-500">{item.description}</p>
                        )}
                      </div>

                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-sm font-extrabold text-slate-900">
                          {currency} {item.price.toFixed(2)}
                        </span>

                        {!item.isAvailableToday ? (
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500">
                            Not available today
                          </span>
                        ) : qty === 0 ? (
                          <button
                            onClick={() => updateCartQty(item.id, 1)}
                            className="rounded-lg border border-orange-600 px-3.5 py-1 text-xs font-bold text-orange-600 hover:bg-orange-50"
                          >
                            + ADD
                          </button>
                        ) : (
                          <div className="flex items-center gap-2 rounded-lg bg-orange-600 px-2 py-1 text-white">
                            <button onClick={() => updateCartQty(item.id, -1)}>
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-4 text-center text-xs font-bold">{qty}</span>
                            <button onClick={() => updateCartQty(item.id, 1)}>
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="space-y-4">
            {!sessionDetails ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                You haven&apos;t placed an order yet. Browse the menu to start ordering!
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs text-slate-500">
                        {sessionDetails.session.tableLabel} •{' '}
                        {sessionDetails.session.customerName}
                      </div>
                      <div className="text-xl font-extrabold text-slate-900">
                        Total: {currency} {sessionDetails.session.grandTotal.toFixed(2)}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <PaymentStatusBadge status={sessionDetails.session.paymentStatus} />
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {sessionDetails.session.paymentMethod === 'COUNTER'
                          ? 'Pay at Counter'
                          : sessionDetails.session.paymentMethod === 'CASH'
                            ? 'Cash Payment'
                            : 'Online (QR / WhatsApp)'}
                      </span>
                    </div>
                  </div>

                  {paymentQrUrl && (
                    <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
                      <p className="mb-2 flex items-center justify-center gap-1.5 text-sm font-bold text-emerald-900">
                        <Sparkles className="h-4 w-4" />
                        Scan QR to Pay (Also sent on WhatsApp)
                      </p>
                      <img
                        src={paymentQrUrl}
                        alt="Payment QR"
                        className="mx-auto h-48 w-48 rounded-lg bg-white p-2"
                      />
                      {sessionDetails.session.upiId && (
                        <p className="mt-2 text-xs font-semibold text-emerald-800">
                          UPI ID: {sessionDetails.session.upiId}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {sessionDetails.orders.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <div>
                        <div className="font-bold text-slate-900">{order.orderCode}</div>
                        <div className="text-xs text-slate-500">
                          {new Date(order.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                      <OrderStatusBadge status={order.status} />
                    </div>

                    <ul className="mt-3 space-y-1.5 text-sm">
                      {order.items.map((item) => (
                        <li key={item.id} className="flex justify-between text-slate-700">
                          <span>
                            {item.itemName} x{item.quantity}
                          </span>
                          <span className="font-semibold">
                            {currency} {((item.unitPrice ?? 0) * item.quantity).toFixed(2)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-2.5 flex justify-between border-t border-slate-100 pt-2 text-xs font-bold text-slate-900">
                      <span>Order Total (incl. tax)</span>
                      <span>
                        {currency} {order.totalAmount.toFixed(2)}
                      </span>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </main>

      {totalCartCount > 0 && !cartOpen && (
        <div className="fixed bottom-4 left-0 right-0 z-30 mx-auto max-w-2xl px-4">
          <button
            onClick={() => setCartOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-orange-600 px-5 py-3.5 text-white shadow-lg hover:bg-orange-700"
          >
            <span className="flex items-center gap-2 text-sm font-bold">
              <ShoppingBag className="h-5 w-5" />
              {totalCartCount} item(s) • {currency} {cartTotal.toFixed(2)}
            </span>
            <span className="text-sm font-extrabold">Proceed to Order →</span>
          </button>
        </div>
      )}

      {cartOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <Receipt className="h-5 w-5 text-orange-600" />
                Confirm Order ({menuData.table.label})
              </h2>
              <button
                onClick={() => setCartOpen(false)}
                className="text-sm font-semibold text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>

            <div className="mb-4 space-y-2">
              {cartItems.map(({ item, qty }) => (
                <div key={item.id} className="flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-800">{item.name}</span>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-0.5">
                      <button onClick={() => updateCartQty(item.id, -1)}>
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="text-xs font-bold">{qty}</span>
                      <button onClick={() => updateCartQty(item.id, 1)}>
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="w-20 text-right font-semibold">
                      {currency} {(item.price * qty).toFixed(2)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="mb-4 space-y-1 rounded-xl bg-slate-50 p-3 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>
                  {currency} {cartSubtotal.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax ({menuData.restaurant.taxPercent}%)</span>
                <span>
                  {currency} {cartTax.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-extrabold text-slate-900">
                <span>Total</span>
                <span>
                  {currency} {cartTotal.toFixed(2)}
                </span>
              </div>
            </div>

            <form onSubmit={handlePlaceOrder} className="space-y-3">
              <div className="rounded-xl border border-orange-100 bg-orange-50/70 p-3">
                <p className="mb-2 text-xs font-semibold text-orange-900">
                  Enter your Name & WhatsApp Number (for bill & payment QR — no account needed)
                </p>
                <div className="space-y-2.5">
                  <input
                    required
                    minLength={2}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Your Name *"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <input
                    required
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="WhatsApp Number (e.g. 9876543210) *"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-700">
                  How would you like to pay? *
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('ONLINE')}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      paymentMethod === 'ONLINE'
                        ? 'border-orange-600 bg-orange-50 ring-1 ring-orange-600'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">Online</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">QR / UPI</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('COUNTER')}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      paymentMethod === 'COUNTER'
                        ? 'border-orange-600 bg-orange-50 ring-1 ring-orange-600'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">Counter</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">Billing desk</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CASH')}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      paymentMethod === 'CASH'
                        ? 'border-orange-600 bg-orange-50 ring-1 ring-orange-600'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">Cash</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">Pay in cash</div>
                  </button>
                </div>
              </div>

              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Kitchen notes (optional, e.g. less spicy)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />

              <button
                type="submit"
                disabled={placingOrder}
                className="w-full rounded-xl bg-orange-600 py-3 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-60"
              >
                {placingOrder ? 'Sending Order to Kitchen...' : `Place Order (${currency} ${cartTotal.toFixed(2)})`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
