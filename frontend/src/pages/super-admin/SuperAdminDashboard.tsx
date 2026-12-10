import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, ClipboardList, Pencil, Plus, Power, QrCode, Users } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { PageLoader } from '../../components/Loader';
import { apiRequest } from '../../lib/api';
import { RestaurantSummary } from '../../types';

export function SuperAdminDashboard() {
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadRestaurants = async () => {
    try {
      const data = await apiRequest<{ restaurants: RestaurantSummary[] }>('/admin/restaurants');
      setRestaurants(data.restaurants);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed loading restaurants');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRestaurants();
  }, []);

  const toggleStatus = async (restaurant: RestaurantSummary) => {
    setError('');
    try {
      await apiRequest(`/admin/restaurants/${restaurant.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !restaurant.isActive }),
      });
      await loadRestaurants();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating status');
    }
  };

  return (
    <AppShell title="Restaurants">
      {error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold text-slate-900">
          Registered Restaurants ({restaurants.length})
        </h2>
        <Link
          to="/super-admin/create"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:from-orange-700 hover:to-amber-600"
        >
          <Plus className="h-4 w-4" />
          Create Restaurant
        </Link>
      </div>

      {loading ? (
        <PageLoader label="Loading restaurants..." />
      ) : restaurants.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Building2 className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-semibold text-slate-600">No restaurants created yet.</p>
          <Link
            to="/super-admin/create"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-700"
          >
            <Plus className="h-4 w-4" />
            Create First Restaurant
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {restaurants.map((restro) => (
            <div
              key={restro.id}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-md"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-900 to-slate-700 text-lg font-extrabold text-white">
                    {restro.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-extrabold text-slate-900">{restro.name}</h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          restro.isActive
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                            : 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'
                        }`}
                      >
                        {restro.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                        /{restro.slug}
                      </code>
                      {restro.address ? ` • ${restro.address}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    to={`/super-admin/restaurants/${restro.id}/edit`}
                    state={{ restaurant: restro }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Link>
                  <button
                    onClick={() => toggleStatus(restro)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      restro.isActive
                        ? 'border-rose-200 bg-rose-50/50 text-rose-700 hover:bg-rose-100'
                        : 'border-emerald-200 bg-emerald-50/50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {restro.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-stone-50 p-3.5 text-center">
                <div>
                  <div className="flex items-center justify-center gap-1 text-lg font-extrabold text-slate-900">
                    <QrCode className="h-4 w-4 text-slate-400" />
                    {restro.tableCount}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500">Tables</div>
                </div>
                <div>
                  <div className="flex items-center justify-center gap-1 text-lg font-extrabold text-slate-900">
                    <Users className="h-4 w-4 text-slate-400" />
                    {restro.staffCount}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500">Staff Users</div>
                </div>
                <div>
                  <div className="flex items-center justify-center gap-1 text-lg font-extrabold text-slate-900">
                    <ClipboardList className="h-4 w-4 text-slate-400" />
                    {restro.orderCount}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500">Total Orders</div>
                </div>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                <span className="font-bold text-slate-700">Admins:</span>
                {restro.admins.map((a) => (
                  <span
                    key={a.id}
                    className="rounded-lg bg-slate-100 px-2 py-0.5 font-medium text-slate-700"
                  >
                    {a.name} ({a.email})
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
