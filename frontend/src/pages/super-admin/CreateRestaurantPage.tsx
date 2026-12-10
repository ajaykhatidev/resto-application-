import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { RestaurantForm, RestaurantFormValues } from '../../components/RestaurantForm';
import { apiRequest } from '../../lib/api';

const INITIAL_FORM: RestaurantFormValues = {
  name: '',
  address: '',
  phone: '',
  taxPercent: '5',
  paymentDelayMinutes: '5',
  adminName: '',
  adminEmail: '',
  adminPassword: '',
};

export function CreateRestaurantPage() {
  const [form, setForm] = useState<RestaurantFormValues>(INITIAL_FORM);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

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
      setForm(INITIAL_FORM);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed creating restaurant');
    } finally {
      setCreating(false);
    }
  };

  return (
    <AppShell
      title="Create Restaurant"
      subtitle="Set up a new restaurant profile, billing defaults, and Restro Admin credentials"
    >
      {error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}
      {success && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {success}
          </span>
          <Link
            to="/super-admin"
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
          >
            View Restaurants <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      <RestaurantForm
        mode="create"
        values={form}
        onChange={setForm}
        onSubmit={handleCreate}
        submitting={creating}
      />
    </AppShell>
  );
}
