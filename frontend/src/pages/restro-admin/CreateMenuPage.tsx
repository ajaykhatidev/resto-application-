import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, FolderPlus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '../../components/AppShell';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PageLoader } from '../../components/Loader';
import { MenuItemForm, MenuItemFormValues } from '../../components/MenuItemForm';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { MenuCategory } from '../../types';

export function CreateMenuPage() {
  const { user } = useAuth();
  const currency = user?.restaurant?.currency || 'INR';

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [newCategoryName, setNewCategoryName] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [savingItem, setSavingItem] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<MenuCategory | null>(null);
  const [deletingCategory, setDeletingCategory] = useState(false);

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

  const loadCategories = async () => {
    try {
      const data = await apiRequest<{ categories: MenuCategory[] }>('/restro/menu');
      setCategories(data.categories);
      if (!form.categoryId && data.categories.length > 0) {
        setForm((prev) => ({ ...prev, categoryId: data.categories[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed loading categories');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCategories();
  }, []);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setError('');
    setSuccess('');
    try {
      await apiRequest('/restro/menu/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCategoryName.trim() }),
      });
      setSuccess(`Category "${newCategoryName.trim()}" added.`);
      setNewCategoryName('');
      await loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed creating category');
    }
  };

  const confirmDeleteCategory = async () => {
    if (!categoryToDelete) return;
    setDeletingCategory(true);
    setError('');
    try {
      await apiRequest(`/restro/menu/categories/${categoryToDelete.id}`, { method: 'DELETE' });
      toast.success(`Category "${categoryToDelete.name}" deleted`);
      setCategoryToDelete(null);
      await loadCategories();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed deleting category';
      setError(msg);
      toast.error(msg);
    } finally {
      setDeletingCategory(false);
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSavingItem(true);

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

      await apiRequest('/restro/menu/items', {
        method: 'POST',
        body: formData,
      });

      setSuccess(`Dish "${form.name}" added to menu!`);
      setForm((prev) => ({
        ...prev,
        name: '',
        description: '',
        price: '',
        variants: [
          { label: 'Half', price: '' },
          { label: 'Full', price: '' },
        ],
        isVeg: true,
        isAvailableToday: true,
      }));
      setImageFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed adding menu item');
    } finally {
      setSavingItem(false);
    }
  };

  return (
    <AppShell
      title="Create Menu"
      subtitle="Add categories and menu dishes (with single price or Half / Full portions)"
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
            to="/restro/menu"
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
          >
            View Menu <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {loading ? (
        <PageLoader label="Loading menu categories..." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Categories Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-4">
            <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
                <FolderPlus className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">1. Categories</h2>
                <p className="text-xs text-slate-500">Group your menu items</p>
              </div>
            </div>

            <form onSubmit={handleAddCategory} className="mb-4 flex gap-2">
              <input
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="e.g. Momos, Starters, Drinks"
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                Add
              </button>
            </form>

            <div className="space-y-2">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between rounded-xl bg-stone-50 px-3.5 py-2.5 text-sm"
                >
                  <span className="font-semibold text-slate-800">{cat.name}</span>
                  <button
                    onClick={() => setCategoryToDelete(cat)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete category"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {categories.length === 0 && (
                <p className="py-4 text-center text-xs text-slate-400">
                  Create a category first to add dishes.
                </p>
              )}
            </div>
          </div>

          {/* Add Dish Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-8">
            <MenuItemForm
              mode="create"
              categories={categories}
              currency={currency}
              values={form}
              onChange={setForm}
              imageFile={imageFile}
              onImageChange={setImageFile}
              onSubmit={handleCreateItem}
              submitting={savingItem}
            />
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(categoryToDelete)}
        onOpenChange={(open) => {
          if (!open) setCategoryToDelete(null);
        }}
        title={`Delete "${categoryToDelete?.name || 'Category'}"?`}
        description="Deleting this category will also remove all dishes inside it. This action cannot be undone."
        confirmLabel="Yes, Delete Category"
        loading={deletingCategory}
        onConfirm={confirmDeleteCategory}
      />
    </AppShell>
  );
}
