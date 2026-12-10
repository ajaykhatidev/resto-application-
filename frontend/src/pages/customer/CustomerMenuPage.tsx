import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { PageLoader, Spinner } from '../../components/Loader';
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  VegIndicator,
} from '../../components/StatusBadge';
import { apiRequest, getAssetUrl } from '../../lib/api';
import { createCustomerSessionSocket, createPublicMenuSocket } from '../../lib/socket';
import { MenuCategory, MenuItem, Order, OrderStatus, PaymentMethod } from '../../types';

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

function getStepIndex(status: OrderStatus): number {
  switch (status) {
    case 'PENDING':
      return 0;
    case 'PROCESSING':
      return 1;
    case 'READY':
      return 2;
    case 'COMPLETED':
      return 3;
    case 'CANCELLED':
      return -1;
  }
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
  const [dietFilter, setDietFilter] = useState<'ALL' | 'VEG' | 'NON_VEG'>('ALL');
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

    setCart((prev) => {
      const availableMap = new Map(
        data.items.filter((i) => i.isAvailableToday).map((i) => [i.id, i])
      );
      const next: Record<string, number> = {};
      for (const [cartKey, qty] of Object.entries(prev)) {
        if (qty <= 0) continue;
        const [itemId, variantLabel = ''] = cartKey.split('::');
        const dbItem = availableMap.get(itemId);
        if (!dbItem) continue;
        const variants = dbItem.variants || [];
        if (variants.length > 0) {
          if (variants.some((v) => v.label === variantLabel)) {
            next[cartKey] = qty;
          }
        } else if (!variantLabel) {
          next[cartKey] = qty;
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
      if (dietFilter === 'VEG' && !item.isVeg) return false;
      if (dietFilter === 'NON_VEG' && item.isVeg) return false;
      if (search.trim() && !item.name.toLowerCase().includes(search.trim().toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [menuData, selectedCategoryId, dietFilter, search]);

  const makeCartKey = (itemId: string, variantLabel?: string) =>
    `${itemId}::${variantLabel || ''}`;

  const cartItems = useMemo(() => {
    if (!menuData) return [];
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([cartKey, qty]) => {
        const [itemId, variantLabel = ''] = cartKey.split('::');
        const item = menuData.items.find((i) => i.id === itemId);
        if (!item) return null;
        const variants = item.variants || [];
        const matchedVariant = variantLabel
          ? variants.find((v) => v.label === variantLabel)
          : undefined;
        if (variants.length > 0 && !matchedVariant) return null;
        const unitPrice = matchedVariant ? matchedVariant.price : item.price;
        return { cartKey, item, variantLabel, unitPrice, qty };
      })
      .filter(
        (
          entry
        ): entry is {
          cartKey: string;
          item: MenuItem;
          variantLabel: string;
          unitPrice: number;
          qty: number;
        } => entry !== null
      );
  }, [cart, menuData]);

  const totalCartCount = cartItems.reduce((acc, c) => acc + c.qty, 0);
  const cartSubtotal = cartItems.reduce((acc, c) => acc + c.unitPrice * c.qty, 0);
  const taxRate = (menuData?.restaurant.taxPercent ?? 0) / 100;
  const cartTax = cartSubtotal * taxRate;
  const cartTotal = cartSubtotal + cartTax;

  const updateCartQty = (cartKey: string, delta: number) => {
    setCart((prev) => {
      const next = (prev[cartKey] || 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[cartKey];
        return copy;
      }
      return { ...prev, [cartKey]: next };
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
            variantLabel: c.variantLabel || undefined,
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
      setOrderNotice(`Order ${res.order.orderCode} sent straight to the kitchen!`);
      await loadSessionDetails(res.sessionId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed placing order');
    } finally {
      setPlacingOrder(false);
    }
  };

  if (loading) {
    return <PageLoader fullScreen label="Loading table menu..." />;
  }

  if (!menuData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50 p-6">
        <div className="max-w-sm rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-sm">
          <UtensilsCrossed className="mx-auto mb-3 h-11 w-11 text-rose-500" />
          <h1 className="text-lg font-extrabold text-slate-900">QR Code Unavailable</h1>
          <p className="mt-1.5 text-sm text-slate-600">{error || 'Invalid table QR code'}</p>
        </div>
      </div>
    );
  }

  const currency = menuData.restaurant.currency;
  const paymentQrUrl = getAssetUrl(sessionDetails?.session.paymentQrUrl);
  const steps = ['Ordered', 'Cooking', 'Ready', 'Served'];

  return (
    <div className="min-h-screen bg-stone-50 pb-28">
      {/* Warm Dining Hero Header */}
      <header className="sticky top-0 z-20 bg-gradient-to-r from-slate-950 via-slate-900 to-orange-950 text-white shadow-md">
        <div className="mx-auto max-w-2xl px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight sm:text-xl">
                  {menuData.restaurant.name}
                </h1>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-orange-500/20 px-2.5 py-0.5 text-xs font-bold text-orange-300 ring-1 ring-orange-400/30">
                  {menuData.table.label}
                </span>
                {menuData.restaurant.address && (
                  <span className="truncate text-[11px] text-slate-300">
                    {menuData.restaurant.address}
                  </span>
                )}
              </div>
            </div>

            <div className="flex rounded-xl bg-white/10 p-1 text-xs font-bold backdrop-blur-sm">
              <button
                onClick={() => setActiveTab('menu')}
                className={`rounded-lg px-3.5 py-1.5 transition ${
                  activeTab === 'menu'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                Menu
              </button>
              <button
                onClick={() => setActiveTab('orders')}
                className={`rounded-lg px-3.5 py-1.5 transition ${
                  activeTab === 'orders'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                Orders {sessionDetails ? `(${sessionDetails.orders.length})` : ''}
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-5">
        {error && (
          <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}
        {orderNotice && (
          <div className="mb-4 flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            {orderNotice}
          </div>
        )}

        {activeTab === 'menu' ? (
          <>
            {/* Search & Filters */}
            <div className="mb-5 space-y-3">
              <div className="flex flex-wrap gap-2">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search dishes, starters, drinks..."
                    className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm shadow-2xs focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div className="flex rounded-2xl border border-slate-200 bg-white p-1 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setDietFilter('ALL')}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      dietFilter === 'ALL' ? 'bg-slate-900 text-white' : 'text-slate-600'
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setDietFilter('VEG')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      dietFilter === 'VEG'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <VegIndicator isVeg={true} />
                    Veg
                  </button>
                  <button
                    type="button"
                    onClick={() => setDietFilter('NON_VEG')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      dietFilter === 'NON_VEG'
                        ? 'bg-rose-600 text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <VegIndicator isVeg={false} />
                    Non-Veg
                  </button>
                </div>
              </div>

              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                <button
                  onClick={() => setSelectedCategoryId('ALL')}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                    selectedCategoryId === 'ALL'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  All Dishes
                </button>
                {menuData.categories.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                      selectedCategoryId === cat.id
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Menu Dish Cards */}
            <div className="space-y-3.5">
              {filteredItems.map((item) => {
                const imgUrl = getAssetUrl(item.imageUrl);
                const variants = item.variants || [];
                const singleKey = makeCartKey(item.id);
                const singleQty = cart[singleKey] || 0;

                return (
                  <div
                    key={item.id}
                    className={`flex gap-3.5 rounded-2xl border bg-white p-4 shadow-2xs transition ${
                      item.isAvailableToday
                        ? 'border-slate-200/80 hover:shadow-sm'
                        : 'border-slate-200 bg-stone-100/70 opacity-65'
                    }`}
                  >
                    {imgUrl && (
                      <img
                        src={imgUrl}
                        alt={item.name}
                        className="h-24 w-24 shrink-0 rounded-2xl object-cover shadow-2xs"
                      />
                    )}
                    <div className="flex flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <VegIndicator isVeg={item.isVeg} />
                          <h3 className="text-base font-extrabold text-slate-900">{item.name}</h3>
                        </div>
                        {item.description && (
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                            {item.description}
                          </p>
                        )}
                      </div>

                      {!item.isAvailableToday ? (
                        <div className="mt-3 flex items-center justify-between">
                          <span className="text-sm font-extrabold text-slate-900">
                            {variants.length > 0
                              ? `${variants.map((v) => `${v.label} ${currency} ${v.price.toFixed(0)}`).join(' • ')}`
                              : `${currency} ${item.price.toFixed(2)}`}
                          </span>
                          <span className="rounded-xl bg-slate-200/70 px-3 py-1.5 text-[11px] font-bold text-slate-600">
                            Sold out today
                          </span>
                        </div>
                      ) : variants.length > 0 ? (
                        <div className="mt-3 space-y-2 border-t border-slate-100 pt-2.5">
                          {variants.map((variant) => {
                            const vKey = makeCartKey(item.id, variant.label);
                            const vQty = cart[vKey] || 0;
                            return (
                              <div
                                key={variant.label}
                                className="flex items-center justify-between gap-2"
                              >
                                <div className="text-xs font-bold text-slate-700">
                                  <span className="rounded-md bg-stone-100 px-2 py-0.5 text-slate-800">
                                    {variant.label}
                                  </span>{' '}
                                  <span className="ml-1.5 text-sm font-extrabold text-slate-900">
                                    {currency} {variant.price.toFixed(2)}
                                  </span>
                                </div>
                                {vQty === 0 ? (
                                  <button
                                    onClick={() => updateCartQty(vKey, 1)}
                                    className="rounded-xl border border-orange-600 bg-orange-50/70 px-3.5 py-1 text-xs font-extrabold text-orange-600 transition hover:bg-orange-600 hover:text-white"
                                  >
                                    + ADD
                                  </button>
                                ) : (
                                  <div className="flex items-center gap-2 rounded-xl bg-orange-600 px-2.5 py-1 text-white shadow-xs">
                                    <button onClick={() => updateCartQty(vKey, -1)}>
                                      <Minus className="h-3.5 w-3.5" />
                                    </button>
                                    <span className="min-w-4 text-center text-xs font-extrabold">
                                      {vQty}
                                    </span>
                                    <button onClick={() => updateCartQty(vKey, 1)}>
                                      <Plus className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="mt-3 flex items-center justify-between">
                          <span className="text-base font-extrabold text-slate-900">
                            {currency} {item.price.toFixed(2)}
                          </span>

                          {singleQty === 0 ? (
                            <button
                              onClick={() => updateCartQty(singleKey, 1)}
                              className="rounded-xl border border-orange-600 bg-orange-50/70 px-4 py-1.5 text-xs font-extrabold text-orange-600 transition hover:bg-orange-600 hover:text-white"
                            >
                              + ADD
                            </button>
                          ) : (
                            <div className="flex items-center gap-2.5 rounded-xl bg-orange-600 px-2.5 py-1.5 text-white shadow-xs">
                              <button onClick={() => updateCartQty(singleKey, -1)}>
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="min-w-4 text-center text-xs font-extrabold">
                                {singleQty}
                              </span>
                              <button onClick={() => updateCartQty(singleKey, 1)}>
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="space-y-4">
            {!sessionDetails ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <UtensilsCrossed className="mx-auto mb-3 h-10 w-10 text-slate-300" />
                <p className="text-sm font-bold text-slate-600">No active orders yet</p>
                <p className="mt-1 text-xs text-slate-400">
                  Browse the menu and add dishes to place your first order.
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-slate-500">
                        {sessionDetails.session.tableLabel} • {sessionDetails.session.customerName}
                      </div>
                      <div className="mt-1 text-2xl font-extrabold text-slate-900">
                        {currency} {sessionDetails.session.grandTotal.toFixed(2)}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <PaymentStatusBadge status={sessionDetails.session.paymentStatus} />
                      <span className="rounded-full bg-slate-100 px-3 py-0.5 text-[11px] font-bold text-slate-700">
                        {sessionDetails.session.paymentMethod === 'COUNTER'
                          ? 'Pay at Counter'
                          : sessionDetails.session.paymentMethod === 'CASH'
                            ? 'Cash Payment'
                            : 'Online (QR / WhatsApp)'}
                      </span>
                    </div>
                  </div>

                  {paymentQrUrl && (
                    <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 text-center">
                      <p className="mb-3 flex items-center justify-center gap-1.5 text-sm font-extrabold text-emerald-900">
                        <Sparkles className="h-4 w-4 text-emerald-600" />
                        Scan QR to Pay (Also sent on WhatsApp)
                      </p>
                      <img
                        src={paymentQrUrl}
                        alt="Payment QR"
                        className="mx-auto h-48 w-48 rounded-2xl bg-white p-2 shadow-sm"
                      />
                      {sessionDetails.session.upiId && (
                        <p className="mt-3 text-xs font-bold text-emerald-800">
                          UPI ID: {sessionDetails.session.upiId}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {sessionDetails.orders.map((order) => {
                  const activeStep = getStepIndex(order.status);
                  return (
                    <div
                      key={order.id}
                      className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs"
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <div>
                          <div className="font-extrabold text-slate-900">{order.orderCode}</div>
                          <div className="text-xs text-slate-500">
                            {new Date(order.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>
                        <OrderStatusBadge status={order.status} />
                      </div>

                      {activeStep >= 0 && (
                        <div className="my-4 grid grid-cols-4 gap-1.5">
                          {steps.map((label, idx) => {
                            const done = idx <= activeStep;
                            return (
                              <div key={label} className="text-center">
                                <div
                                  className={`h-1.5 rounded-full transition-all ${
                                    done ? 'bg-orange-500' : 'bg-slate-200'
                                  }`}
                                />
                                <div
                                  className={`mt-1 text-[10px] font-bold ${
                                    done ? 'text-orange-700' : 'text-slate-400'
                                  }`}
                                >
                                  {label}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <ul className="mt-3 space-y-1.5 text-sm">
                        {order.items.map((item) => (
                          <li key={item.id} className="flex justify-between text-slate-700">
                            <span className="font-medium">
                              {item.itemName} ×{item.quantity}
                            </span>
                            <span className="font-bold text-slate-900">
                              {currency} {((item.unitPrice ?? 0) * item.quantity).toFixed(2)}
                            </span>
                          </li>
                        ))}
                      </ul>

                      <div className="mt-3 flex justify-between border-t border-slate-100 pt-2.5 text-xs font-extrabold text-slate-900">
                        <span>Order Total (incl. tax)</span>
                        <span>
                          {currency} {order.totalAmount.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        )}
      </main>

      {totalCartCount > 0 && !cartOpen && (
        <div className="fixed bottom-4 left-0 right-0 z-30 mx-auto max-w-2xl px-4">
          <button
            onClick={() => setCartOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-gradient-to-r from-orange-600 to-amber-500 px-5 py-4 text-white shadow-xl shadow-orange-600/30 transition hover:from-orange-700 hover:to-amber-600"
          >
            <span className="flex items-center gap-2.5 text-sm font-extrabold">
              <ShoppingBag className="h-5 w-5" />
              {totalCartCount} item(s) • {currency} {cartTotal.toFixed(2)}
            </span>
            <span className="text-sm font-extrabold">Proceed to Order →</span>
          </button>
        </div>
      )}

      {cartOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3.5">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
                <Receipt className="h-5 w-5 text-orange-600" />
                Confirm Order ({menuData.table.label})
              </h2>
              <button
                onClick={() => setCartOpen(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 space-y-2.5">
              {cartItems.map(({ cartKey, item, variantLabel, unitPrice, qty }) => (
                <div key={cartKey} className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-slate-800">
                    {item.name}
                    {variantLabel ? (
                      <span className="ml-1.5 rounded bg-stone-100 px-1.5 py-0.5 text-xs font-bold text-slate-600">
                        {variantLabel}
                      </span>
                    ) : null}
                  </span>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-2 py-1">
                      <button onClick={() => updateCartQty(cartKey, -1)}>
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-4 text-center text-xs font-extrabold">{qty}</span>
                      <button onClick={() => updateCartQty(cartKey, 1)}>
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="w-20 text-right font-bold text-slate-900">
                      {currency} {(unitPrice * qty).toFixed(2)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="mb-4 space-y-1.5 rounded-2xl bg-stone-50 p-3.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-semibold">
                  {currency} {cartSubtotal.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax ({menuData.restaurant.taxPercent}%)</span>
                <span className="font-semibold">
                  {currency} {cartTax.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-slate-900">
                <span>Grand Total</span>
                <span>
                  {currency} {cartTotal.toFixed(2)}
                </span>
              </div>
            </div>

            <form onSubmit={handlePlaceOrder} className="space-y-3.5">
              <div className="rounded-2xl border border-orange-200/80 bg-orange-50/70 p-3.5">
                <p className="mb-2.5 text-xs font-bold text-orange-950">
                  Your Name &amp; WhatsApp Number (for bill &amp; payment QR — no account needed)
                </p>
                <div className="space-y-2.5">
                  <input
                    required
                    minLength={2}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Your Full Name *"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                  />
                  <input
                    required
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="WhatsApp Number (e.g. 9876543210) *"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-bold text-slate-700">
                  Select Payment Method *
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('ONLINE')}
                    className={`rounded-2xl border p-3 text-left transition ${
                      paymentMethod === 'ONLINE'
                        ? 'border-orange-600 bg-orange-50 ring-1 ring-orange-600'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <Smartphone className="mb-1 h-4 w-4 text-blue-600" />
                    <div className="text-xs font-extrabold text-slate-900">Online</div>
                    <div className="text-[10px] text-slate-500">QR / UPI</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('COUNTER')}
                    className={`rounded-2xl border p-3 text-left transition ${
                      paymentMethod === 'COUNTER'
                        ? 'border-orange-600 bg-orange-50 ring-1 ring-orange-600'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <CreditCard className="mb-1 h-4 w-4 text-slate-700" />
                    <div className="text-xs font-extrabold text-slate-900">Counter</div>
                    <div className="text-[10px] text-slate-500">Billing desk</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CASH')}
                    className={`rounded-2xl border p-3 text-left transition ${
                      paymentMethod === 'CASH'
                        ? 'border-orange-600 bg-orange-50 ring-1 ring-orange-600'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <Banknote className="mb-1 h-4 w-4 text-emerald-600" />
                    <div className="text-xs font-extrabold text-slate-900">Cash</div>
                    <div className="text-[10px] text-slate-500">Pay in cash</div>
                  </button>
                </div>
              </div>

              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Kitchen notes (optional, e.g. less spicy)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              />

              <button
                type="submit"
                disabled={placingOrder}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-600 to-amber-500 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-orange-600/25 transition hover:from-orange-700 hover:to-amber-600 disabled:opacity-60"
              >
                {placingOrder && <Spinner />}
                {placingOrder
                  ? 'Sending Order to Kitchen...'
                  : `Place Order • ${currency} ${cartTotal.toFixed(2)}`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
