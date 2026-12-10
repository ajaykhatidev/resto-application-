import React, { useEffect, useState } from 'react';
import { Building2, Plus, Power } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { apiRequest } from '../../lib/api';
import { RestaurantSummary } from '../../types';

export function SuperAdminDashboard() {
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [form, setForm] = useState({
    name: '',
    address: '',
    phone: '',
    taxPercent: '5',
    paymentDelayMinutes: '5',
    adminName: '',
    adminEmail: '',
    adminPassword: '',
  });
  const [creating, setCreating] = useState(false);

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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setCreating(true);
    try {
      await apiRequest('/admin/restaurants', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name,
          address: form.address || undefined,
          phone: form.phone || undefined,
          taxPercent: Number(form.taxPercent),
          paymentDelayMinutes: Number(form.paymentDelayMinutes),
          adminName: form.adminName,
          adminEmail: form.adminEmail,
          adminPassword: form.adminPassword,
        }),
      });
      setSuccess(`Restaurant "${form.name}" & Restro Admin created successfully.`);
      setForm({
        name: '',
        address: '',
        phone: '',
        taxPercent: '5',
        paymentDelayMinutes: '5',
        adminName: '',
        adminEmail: '',
        adminPassword: '',
      });
      await loadRestaurants();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed creating restaurant');
    } finally {
      setCreating(false);
    }
  };

  const toggleStatus = async (restaurant: RestaurantSummary) => {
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
    <AppShell
      title="Administrator Console"
      subtitle="Create and manage restaurants along with their Restro Admin accounts"
    >
      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {success && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-1">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <Plus className="h-5 w-5 text-orange-600" />
            Create Restaurant
          </h2>
          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Restaurant Name *
              </label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Spice Villa"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Phone</label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="9876543210"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Tax %</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={form.taxPercent}
                  onChange={(e) => setForm({ ...form, taxPercent: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Address</label>
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="MG Road, Bengaluru"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                WhatsApp Payment Delay (minutes)
              </label>
              <input
                type="number"
                min={0}
                max={180}
                value={form.paymentDelayMinutes}
                onChange={(e) => setForm({ ...form, paymentDelayMinutes: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="border-t border-slate-100 pt-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Restro Admin Account
              </p>
              <div className="space-y-3">
                <input
                  required
                  value={form.adminName}
                  onChange={(e) => setForm({ ...form, adminName: e.target.value })}
                  placeholder="Admin Full Name *"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  type="email"
                  value={form.adminEmail}
                  onChange={(e) => setForm({ ...form, adminEmail: e.target.value })}
                  placeholder="admin@spicevilla.com *"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  type="password"
                  minLength={6}
                  value={form.adminPassword}
                  onChange={(e) => setForm({ ...form, adminPassword: e.target.value })}
                  placeholder="Initial Password (min 6 chars) *"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              {creating ? 'Creating...' : 'Create Restaurant'}
            </button>
          </form>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <Building2 className="h-5 w-5 text-orange-600" />
            Registered Restaurants ({restaurants.length})
          </h2>

          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading restaurants...
            </div>
          ) : restaurants.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No restaurants yet. Create your first restaurant on the left.
            </div>
          ) : (
            <div className="grid gap-4">
              {restaurants.map((restro) => (
                <div
                  key={restro.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-bold text-slate-900">{restro.name}</h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            restro.isActive
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {restro.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        Slug: <code className="rounded bg-slate-100 px-1">{restro.slug}</code>
                        {restro.address ? ` • ${restro.address}` : ''}
                      </p>
                    </div>

                    <button
                      onClick={() => toggleStatus(restro)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                        restro.isActive
                          ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                          : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      {restro.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-3 rounded-lg bg-slate-50 p-3 text-center">
                    <div>
                      <div className="text-lg font-bold text-slate-900">{restro.tableCount}</div>
                      <div className="text-xs text-slate-500">Tables</div>
                    </div>
                    <div>
                      <div className="text-lg font-bold text-slate-900">{restro.staffCount}</div>
                      <div className="text-xs text-slate-500">Users</div>
                    </div>
                    <div>
                      <div className="text-lg font-bold text-slate-900">{restro.orderCount}</div>
                      <div className="text-xs text-slate-500">Total Orders</div>
                    </div>
                  </div>

                  <div className="mt-3 text-xs text-slate-600">
                    <span className="font-semibold">Restro Admins:</span>{' '}
                    {restro.admins.map((a) => `${a.name} (${a.email})`).join(', ') || 'None'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
