import React, { useEffect, useState } from 'react';
import { ChefHat, Plus, Power, UserCheck } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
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
      subtitle="Create login IDs for Kitchen display and Waiters who serve and complete orders"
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
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-1">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
            <Plus className="h-4 w-4 text-orange-600" />
            Create Staff ID
          </h2>

          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Role *</label>
              <select
                value={form.role}
                onChange={(e) =>
                  setForm({ ...form, role: e.target.value as 'KITCHEN' | 'WAITER' })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="WAITER">Waiter (Serve & Mark Completed)</option>
                <option value="KITCHEN">Kitchen (KOT Processing & Ready)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Full Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Rahul Kumar"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Login Email *</label>
              <input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="waiter1@spicevilla.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Password *</label>
              <input
                required
                type="password"
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Min 6 characters"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={creating}
              className="w-full rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              {creating ? 'Creating...' : 'Create Staff Account'}
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <h2 className="mb-4 text-base font-bold text-slate-900">
            Staff Accounts ({staff.length})
          </h2>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading staff...</p>
          ) : staff.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              No Kitchen or Waiter IDs created yet.
            </p>
          ) : (
            <div className="space-y-3">
              {staff.map((member) => (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                        member.role === 'KITCHEN'
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-purple-100 text-purple-700'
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
                        <span className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          {member.role}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">{member.email}</p>
                    </div>
                  </div>

                  <button
                    onClick={() => toggleStatus(member)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      member.isActive
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-rose-200 bg-rose-50 text-rose-700'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {member.isActive ? 'Active' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
