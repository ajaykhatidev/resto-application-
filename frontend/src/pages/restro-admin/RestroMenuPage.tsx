import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useAuth } from '../../context/AuthContext';
import { apiRequest, getAssetUrl } from '../../lib/api';
import { MenuCategory, MenuItem } from '../../types';

export function RestroMenuPage() {
  const { user } = useAuth();
  const currency = user?.restaurant?.currency || 'INR';

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [newCategoryName, setNewCategoryName] = useState('');
  const [itemForm, setItemForm] = useState({
    categoryId: '',
    name: '',
    description: '',
    price: '',
    isVeg: true,
    isAvailableToday: true,
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [savingItem, setSavingItem] = useState(false);

  const loadMenu = async () => {
    try {
      const data = await apiRequest<{ categories: MenuCategory[]; items: MenuItem[] }>(
        '/restro/menu'
      );
      setCategories(data.categories);
      setItems(data.items);
      if (!itemForm.categoryId && data.categories.length > 0) {
        setItemForm((prev) => ({ ...prev, categoryId: data.categories[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed loading menu');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMenu();
  }, []);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setError('');
    try {
      await apiRequest('/restro/menu/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCategoryName.trim() }),
      });
      setNewCategoryName('');
      await loadMenu();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed creating category');
    }
  };

  const handleDeleteCategory = async (id: string) => {
    setError('');
    try {
      await apiRequest(`/restro/menu/categories/${id}`, { method: 'DELETE' });
      await loadMenu();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed deleting category');
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSavingItem(true);
    try {
      const formData = new FormData();
      formData.append('categoryId', itemForm.categoryId);
      formData.append('name', itemForm.name);
      formData.append('description', itemForm.description);
      formData.append('price', itemForm.price);
      formData.append('isVeg', String(itemForm.isVeg));
      formData.append('isAvailableToday', String(itemForm.isAvailableToday));
      if (imageFile) {
        formData.append('image', imageFile);
      }

      await apiRequest('/restro/menu/items', {
        method: 'POST',
        body: formData,
      });

      setItemForm((prev) => ({
        ...prev,
        name: '',
        description: '',
        price: '',
        isVeg: true,
        isAvailableToday: true,
      }));
      setImageFile(null);
      await loadMenu();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed adding menu item');
    } finally {
      setSavingItem(false);
    }
  };

  const toggleAvailability = async (item: MenuItem) => {
    setError('');
    try {
      await apiRequest(`/restro/menu/items/${item.id}/availability`, {
        method: 'PATCH',
        body: JSON.stringify({ isAvailableToday: !item.isAvailableToday }),
      });
      setItems((prev) =>
        prev.map((i) =>
          i.id === item.id ? { ...i, isAvailableToday: !item.isAvailableToday } : i
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed toggling availability');
    }
  };

  const deleteItem = async (id: string) => {
    setError('');
    try {
      await apiRequest(`/restro/menu/items/${id}`, { method: 'DELETE' });
      await loadMenu();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed deleting item');
    }
  };

  return (
    <AppShell
      title="Menu & Daily Availability"
      subtitle="Add categories and dishes, and toggle what is available or sold out today"
    >
      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-1">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 text-base font-bold text-slate-900">Menu Categories</h2>
            <form onSubmit={handleAddCategory} className="mb-4 flex gap-2">
              <input
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="e.g. Starters, Main Course"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Add
              </button>
            </form>

            <div className="space-y-2">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"
                >
                  <span className="font-medium text-slate-800">{cat.name}</span>
                  <button
                    onClick={() => handleDeleteCategory(cat.id)}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {categories.length === 0 && (
                <p className="text-xs text-slate-400">Create a category first to add items.</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
              <Plus className="h-4 w-4 text-orange-600" />
              Add Menu Dish
            </h2>
            <form onSubmit={handleCreateItem} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Category *</label>
                <select
                  required
                  value={itemForm.categoryId}
                  onChange={(e) => setItemForm({ ...itemForm, categoryId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                <label className="mb-1 block text-xs font-medium text-slate-700">Dish Name *</label>
                <input
                  required
                  value={itemForm.name}
                  onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                  placeholder="Paneer Butter Masala"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Price ({currency}) *
                </label>
                <input
                  required
                  type="number"
                  min={0}
                  step="0.5"
                  value={itemForm.price}
                  onChange={(e) => setItemForm({ ...itemForm, price: e.target.value })}
                  placeholder="240"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Description</label>
                <textarea
                  rows={2}
                  value={itemForm.description}
                  onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
                  placeholder="Rich tomato gravy with soft cottage cheese"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Dish Image</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                  className="w-full text-xs text-slate-600"
                />
              </div>

              <div className="flex items-center gap-4 pt-1 text-xs font-medium text-slate-700">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={itemForm.isVeg}
                    onChange={(e) => setItemForm({ ...itemForm, isVeg: e.target.checked })}
                  />
                  Veg Item
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={itemForm.isAvailableToday}
                    onChange={(e) =>
                      setItemForm({ ...itemForm, isAvailableToday: e.target.checked })
                    }
                  />
                  Available Today
                </label>
              </div>

              <button
                type="submit"
                disabled={savingItem || categories.length === 0}
                className="w-full rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
              >
                {savingItem ? 'Saving...' : 'Add Dish'}
              </button>
            </form>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-2">
          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Loading menu...
            </div>
          ) : categories.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Add categories and dishes on the left to build your digital QR menu.
            </div>
          ) : (
            categories.map((cat) => {
              const catItems = items.filter((i) => i.categoryId === cat.id);
              return (
                <div
                  key={cat.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <h3 className="mb-3 border-b border-slate-100 pb-2 text-base font-bold text-slate-900">
                    {cat.name} ({catItems.length})
                  </h3>

                  {catItems.length === 0 ? (
                    <p className="text-xs text-slate-400">No items in this category yet.</p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {catItems.map((item) => {
                        const imgUrl = getAssetUrl(item.imageUrl);
                        return (
                          <div
                            key={item.id}
                            className={`flex gap-3 rounded-xl border p-3 ${
                              item.isAvailableToday
                                ? 'border-slate-200 bg-white'
                                : 'border-slate-200 bg-slate-100 opacity-75'
                            }`}
                          >
                            {imgUrl && (
                              <img
                                src={imgUrl}
                                alt={item.name}
                                className="h-16 w-16 shrink-0 rounded-lg object-cover"
                              />
                            )}
                            <div className="flex flex-1 flex-col justify-between">
                              <div>
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                                        item.isVeg ? 'bg-emerald-600' : 'bg-rose-600'
                                      }`}
                                    />
                                    <span className="font-semibold text-slate-900">
                                      {item.name}
                                    </span>
                                  </div>
                                  <button
                                    onClick={() => deleteItem(item.id)}
                                    className="text-slate-400 hover:text-rose-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                <div className="text-xs font-bold text-slate-700">
                                  {currency} {item.price.toFixed(2)}
                                </div>
                              </div>

                              <div className="mt-2 flex items-center justify-between">
                                <button
                                  onClick={() => toggleAvailability(item)}
                                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                                    item.isAvailableToday
                                      ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                      : 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                                  }`}
                                >
                                  {item.isAvailableToday ? 'Available Today' : 'Unavailable Today'}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </AppShell>
  );
}
