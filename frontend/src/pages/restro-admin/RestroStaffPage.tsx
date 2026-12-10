import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChefHat, Pencil, Plus, Power, UserCheck } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { PageLoader, Spinner } from '../../components/Loader';
import { apiRequest } from '../../lib/api';
import { StaffMember } from '../../types';

export function RestroStaffPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'WAITER' as 'KITCHEN' | 'WAITER',
  });
  const [creating, setCreating] = useState(false);

  const loadStaff = async () => {
    try {
      const data = await apiRequest<{ staff: StaffMember[] }>('/restro/staff');
      setStaff(data.staff);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed loading staff');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStaff();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setCreating(true);
    try {
      await apiRequest('/restro/staff', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setSuccess(`Created ${form.role} account for ${form.name}.`);
      setForm({ name: '', email: '', password: '', role: 'WAITER' });
      await loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed creating staff account');
    } finally {
      setCreating(false);
    }
  };

  const toggleStatus = async (member: StaffMember) => {
    try {
      await apiRequest(`/restro/staff/${member.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !member.isActive }),
      });
      await loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating status');
    }
  };

  return (
    <AppShell
      title="Kitchen & Waiter Staff"
      subtitle="Provision login accounts for your Kitchen Display and Waiter service team"
    >
      {error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}
      {success && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {success}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-1">
          <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-slate-900">
            <Plus className="h-4 w-4 text-orange-600" />
            Create Staff Account
          </h2>

          <form onSubmit={handleCreate} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Role *</label>
              <select
                value={form.role}
                onChange={(e) =>
                  setForm({ ...form, role: e.target.value as 'KITCHEN' | 'WAITER' })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              >
                <option value="WAITER">Waiter (Serve &amp; Mark Completed)</option>
                <option value="KITCHEN">Kitchen (KOT Processing &amp; Ready)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Rahul Kumar"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Login Email *</label>
              <input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="waiter1@spicevilla.com"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Password *</label>
              <input
                required
                type="password"
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Min 6 characters"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:from-orange-700 hover:to-amber-600 disabled:opacity-60"
            >
              {creating && <Spinner />}
              {creating ? 'Creating...' : 'Create Staff Account'}
            </button>
          </form>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-2">
          <h2 className="mb-4 text-base font-extrabold text-slate-900">
            Staff Accounts ({staff.length})
          </h2>

          {loading ? (
            <PageLoader label="Loading staff..." />
          ) : staff.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">
              No Kitchen or Waiter IDs created yet.
            </p>
          ) : (
            <div className="space-y-3">
              {staff.map((member) => (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-stone-50/70 p-4"
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                        member.role === 'KITCHEN'
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-violet-100 text-violet-700'
                      }`}
                    >
                      {member.role === 'KITCHEN' ? (
                        <ChefHat className="h-5 w-5" />
                      ) : (
                        <UserCheck className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{member.name}</span>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200">
                          {member.role}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">{member.email}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      to={`/restro/staff/${member.id}/edit`}
                      state={{ member }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Link>
                    <button
                      onClick={() => toggleStatus(member)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
                        member.isActive
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      {member.isActive ? 'Active' : 'Disabled'}
                    </button>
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
