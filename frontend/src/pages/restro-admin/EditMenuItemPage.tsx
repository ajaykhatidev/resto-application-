import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '../../components/AppShell';
import { PageLoader } from '../../components/Loader';
import { MenuItemForm, MenuItemFormValues } from '../../components/MenuItemForm';
import { useAuth } from '../../context/AuthContext';
import { apiRequest, getAssetUrl } from '../../lib/api';
import { MenuCategory, MenuItem } from '../../types';

export function EditMenuItemPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const currency = user?.restaurant?.currency || 'INR';

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [item, setItem] = useState<MenuItem | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState<MenuItemFormValues>({
    categoryId: '',
    name: '',
    description: '',
    pricingMode: 'single',
    price: '',
    variants: [
      { label: 'Half', price: '' },
      { label: 'Full', price: '' },
    ],
    isVeg: true,
    isAvailableToday: true,
  });

  useEffect(() => {
    const loadData = async () => {
      try {
        const [menuRes, itemRes] = await Promise.all([
          apiRequest<{ categories: MenuCategory[] }>('/restro/menu'),
          apiRequest<{ item: MenuItem }>(`/restro/menu/items/${id}`),
        ]);
        setCategories(menuRes.categories);
        setItem(itemRes.item);

        const variants = itemRes.item.variants || [];
        setForm({
          categoryId: itemRes.item.categoryId,
          name: itemRes.item.name,
          description: itemRes.item.description || '',
          pricingMode: variants.length > 0 ? 'variants' : 'single',
          price: String(itemRes.item.price),
          variants:
            variants.length > 0
              ? variants.map((v) => ({ label: v.label, price: String(v.price) }))
              : [
                  { label: 'Half', price: '' },
                  { label: 'Full', price: '' },
                ],
          isVeg: itemRes.item.isVeg,
          isAvailableToday: itemRes.item.isAvailableToday,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed loading dish');
      } finally {
        setLoading(false);
      }
    };
    void loadData();
  }, [id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('categoryId', form.categoryId);
      formData.append('name', form.name);
      formData.append('description', form.description);
      formData.append('isVeg', String(form.isVeg));
      formData.append('isAvailableToday', String(form.isAvailableToday));

      if (form.pricingMode === 'variants') {
        const cleanVariants = form.variants
          .map((v) => ({ label: v.label.trim(), price: Number(v.price) }))
          .filter((v) => v.label.length > 0);
        formData.append('variants', JSON.stringify(cleanVariants));
        const minPrice =
          cleanVariants.length > 0 ? Math.min(...cleanVariants.map((v) => v.price)) : 0;
        formData.append('price', String(minPrice));
      } else {
        formData.append('variants', '[]');
        formData.append('price', form.price);
      }

      if (imageFile) {
        formData.append('image', imageFile);
      }

      await apiRequest(`/restro/menu/items/${id}`, {
        method: 'PATCH',
        body: formData,
      });

      navigate('/restro/menu', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating dish');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title={item ? `Edit Dish — ${item.name}` : 'Edit Dish'}>
      {error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <PageLoader label="Loading dish details..." />
      ) : !item ? (
        <div className="rounded-2xl border border-rose-200 bg-white p-10 text-center text-sm font-semibold text-rose-700">
          Dish not found.
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <MenuItemForm
            mode="edit"
            categories={categories}
            currency={currency}
            values={form}
            onChange={setForm}
            imageFile={imageFile}
            onImageChange={setImageFile}
            existingImageUrl={getAssetUrl(item.imageUrl)}
            onSubmit={handleSave}
            submitting={saving}
          />
        </div>
      )}
    </AppShell>
  );
}
