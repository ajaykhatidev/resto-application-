import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Plus, Search, Trash2, UtensilsCrossed } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '../../components/AppShell';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PageLoader } from '../../components/Loader';
import { VegIndicator } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { apiRequest, getAssetUrl } from '../../lib/api';
import { MenuCategory, MenuItem } from '../../types';

export function RestroMenuPage() {
  const { user } = useAuth();
  const currency = user?.restaurant?.currency || 'INR';

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [search, setSearch] = useState('');
  const [dietFilter, setDietFilter] = useState<'ALL' | 'VEG' | 'NON_VEG'>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [itemToDelete, setItemToDelete] = useState<MenuItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadMenu = async () => {
    try {
      const data = await apiRequest<{ categories: MenuCategory[]; items: MenuItem[] }>(
        '/restro/menu'
      );
      setCategories(data.categories);
      setItems(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed loading menu');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMenu();
  }, []);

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

  const confirmDeleteItem = async () => {
    if (!itemToDelete) return;
    setDeleting(true);
    setError('');
    try {
      await apiRequest(`/restro/menu/items/${itemToDelete.id}`, { method: 'DELETE' });
      toast.success(`"${itemToDelete.name}" deleted from menu`);
      setItemToDelete(null);
      await loadMenu();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed deleting item';
      setError(msg);
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  const normalizedSearch = search.trim().toLowerCase();

  return (
    <AppShell
      title="Menu & Availability"
      subtitle="View all dishes, toggle today's stock, or edit prices and portions"
    >
      {error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-10 pr-3.5 text-sm focus:border-orange-500 focus:outline-none"
            />
          </div>
          <div className="flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setDietFilter('ALL')}
              className={`rounded-lg px-3 py-1 text-xs font-bold ${
                dietFilter === 'ALL' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setDietFilter('VEG')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold ${
                dietFilter === 'VEG' ? 'bg-emerald-600 text-white' : 'text-slate-600'
              }`}
            >
              <VegIndicator isVeg={true} />
              Veg
            </button>
            <button
              type="button"
              onClick={() => setDietFilter('NON_VEG')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold ${
                dietFilter === 'NON_VEG' ? 'bg-rose-600 text-white' : 'text-slate-600'
              }`}
            >
              <VegIndicator isVeg={false} />
              Non-Veg
            </button>
          </div>
        </div>

        <Link
          to="/restro/menu/create"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:from-orange-700 hover:to-amber-600"
        >
          <Plus className="h-4 w-4" />
          Create Menu / Add Dish
        </Link>
      </div>

      {loading ? (
        <PageLoader label="Loading menu..." />
      ) : categories.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <UtensilsCrossed className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-semibold text-slate-600">
            No menu categories or dishes created yet.
          </p>
          <Link
            to="/restro/menu/create"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-700"
          >
            <Plus className="h-4 w-4" />
            Create Your Menu
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {categories.map((cat) => {
            const catItems = items.filter(
              (i) =>
                i.categoryId === cat.id &&
                (dietFilter === 'ALL' ||
                  (dietFilter === 'VEG' && i.isVeg) ||
                  (dietFilter === 'NON_VEG' && !i.isVeg)) &&
                (!normalizedSearch || i.name.toLowerCase().includes(normalizedSearch))
            );
            if ((normalizedSearch || dietFilter !== 'ALL') && catItems.length === 0) return null;

            return (
              <div
                key={cat.id}
                className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
              >
                <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h3 className="text-base font-extrabold text-slate-900">{cat.name}</h3>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
                    {catItems.length} item(s)
                  </span>
                </div>

                {catItems.length === 0 ? (
                  <p className="text-xs text-slate-400">No items in this category yet.</p>
                ) : (
                  <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                    {catItems.map((item) => {
                      const imgUrl = getAssetUrl(item.imageUrl);
                      const variants = item.variants || [];
                      return (
                        <div
                          key={item.id}
                          className={`flex gap-3.5 rounded-2xl border p-4 transition ${
                            item.isAvailableToday
                              ? 'border-slate-200 bg-white hover:shadow-xs'
                              : 'border-slate-200 bg-stone-100/80 opacity-75'
                          }`}
                        >
                          {imgUrl && (
                            <img
                              src={imgUrl}
                              alt={item.name}
                              className="h-20 w-20 shrink-0 rounded-xl object-cover shadow-2xs"
                            />
                          )}
                          <div className="flex flex-1 flex-col justify-between">
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <VegIndicator isVeg={item.isVeg} />
                                  <span className="text-sm font-bold text-slate-900">
                                    {item.name}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1">
                                  <Link
                                    to={`/restro/menu/${item.id}/edit`}
                                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                    title="Edit dish"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </Link>
                                  <button
                                    onClick={() => setItemToDelete(item)}
                                    className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                    title="Delete dish"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>

                              {variants.length > 0 ? (
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                  {variants.map((v) => (
                                    <span
                                      key={v.label}
                                      className="rounded-lg bg-stone-100 px-2 py-0.5 text-[11px] font-bold text-slate-800"
                                    >
                                      {v.label}: {currency} {v.price.toFixed(0)}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <div className="mt-1 text-sm font-extrabold text-slate-900">
                                  {currency} {item.price.toFixed(2)}
                                </div>
                              )}
                            </div>

                            <div className="mt-3 flex items-center justify-between">
                              <button
                                onClick={() => toggleAvailability(item)}
                                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                                  item.isAvailableToday
                                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100'
                                    : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100'
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    item.isAvailableToday ? 'bg-emerald-500' : 'bg-rose-500'
                                  }`}
                                />
                                {item.isAvailableToday ? 'Available Today' : 'Sold Out Today'}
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
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(itemToDelete)}
        onOpenChange={(open) => {
          if (!open) setItemToDelete(null);
        }}
        title={`Delete "${itemToDelete?.name || 'Dish'}"?`}
        description="This dish will be removed from your menu and customers won't be able to order it."
        confirmLabel="Yes, Delete Dish"
        loading={deleting}
        onConfirm={confirmDeleteItem}
      />
    </AppShell>
  );
}
