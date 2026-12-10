import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '../../components/AppShell';
import { PageLoader } from '../../components/Loader';
import { RestaurantForm, RestaurantFormValues } from '../../components/RestaurantForm';
import { apiRequest } from '../../lib/api';
import { RestaurantSummary } from '../../types';

function toFormValues(r: RestaurantSummary): RestaurantFormValues {
  const primaryAdmin = r.admins[0];
  return {
    name: r.name,
    address: r.address || '',
    phone: r.phone || '',
    taxPercent: String(r.taxPercent),
    paymentDelayMinutes: String(r.paymentDelayMinutes),
    adminName: primaryAdmin?.name || '',
    adminEmail: primaryAdmin?.email || '',
    adminPassword: '',
  };
}

export function EditRestaurantPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const stateRestaurant = (location.state as { restaurant?: RestaurantSummary } | null)
    ?.restaurant;

  const [restaurant, setRestaurant] = useState<RestaurantSummary | null>(
    stateRestaurant ?? null
  );
  const [form, setForm] = useState<RestaurantFormValues>(
    stateRestaurant
      ? toFormValues(stateRestaurant)
      : {
          name: '',
          address: '',
          phone: '',
          taxPercent: '5',
          paymentDelayMinutes: '5',
          adminName: '',
          adminEmail: '',
          adminPassword: '',
        }
  );
  const [loading, setLoading] = useState(!stateRestaurant);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (stateRestaurant) return;
    const loadRestaurant = async () => {
      try {
        const data = await apiRequest<{ restaurant: RestaurantSummary }>(
          `/admin/restaurants/${id}`
        );
        setRestaurant(data.restaurant);
        setForm(toFormValues(data.restaurant));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed loading restaurant');
      } finally {
        setLoading(false);
      }
    };
    void loadRestaurant();
  }, [id, stateRestaurant]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant) return;
    setSaving(true);
    setError('');
    const primaryAdminId = restaurant.admins[0]?.id;

    try {
      await apiRequest(`/admin/restaurants/${restaurant.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name,
          phone: form.phone || null,
          address: form.address || null,
          taxPercent: Number(form.taxPercent),
          paymentDelayMinutes: Number(form.paymentDelayMinutes),
          adminId: primaryAdminId || undefined,
          adminName: primaryAdminId ? form.adminName : undefined,
          adminEmail: primaryAdminId ? form.adminEmail : undefined,
          adminPassword: primaryAdminId && form.adminPassword ? form.adminPassword : undefined,
        }),
      });
      navigate('/super-admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating restaurant');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title={restaurant ? `Edit Restaurant — ${restaurant.name}` : 'Edit Restaurant'}
      subtitle="Update restaurant profile, billing defaults, or admin credentials"
    >
      {error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <PageLoader label="Loading restaurant details..." />
      ) : !restaurant ? (
        <div className="rounded-2xl border border-rose-200 bg-white p-10 text-center text-sm font-semibold text-rose-700">
          Restaurant not found.
        </div>
      ) : (
        <RestaurantForm
          mode="edit"
          values={form}
          onChange={setForm}
          onSubmit={handleSave}
          submitting={saving}
          hasAdmin={restaurant.admins.length > 0}
        />
      )}
    </AppShell>
  );
}
