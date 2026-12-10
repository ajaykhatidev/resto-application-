import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Percent,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Spinner } from './Loader';

export interface RestaurantFormValues {
  name: string;
  address: string;
  phone: string;
  taxPercent: string;
  paymentDelayMinutes: string;
  adminName: string;
  adminEmail: string;
  adminPassword: string;
}

export function RestaurantForm({
  mode,
  values,
  onChange,
  onSubmit,
  submitting,
  hasAdmin = true,
}: {
  mode: 'create' | 'edit';
  values: RestaurantFormValues;
  onChange: (next: RestaurantFormValues) => void;
  onSubmit: (e: React.FormEvent) => void;
  submitting: boolean;
  hasAdmin?: boolean;
}) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Card: Restaurant Information */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-7">
          <div className="mb-5 flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                1. Restaurant Information
              </h2>
              <p className="text-xs text-slate-500">
                Basic business details and default billing settings
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Restaurant Name <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    required
                    value={values.name}
                    onChange={(e) => onChange({ ...values, name: e.target.value })}
                    placeholder="e.g. Spice Villa"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-3.5 text-sm transition focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-orange-500/10"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Contact Phone
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    value={values.phone}
                    onChange={(e) => onChange({ ...values, phone: e.target.value })}
                    placeholder="e.g. 9876543210"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-3.5 text-sm transition focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-orange-500/10"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                Restaurant Address
              </label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <textarea
                  rows={2}
                  value={values.address}
                  onChange={(e) => onChange({ ...values, address: e.target.value })}
                  placeholder="Street, Area, City"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-3.5 text-sm transition focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-orange-500/10"
                />
              </div>
            </div>

            <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Default Tax (%)
                </label>
                <div className="relative">
                  <Percent className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.5"
                    value={values.taxPercent}
                    onChange={(e) => onChange({ ...values, taxPercent: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-3.5 text-sm transition focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-orange-500/10"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Applied on customer order subtotal
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  WhatsApp Payment Delay (mins)
                </label>
                <div className="relative">
                  <Clock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={values.paymentDelayMinutes}
                    onChange={(e) =>
                      onChange({ ...values, paymentDelayMinutes: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-3.5 text-sm transition focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-orange-500/10"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Minutes after serving before sending QR
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Card: Restro Admin Credentials */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-5">
          {hasAdmin ? (
            <div>
              <div className="mb-5 flex items-center gap-3 border-b border-slate-100 pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    2. Restro Admin Account
                  </h2>
                  <p className="text-xs text-slate-500">
                    Owner login for menu, tables &amp; billing
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Admin Full Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input
                      required
                      value={values.adminName}
                      onChange={(e) => onChange({ ...values, adminName: e.target.value })}
                      placeholder="e.g. Rajesh Sharma"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-3.5 text-sm transition focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-orange-500/10"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Admin Email <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input
                      required
                      type="email"
                      value={values.adminEmail}
                      onChange={(e) => onChange({ ...values, adminEmail: e.target.value })}
                      placeholder="admin@spicevilla.com"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-3.5 text-sm transition focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-orange-500/10"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    {mode === 'create' ? (
                      <>
                        Initial Password <span className="text-rose-500">*</span>
                      </>
                    ) : (
                      'New Password (optional)'
                    )}
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input
                      required={mode === 'create'}
                      type={showPassword ? 'text' : 'password'}
                      minLength={6}
                      value={values.adminPassword}
                      onChange={(e) =>
                        onChange({ ...values, adminPassword: e.target.value })
                      }
                      placeholder={
                        mode === 'create'
                          ? 'Minimum 6 characters'
                          : 'Leave blank to keep current'
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-10 text-sm transition focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-orange-500/10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-2.5 rounded-lg p-1 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {mode === 'create'
                      ? 'Restro Admin uses these credentials to sign in'
                      : 'Only fill if you want to reset the admin password'}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-slate-500">
              No primary Restro Admin attached to this restaurant.
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5">
            <Link
              to="/super-admin"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-600/20 transition hover:from-orange-700 hover:to-amber-600 disabled:opacity-60 sm:flex-none"
            >
              {submitting && <Spinner />}
              {submitting
                ? mode === 'create'
                  ? 'Creating...'
                  : 'Saving...'
                : mode === 'create'
                  ? 'Create Restaurant'
                  : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
