import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '../../components/AppShell';
import { PageLoader, Spinner } from '../../components/Loader';
import { apiRequest } from '../../lib/api';
import { StaffMember } from '../../types';

export function EditStaffPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const stateMember = (location.state as { member?: StaffMember } | null)?.member;

  const [member, setMember] = useState<StaffMember | null>(stateMember ?? null);
  const [form, setForm] = useState({
    name: stateMember?.name || '',
    email: stateMember?.email || '',
    role: (stateMember?.role || 'WAITER') as 'KITCHEN' | 'WAITER',
    password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(!stateMember);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (stateMember) return;
    const loadMember = async () => {
      try {
        const data = await apiRequest<{ staff: StaffMember }>(`/restro/staff/${id}`);
        setMember(data.staff);
        setForm({
          name: data.staff.name,
          email: data.staff.email,
          role: data.staff.role,
          password: '',
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed loading staff account');
      } finally {
        setLoading(false);
      }
    };
    void loadMember();
  }, [id, stateMember]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiRequest(`/restro/staff/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          role: form.role,
          password: form.password || undefined,
        }),
      });
      toast.success(`Updated ${form.name}'s account`);
      navigate('/restro/staff', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating staff account');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title={member ? `Edit Staff — ${member.name}` : 'Edit Staff Account'}
      subtitle="Update staff name, email, role, or reset login password"
    >
      {error && (
        <div className="mb-5 max-w-xl rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <PageLoader label="Loading staff details..." />
      ) : !member ? (
        <div className="rounded-2xl border border-rose-200 bg-white p-10 text-center text-sm font-semibold text-rose-700">
          Staff member not found.
        </div>
      ) : (
        <div className="max-w-xl rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Role *</label>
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
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Full Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                Login Email *
              </label>
              <input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                New Password (optional — leave blank to keep current)
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Leave blank to keep existing password"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-3.5 pr-10 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-2.5 rounded-lg p-1 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
              <Link
                to="/restro/staff"
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:from-orange-700 hover:to-amber-600 disabled:opacity-60"
              >
                {saving && <Spinner />}
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
