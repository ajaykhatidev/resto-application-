import React from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { Spinner } from './Loader';
import { VegIndicator } from './StatusBadge';
import { MenuCategory } from '../types';

export interface MenuVariantDraft {
  label: string;
  price: string;
}

export interface MenuItemFormValues {
  categoryId: string;
  name: string;
  description: string;
  pricingMode: 'single' | 'variants';
  price: string;
  variants: MenuVariantDraft[];
  isVeg: boolean;
  isAvailableToday: boolean;
}

export function MenuItemForm({
  mode,
  categories,
  currency,
  values,
  onChange,
  imageFile,
  onImageChange,
  existingImageUrl,
  onSubmit,
  submitting,
}: {
  mode: 'create' | 'edit';
  categories: MenuCategory[];
  currency: string;
  values: MenuItemFormValues;
  onChange: (next: MenuItemFormValues) => void;
  imageFile: File | null;
  onImageChange: (file: File | null) => void;
  existingImageUrl?: string | null;
  onSubmit: (e: React.FormEvent) => void;
  submitting: boolean;
}) {
  const updateVariant = (idx: number, field: keyof MenuVariantDraft, val: string) => {
    const next = values.variants.map((v, i) => (i === idx ? { ...v, [field]: val } : v));
    onChange({ ...values, variants: next });
  };

  const addVariant = () => {
    onChange({
      ...values,
      variants: [...values.variants, { label: '', price: '' }],
    });
  };

  const removeVariant = (idx: number) => {
    const next = values.variants.filter((_, i) => i !== idx);
    onChange({ ...values, variants: next });
  };

  const applyHalfFullPreset = () => {
    onChange({
      ...values,
      pricingMode: 'variants',
      variants: [
        { label: 'Half', price: values.variants[0]?.price || '' },
        { label: 'Full', price: values.variants[1]?.price || '' },
      ],
    });
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">
            Category <span className="text-rose-500">*</span>
          </label>
          <select
            required
            value={values.categoryId}
            onChange={(e) => onChange({ ...values, categoryId: e.target.value })}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
          >
            <option value="">Select category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">
            Dish Name <span className="text-rose-500">*</span>
          </label>
          <input
            required
            value={values.name}
            onChange={(e) => onChange({ ...values, name: e.target.value })}
            placeholder="e.g. Veg Momos, Paneer Tikka"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Pricing Mode Toggle: Single Price vs Multiple Portions (Half/Full) */}
      <div className="rounded-2xl border border-slate-200/80 bg-stone-50/70 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700">Pricing &amp; Portions *</span>
          <div className="flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => onChange({ ...values, pricingMode: 'single' })}
              className={`rounded-lg px-3 py-1 transition ${
                values.pricingMode === 'single'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Single Price
            </button>
            <button
              type="button"
              onClick={applyHalfFullPreset}
              className={`rounded-lg px-3 py-1 transition ${
                values.pricingMode === 'variants'
                  ? 'bg-orange-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Half / Full Portions
            </button>
          </div>
        </div>

        {values.pricingMode === 'single' ? (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Price ({currency}) *
            </label>
            <input
              required
              type="number"
              min={0}
              step="0.5"
              value={values.price}
              onChange={(e) => onChange({ ...values, price: e.target.value })}
              placeholder="e.g. 120"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-orange-500 focus:outline-none sm:max-w-xs"
            />
          </div>
        ) : (
          <div className="space-y-2.5">
            {values.variants.map((variant, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  required
                  value={variant.label}
                  onChange={(e) => updateVariant(idx, 'label', e.target.value)}
                  placeholder="Portion (e.g. Half, Full, Large)"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
                />
                <input
                  required
                  type="number"
                  min={0}
                  step="0.5"
                  value={variant.price}
                  onChange={(e) => updateVariant(idx, 'price', e.target.value)}
                  placeholder={`Price (${currency})`}
                  className="w-32 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
                />
                {values.variants.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeVariant(idx)}
                    className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Remove portion"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={addVariant}
              className="inline-flex items-center gap-1 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Another Portion
            </button>
          </div>
        )}
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-bold text-slate-700">Description</label>
        <textarea
          rows={2}
          value={values.description}
          onChange={(e) => onChange({ ...values, description: e.target.value })}
          placeholder="Served hot with spicy red chutney..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">
            Dish Image {imageFile ? `(${imageFile.name})` : ''}
          </label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => onImageChange(e.target.files?.[0] ?? null)}
            className="w-full rounded-xl border border-slate-200 bg-white p-2 text-xs text-slate-600"
          />
          {existingImageUrl && !imageFile && (
            <img
              src={existingImageUrl}
              alt="Current dish"
              className="mt-2 h-16 w-16 rounded-xl object-cover ring-1 ring-slate-200"
            />
          )}
        </div>

        <div className="flex flex-col justify-center gap-3 pt-1">
          <div>
            <span className="mb-1.5 block text-xs font-bold text-slate-700">Dish Type *</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChange({ ...values, isVeg: true })}
                className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  values.isVeg
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <VegIndicator isVeg={true} />
                Veg
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...values, isVeg: false })}
                className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  !values.isVeg
                    ? 'border-rose-600 bg-rose-50 text-rose-800 ring-1 ring-rose-600'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <VegIndicator isVeg={false} />
                Non-Veg
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700">
            <input
              type="checkbox"
              checked={values.isAvailableToday}
              onChange={(e) => onChange({ ...values, isAvailableToday: e.target.checked })}
              className="h-4 w-4 rounded accent-orange-600"
            />
            Available Today
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
        <Link
          to="/restro/menu"
          className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          View Menu
        </Link>
        <button
          type="submit"
          disabled={submitting || categories.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:from-orange-700 hover:to-amber-600 disabled:opacity-60"
        >
          {submitting && <Spinner />}
          {submitting
            ? 'Saving...'
            : mode === 'create'
              ? 'Add Dish to Menu'
              : 'Save Dish Changes'}
        </button>
      </div>
    </form>
  );
}
