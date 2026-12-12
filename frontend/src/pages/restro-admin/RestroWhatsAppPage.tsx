import { Fragment, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Clock, Search } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { PageLoader } from '../../components/Loader';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface VisitEntry {
  sessionId: string;
  visitedAt: string;
  tableLabel: string;
  customerName: string;
  orderCount: number;
  totalSpent: number;
  paymentMethod: string;
  paymentStatus: string;
  orderCodes: string[];
  itemsSummary: string[];
}

interface CustomerRecord {
  phone: string;
  name: string;
  visitCount: number;
  orderCount: number;
  totalSpent: number;
  firstVisitAt: string;
  lastVisitAt: string;
  latestSessionId: string;
  lastPaymentMethod: string;
  visits: VisitEntry[];
}

interface CustomersResponse {
  summary: {
    totalCustomers: number;
    repeatCustomers: number;
    totalVisits: number;
    whatsappProvider: 'mock' | 'meta';
  };
  customers: CustomerRecord[];
}

function formatPhoneDisplay(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return `+${digits}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function RestroWhatsAppPage() {
  const { user } = useAuth();
  const currency = user?.restaurant?.currency || 'INR';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState<CustomersResponse>({
    summary: {
      totalCustomers: 0,
      repeatCustomers: 0,
      totalVisits: 0,
      whatsappProvider: 'mock',
    },
    customers: [],
  });

  const [search, setSearch] = useState('');
  const [expandedPhone, setExpandedPhone] = useState<string | null>(null);

  const loadCustomers = async () => {
    try {
      const res = await apiRequest<CustomersResponse>('/restro/customers');
      setData(res);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed loading customer list');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCustomers();
  }, []);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.customers.filter((c) => {
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.phone.includes(q);
    });
  }, [data.customers, search]);

  return (
    <AppShell title="WhatsApp & Customers">
      {error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <PageLoader label="Loading customer visit history..." />
      ) : (
        <div className="space-y-6">
          {/* Customer List & Repeat Count */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <div className="mb-4">
              <div className="relative max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search customer name or phone..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-xs font-medium text-slate-800 focus:border-orange-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {filteredCustomers.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                No customers found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="pb-3 pr-3">Customer</th>
                      <th className="pb-3 pr-3">WhatsApp Number</th>
                      <th className="pb-3 pr-3">Repeat Count</th>
                      <th className="pb-3 pr-3">Orders &amp; Spend</th>
                      <th className="pb-3 pr-3">Last Visit</th>
                      <th className="pb-3 text-right">Visit History</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCustomers.map((c) => {
                      const isExpanded = expandedPhone === c.phone;
                      const badgeClass =
                        c.visitCount >= 5
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : c.visitCount >= 2
                            ? 'border-orange-200 bg-orange-50 text-orange-700'
                            : 'border-slate-200 bg-slate-50 text-slate-600';

                      return (
                        <Fragment key={c.phone}>
                          <tr
                            onClick={() => setExpandedPhone(isExpanded ? null : c.phone)}
                            className={`cursor-pointer transition hover:bg-stone-50/70 ${
                              isExpanded ? 'bg-stone-50/90' : ''
                            }`}
                          >
                            <td className="py-3 pr-3">
                              <div className="font-bold text-slate-900">{c.name}</div>
                            </td>
                            <td className="py-3 pr-3">
                              <span className="font-semibold text-slate-700">
                                {formatPhoneDisplay(c.phone)}
                              </span>
                            </td>
                            <td className="py-3 pr-3">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${badgeClass}`}
                              >
                                {c.visitCount} {c.visitCount === 1 ? 'Visit' : 'Visits'}
                                {c.visitCount >= 5 ? ' · VIP' : c.visitCount >= 2 ? ' · Repeat' : ''}
                              </span>
                            </td>
                            <td className="py-3 pr-3 text-slate-600">
                              <span className="font-semibold text-slate-900">
                                {currency} {c.totalSpent.toFixed(0)}
                              </span>{' '}
                              <span className="text-slate-400">
                                ({c.orderCount} {c.orderCount === 1 ? 'order' : 'orders'})
                              </span>
                            </td>
                            <td className="py-3 pr-3 text-slate-500">
                              {formatDate(c.lastVisitAt)}
                            </td>
                            <td className="py-3 text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedPhone(isExpanded ? null : c.phone);
                                }}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                                  isExpanded
                                    ? 'border-orange-200 bg-orange-50 text-orange-700'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <Clock className="h-3 w-3" />
                                History
                                {isExpanded ? (
                                  <ChevronUp className="h-3 w-3" />
                                ) : (
                                  <ChevronDown className="h-3 w-3" />
                                )}
                              </button>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-stone-50/60">
                              <td colSpan={6} className="px-4 py-4">
                                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                                    <div className="text-xs font-extrabold text-slate-900">
                                      Visit Timeline — {c.name} ({c.visits.length}{' '}
                                      {c.visits.length === 1 ? 'visit' : 'visits'})
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      First visit: {formatDateTime(c.firstVisitAt)}
                                    </div>
                                  </div>

                                  <div className="space-y-2.5">
                                    {c.visits.map((v, idx) => {
                                      const visitNum = c.visits.length - idx;
                                      return (
                                        <div
                                          key={v.sessionId}
                                          className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-100 bg-stone-50/70 px-3.5 py-2.5"
                                        >
                                          <div className="min-w-0 space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                              <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                                                Visit #{visitNum}
                                              </span>
                                              <span className="text-xs font-bold text-slate-900">
                                                {formatDateTime(v.visitedAt)}
                                              </span>
                                              <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                                {v.tableLabel}
                                              </span>
                                            </div>
                                            {v.itemsSummary.length > 0 && (
                                              <p className="text-[11px] text-slate-600">
                                                {v.itemsSummary.join(', ')}
                                              </p>
                                            )}
                                          </div>

                                          <div className="shrink-0 text-right">
                                            <div className="text-xs font-extrabold text-slate-900">
                                              {currency} {v.totalSpent.toFixed(0)}
                                            </div>
                                            <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[10px] font-bold uppercase">
                                              <span className="text-slate-500">{v.paymentMethod}</span>
                                              <span
                                                className={`rounded px-1.5 py-0.5 ${
                                                  v.paymentStatus === 'PAID'
                                                    ? 'bg-emerald-100 text-emerald-700'
                                                    : 'bg-amber-100 text-amber-800'
                                                }`}
                                              >
                                                {v.paymentStatus}
                                              </span>
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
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
