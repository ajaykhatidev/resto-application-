import React, { useEffect, useState } from 'react';
import { CheckCircle2, QrCode, Save, Upload } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { PageLoader, Spinner } from '../../components/Loader';
import { apiRequest, getAssetUrl } from '../../lib/api';
import { RestaurantSettings } from '../../types';

export function RestroSettingsPage() {
  const [settings, setSettings] = useState<RestaurantSettings | null>(null);
  const [form, setForm] = useState({
    name: '',
    address: '',
    phone: '',
    upiId: '',
    paymentDelayMinutes: '5',
    taxPercent: '5',
    currency: 'INR',
  });
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadSettings = async () => {
    try {
      const data = await apiRequest<{ restaurant: RestaurantSettings }>('/restro/settings');
      setSettings(data.restaurant);
      setForm({
        name: data.restaurant.name,
        address: data.restaurant.address || '',
        phone: data.restaurant.phone || '',
        upiId: data.restaurant.upiId || '',
        paymentDelayMinutes: String(data.restaurant.paymentDelayMinutes),
        taxPercent: String(data.restaurant.taxPercent),
        currency: data.restaurant.currency,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed loading settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await apiRequest('/restro/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name,
          address: form.address || null,
          phone: form.phone || null,
          upiId: form.upiId || null,
          paymentDelayMinutes: Number(form.paymentDelayMinutes),
          taxPercent: Number(form.taxPercent),
          currency: form.currency,
        }),
      });
      setSuccess('Settings saved successfully.');
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed saving settings');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrFile) return;
    setUploadingQr(true);
    setError('');
    setSuccess('');
    try {
      const formData = new FormData();
      formData.append('qr', qrFile);
      await apiRequest('/restro/settings/payment-qr', {
        method: 'POST',
        body: formData,
      });
      setQrFile(null);
      setSuccess('Payment QR uploaded successfully.');
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed uploading Payment QR');
    } finally {
      setUploadingQr(false);
    }
  };

  const currentQrUrl = getAssetUrl(settings?.paymentQrUrl);

  return (
    <AppShell
      title="Payment QR & WhatsApp Settings"
      subtitle="Upload your UPI Payment QR code and configure the automated WhatsApp delay timer"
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

      {loading ? (
        <PageLoader label="Loading settings..." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleSave}
            className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
          >
            <h2 className="text-lg font-extrabold text-slate-900">Restaurant &amp; Billing Config</h2>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Restaurant Name
              </label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Phone</label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Currency</label>
                <input
                  value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Address</label>
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  WhatsApp Delay (Mins after Served)
                </label>
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={form.paymentDelayMinutes}
                  onChange={(e) => setForm({ ...form, paymentDelayMinutes: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Tax %</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={form.taxPercent}
                  onChange={(e) => setForm({ ...form, taxPercent: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                UPI ID (included in WhatsApp payment message)
              </label>
              <input
                value={form.upiId}
                onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                placeholder="spicevilla@okaxis"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:from-orange-700 hover:to-amber-600 disabled:opacity-60"
            >
              {saving ? <Spinner /> : <Save className="h-4 w-4" />}
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <h2 className="mb-2 flex items-center gap-2 text-lg font-extrabold text-slate-900">
              <QrCode className="h-5 w-5 text-orange-600" />
              Payment QR Image
            </h2>
            <p className="mb-4 text-xs leading-relaxed text-slate-500">
              Automatically sent to Online-paying customers on WhatsApp{' '}
              <span className="font-bold text-slate-700">{form.paymentDelayMinutes} minute(s)</span>{' '}
              after their food is served (or anytime via the manual button on the dashboard).
            </p>

            {currentQrUrl ? (
              <div className="mb-4 flex justify-center rounded-2xl border border-slate-200 bg-stone-50 p-5">
                <img
                  src={currentQrUrl}
                  alt="Restaurant Payment QR"
                  className="h-56 w-56 rounded-xl bg-white object-contain p-2 shadow-2xs"
                />
              </div>
            ) : (
              <div className="mb-4 rounded-2xl border border-dashed border-slate-300 bg-stone-50 p-12 text-center text-xs text-slate-500">
                No Payment QR uploaded yet. Upload your GPay / PhonePe / Paytm QR image below.
              </div>
            )}

            <form onSubmit={handleUploadQr} className="space-y-3">
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setQrFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-600"
              />
              <button
                type="submit"
                disabled={!qrFile || uploadingQr}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {uploadingQr ? <Spinner /> : <Upload className="h-4 w-4" />}
                {uploadingQr ? 'Uploading...' : 'Upload Payment QR'}
              </button>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
