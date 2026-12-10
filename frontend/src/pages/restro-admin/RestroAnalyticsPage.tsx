import { useEffect, useState } from 'react';
import { Banknote, CreditCard, Download, Filter, Smartphone, TrendingUp } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { PaymentStatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { PaymentMethod, PaymentStatus, TableSessionStatus } from '../../types';

interface MethodBucket {
  amount: number;
  paidAmount: number;
  unpaidAmount: number;
  sessionCount: number;
  orderCount: number;
}

interface AnalyticsResponse {
  summary: {
    totalRevenue: number;
    paidRevenue: number;
    unpaidRevenue: number;
    filteredRevenue: number;
    totalSessions: number;
    filteredSessions: number;
    totalOrders: number;
  };
  breakdown: Record<PaymentMethod, MethodBucket>;
  daily: Array<{
    date: string;
    online: number;
    cash: number;
    counter: number;
    total: number;
    sessions: number;
  }>;
  transactions: Array<{
    id: string;
    tableLabel: string;
    customerName: string;
    customerPhone: string;
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    status: TableSessionStatus;
    orderCount: number;
    totalAmount: number;
    createdAt: string;
    paidAt: string | null;
  }>;
}

function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function RestroAnalyticsPage() {
  const { user } = useAuth();
  const currency = user?.restaurant?.currency || 'INR';

  const today = toLocalDateStr(new Date());
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [paymentMethod, setPaymentMethod] = useState<'ALL' | PaymentMethod>('ALL');
  const [paymentStatus, setPaymentStatus] = useState<'ALL' | PaymentStatus>('ALL');

  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      params.set('paymentMethod', paymentMethod);
      params.set('paymentStatus', paymentStatus);

      const res = await apiRequest<AnalyticsResponse>(`/restro/analytics?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed loading analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAnalytics();
  }, [fromDate, toDate, paymentMethod, paymentStatus]);

  const applyPreset = (preset: 'today' | '7d' | '30d' | 'all') => {
    const now = new Date();
    const end = toLocalDateStr(now);
    if (preset === 'today') {
      setFromDate(end);
      setToDate(end);
    } else if (preset === '7d') {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      setFromDate(toLocalDateStr(start));
      setToDate(end);
    } else if (preset === '30d') {
      const start = new Date(now);
      start.setDate(start.getDate() - 29);
      setFromDate(toLocalDateStr(start));
      setToDate(end);
    } else {
      setFromDate('');
      setToDate('');
    }
  };

  const exportCsv = () => {
    if (!data || data.transactions.length === 0) return;
    const headers = [
      'Date',
      'Table',
      'Customer',
      'Phone',
      'Payment Method',
      'Payment Status',
      'Orders',
      `Amount (${currency})`,
    ];
    const rows = data.transactions.map((t) => [
      new Date(t.createdAt).toLocaleString(),
      t.tableLabel,
      t.customerName,
      `+${t.customerPhone}`,
      t.paymentMethod,
      t.paymentStatus,
      String(t.orderCount),
      t.totalAmount.toFixed(2),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `restro-analytics-${fromDate || 'all'}-to-${toDate || 'all'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const totalRev = data?.summary.totalRevenue || 0;
  const sharePercent = (val: number) =>
    totalRev > 0 ? `${((val / totalRev) * 100).toFixed(1)}%` : '0%';

  return (
    <AppShell
      title="Revenue & Payment Analytics"
      subtitle="Compare Online (QR/UPI), Cash, and Counter sales with date and payment status filters"
    >
      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Filters Bar */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Filter className="h-4 w-4 text-orange-600" />
            Filters
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => applyPreset('today')}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Today
            </button>
            <button
              onClick={() => applyPreset('7d')}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Last 7 Days
            </button>
            <button
              onClick={() => applyPreset('30d')}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Last 30 Days
            </button>
            <button
              onClick={() => applyPreset('all')}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              All Time
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Payment Method
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as 'ALL' | PaymentMethod)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="ALL">All Methods (Online + Cash + Counter)</option>
              <option value="ONLINE">Online (QR / UPI)</option>
              <option value="CASH">Cash</option>
              <option value="COUNTER">Counter</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Payment Status
            </label>
            <select
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value as 'ALL' | PaymentStatus)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="ALL">All (Paid + Unpaid)</option>
              <option value="PAID">Paid Only</option>
              <option value="UNPAID">Unpaid / Pending Only</option>
            </select>
          </div>
        </div>
      </div>

      {loading || !data ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading analytics...
        </div>
      ) : (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Total Revenue
                </span>
                <TrendingUp className="h-4 w-4 text-orange-600" />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-slate-900">
                {currency} {data.summary.totalRevenue.toFixed(2)}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Paid: {currency} {data.summary.paidRevenue.toFixed(2)} • Unpaid: {currency}{' '}
                {data.summary.unpaidRevenue.toFixed(2)}
              </p>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                  Online (QR / UPI)
                </span>
                <Smartphone className="h-4 w-4 text-blue-600" />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-slate-900">
                {currency} {data.breakdown.ONLINE.amount.toFixed(2)}
              </div>
              <p className="mt-1 text-xs text-slate-600">
                {sharePercent(data.breakdown.ONLINE.amount)} share •{' '}
                {data.breakdown.ONLINE.sessionCount} table(s)
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                  Cash
                </span>
                <Banknote className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-slate-900">
                {currency} {data.breakdown.CASH.amount.toFixed(2)}
              </div>
              <p className="mt-1 text-xs text-slate-600">
                {sharePercent(data.breakdown.CASH.amount)} share •{' '}
                {data.breakdown.CASH.sessionCount} table(s)
              </p>
            </div>

            <div className="rounded-xl border border-slate-300 bg-slate-100/70 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Counter
                </span>
                <CreditCard className="h-4 w-4 text-slate-700" />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-slate-900">
                {currency} {data.breakdown.COUNTER.amount.toFixed(2)}
              </div>
              <p className="mt-1 text-xs text-slate-600">
                {sharePercent(data.breakdown.COUNTER.amount)} share •{' '}
                {data.breakdown.COUNTER.sessionCount} table(s)
              </p>
            </div>
          </div>

          {/* Visual Split Bar */}
          {totalRev > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-2 flex items-center justify-between text-sm font-bold text-slate-900">
                <span>Payment Mode Split</span>
                <span className="text-xs font-medium text-slate-500">
                  {data.summary.totalSessions} table sessions • {data.summary.totalOrders} orders
                </span>
              </div>
              <div className="flex h-4 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  style={{ width: sharePercent(data.breakdown.ONLINE.amount) }}
                  className="bg-blue-600 transition-all"
                  title={`Online: ${currency} ${data.breakdown.ONLINE.amount.toFixed(2)}`}
                />
                <div
                  style={{ width: sharePercent(data.breakdown.CASH.amount) }}
                  className="bg-emerald-600 transition-all"
                  title={`Cash: ${currency} ${data.breakdown.CASH.amount.toFixed(2)}`}
                />
                <div
                  style={{ width: sharePercent(data.breakdown.COUNTER.amount) }}
                  className="bg-slate-600 transition-all"
                  title={`Counter: ${currency} ${data.breakdown.COUNTER.amount.toFixed(2)}`}
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-4 text-xs font-medium text-slate-600">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
                  Online ({sharePercent(data.breakdown.ONLINE.amount)})
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
                  Cash ({sharePercent(data.breakdown.CASH.amount)})
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-600" />
                  Counter ({sharePercent(data.breakdown.COUNTER.amount)})
                </span>
              </div>
            </div>
          )}

          {/* Daily Breakdown */}
          {data.daily.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 text-base font-bold text-slate-900">Day-wise Summary</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                      <th className="py-2 pr-4">Date</th>
                      <th className="py-2 pr-4">Tables</th>
                      <th className="py-2 pr-4 text-blue-700">Online</th>
                      <th className="py-2 pr-4 text-emerald-700">Cash</th>
                      <th className="py-2 pr-4 text-slate-700">Counter</th>
                      <th className="py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.daily.map((day) => (
                      <tr key={day.date}>
                        <td className="py-2.5 pr-4 font-medium text-slate-900">{day.date}</td>
                        <td className="py-2.5 pr-4 text-slate-600">{day.sessions}</td>
                        <td className="py-2.5 pr-4 font-medium text-blue-700">
                          {currency} {day.online.toFixed(2)}
                        </td>
                        <td className="py-2.5 pr-4 font-medium text-emerald-700">
                          {currency} {day.cash.toFixed(2)}
                        </td>
                        <td className="py-2.5 pr-4 font-medium text-slate-700">
                          {currency} {day.counter.toFixed(2)}
                        </td>
                        <td className="py-2.5 text-right font-bold text-slate-900">
                          {currency} {day.total.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Filtered Transactions Table */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Filtered Bills ({data.transactions.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Filtered Total:{' '}
                  <span className="font-bold text-slate-900">
                    {currency} {data.summary.filteredRevenue.toFixed(2)}
                  </span>
                </p>
              </div>
              <button
                onClick={exportCsv}
                disabled={data.transactions.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>

            {data.transactions.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-400">
                No matching bills found for the selected filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                      <th className="py-2 pr-4">Date & Time</th>
                      <th className="py-2 pr-4">Table</th>
                      <th className="py-2 pr-4">Customer</th>
                      <th className="py-2 pr-4">Method</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2 pr-4">Orders</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2.5 pr-4 text-xs text-slate-600">
                          {new Date(tx.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-4 font-semibold text-slate-900">
                          {tx.tableLabel}
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-slate-700">
                          <div className="font-medium text-slate-900">{tx.customerName}</div>
                          <div className="text-slate-500">+{tx.customerPhone}</div>
                        </td>
                        <td className="py-2.5 pr-4">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              tx.paymentMethod === 'ONLINE'
                                ? 'bg-blue-100 text-blue-800'
                                : tx.paymentMethod === 'CASH'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-200 text-slate-800'
                            }`}
                          >
                            {tx.paymentMethod === 'ONLINE'
                              ? 'Online'
                              : tx.paymentMethod === 'CASH'
                                ? 'Cash'
                                : 'Counter'}
                          </span>
                        </td>
                        <td className="py-2.5 pr-4">
                          <PaymentStatusBadge status={tx.paymentStatus} />
                        </td>
                        <td className="py-2.5 pr-4 text-slate-600">{tx.orderCount}</td>
                        <td className="py-2.5 text-right font-bold text-slate-900">
                          {currency} {tx.totalAmount.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
