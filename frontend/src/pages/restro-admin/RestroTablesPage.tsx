import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, Printer, QrCode, RefreshCw, Smartphone, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '../../components/AppShell';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PageLoader, Spinner } from '../../components/Loader';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { RestaurantTable } from '../../types';

export function RestroTablesPage() {
  const { user } = useAuth();
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [tableCount, setTableCount] = useState('10');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [tableToRemove, setTableToRemove] = useState<RestaurantTable | null>(null);
  const [removing, setRemoving] = useState(false);

  const loadTables = async () => {
    try {
      const data = await apiRequest<{ tables: RestaurantTable[] }>('/restro/tables');
      setTables(data.tables);
      const activeCount = data.tables.filter((t) => t.isActive).length;
      if (activeCount > 0) setTableCount(String(activeCount));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed loading tables');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTables();
  }, []);

  const handleBulkSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiRequest('/restro/tables/bulk', {
        method: 'POST',
        body: JSON.stringify({ tableCount: Number(tableCount) }),
      });
      await loadTables();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed configuring tables');
    } finally {
      setSaving(false);
    }
  };

  const regenerateQr = async (tableId: string) => {
    try {
      await apiRequest(`/restro/tables/${tableId}`, {
        method: 'PATCH',
        body: JSON.stringify({ regenerateQr: true }),
      });
      await loadTables();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed regenerating QR');
    }
  };

  const toggleActive = async (table: RestaurantTable) => {
    try {
      await apiRequest(`/restro/tables/${table.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !table.isActive }),
      });
      await loadTables();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed toggling table');
    }
  };

  const confirmRemoveTable = async () => {
    if (!tableToRemove) return;
    setRemoving(true);
    setError('');
    try {
      await apiRequest(`/restro/tables/${tableToRemove.id}`, { method: 'DELETE' });
      toast.success(`${tableToRemove.label} removed`);
      setTableToRemove(null);
      await loadTables();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed removing table';
      setError(msg);
      toast.error(msg);
    } finally {
      setRemoving(false);
    }
  };

  const downloadLabeledQrPng = (table: RestaurantTable) => {
    const img = new Image();
    img.onload = () => {
      const width = 640;
      const height = 840;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Outer card background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      // Card border
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(12, 12, width - 24, height - 24, 32);
      ctx.stroke();

      // Dark Standee Header
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(12, 12, width - 24, 196, [32, 32, 0, 0]);
      ctx.clip();
      const grad = ctx.createLinearGradient(0, 0, width, 210);
      grad.addColorStop(0, '#020617');
      grad.addColorStop(0.6, '#0f172a');
      grad.addColorStop(1, '#431407');
      ctx.fillStyle = grad;
      ctx.fillRect(12, 12, width - 24, 196);
      ctx.restore();

      // Restaurant Name
      ctx.fillStyle = '#fdba74';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText((user?.restaurant?.name || 'RestroQR').toUpperCase(), width / 2, 74);

      // Table Pill
      const pillW = 290;
      const pillH = 62;
      const pillX = (width - pillW) / 2;
      const pillY = 104;
      const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY);
      pillGrad.addColorStop(0, '#ea580c');
      pillGrad.addColorStop(1, '#f59e0b');
      ctx.fillStyle = pillGrad;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 16);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 32px sans-serif';
      ctx.fillText(table.label.toUpperCase(), width / 2, pillY + 42);

      // QR Viewfinder Box
      const qrSize = 400;
      const qrX = (width - qrSize) / 2;
      const qrY = 252;

      ctx.fillStyle = '#fafaf9';
      ctx.beginPath();
      ctx.roundRect(qrX - 28, qrY - 28, qrSize + 56, qrSize + 56, 28);
      ctx.fill();

      ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

      // 4 Orange Corner Brackets
      const bLen = 40;
      const pad = 28;
      const left = qrX - pad;
      const right = qrX + qrSize + pad;
      const top = qrY - pad;
      const bottom = qrY + qrSize + pad;
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';

      ctx.beginPath();
      ctx.moveTo(left, top + bLen);
      ctx.lineTo(left, top);
      ctx.lineTo(left + bLen, top);
      ctx.moveTo(right - bLen, top);
      ctx.lineTo(right, top);
      ctx.lineTo(right, top + bLen);
      ctx.moveTo(left, bottom - bLen);
      ctx.lineTo(left, bottom);
      ctx.lineTo(left + bLen, bottom);
      ctx.moveTo(right - bLen, bottom);
      ctx.lineTo(right, bottom);
      ctx.lineTo(right, bottom - bLen);
      ctx.stroke();

      // Footer text
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('SCAN FOR DIGITAL MENU', width / 2, 744);
      ctx.fillStyle = '#64748b';
      ctx.font = '500 19px sans-serif';
      ctx.fillText('No app needed • Order right from your table', width / 2, 780);

      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = `table-${table.tableNumber}-qr.png`;
      link.click();
    };
    img.src = table.qrDataUrl;
  };

  return (
    <AppShell
      title="Tables & Unique QR Codes"
      subtitle="Generate unique printable QR cards for every table — menu updates sync automatically"
    >
      {error && (
        <div className="no-print mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      <div className="no-print mb-6 flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <form onSubmit={handleBulkSave} className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Total Number of Tables
            </label>
            <input
              type="number"
              min={1}
              max={200}
              required
              value={tableCount}
              onChange={(e) => setTableCount(e.target.value)}
              className="w-40 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm font-bold focus:border-orange-500 focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:from-orange-700 hover:to-amber-600 disabled:opacity-60"
          >
            {saving && <Spinner />}
            {saving ? 'Generating...' : 'Generate Table QRs'}
          </button>
        </form>

        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          <Printer className="h-4 w-4" />
          Print All QR Cards
        </button>
      </div>

      {loading ? (
        <PageLoader label="Loading table QR codes..." />
      ) : tables.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <QrCode className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-semibold text-slate-600">
            Enter your table count above to auto-generate QR codes.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {tables.map((table) => (
            <div
              key={table.id}
              className={`print-card flex flex-col overflow-hidden rounded-3xl border bg-white shadow-sm transition hover:shadow-md ${
                table.isActive ? 'border-slate-200/90' : 'border-slate-200 opacity-60'
              }`}
            >
              {/* Standee Top Header */}
              <div className="relative bg-gradient-to-br from-slate-950 via-slate-900 to-orange-950 px-5 pb-5 pt-4 text-center text-white">
                <div className="no-print mb-2 flex justify-end">
                  <button
                    onClick={() => toggleActive(table)}
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold transition ${
                      table.isActive
                        ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                        : 'bg-white/10 text-slate-300 ring-1 ring-white/20'
                    }`}
                  >
                    {table.isActive ? 'Active' : 'Disabled'}
                  </button>
                </div>

                <div className="mb-3 truncate text-center text-[11px] font-bold uppercase tracking-[0.15em] text-orange-300">
                  {user?.restaurant?.name || 'RestroQR'}
                </div>

                <div className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-5 py-1.5 text-sm font-extrabold uppercase tracking-wider text-white shadow-md shadow-orange-600/30">
                  {table.label}
                </div>
              </div>

              {/* QR Viewfinder Body */}
              <div className="flex flex-1 flex-col items-center px-5 pb-5 pt-6 text-center">
                <div className="relative rounded-2xl bg-stone-50 p-3.5">
                  {/* Corner Brackets */}
                  <span className="pointer-events-none absolute left-0 top-0 h-5 w-5 rounded-tl-xl border-l-[3px] border-t-[3px] border-orange-500" />
                  <span className="pointer-events-none absolute right-0 top-0 h-5 w-5 rounded-tr-xl border-r-[3px] border-t-[3px] border-orange-500" />
                  <span className="pointer-events-none absolute bottom-0 left-0 h-5 w-5 rounded-bl-xl border-b-[3px] border-l-[3px] border-orange-500" />
                  <span className="pointer-events-none absolute bottom-0 right-0 h-5 w-5 rounded-br-xl border-b-[3px] border-r-[3px] border-orange-500" />

                  <img
                    src={table.qrDataUrl}
                    alt={`QR for ${table.label}`}
                    className="h-40 w-40 rounded-xl bg-white p-1.5 shadow-2xs"
                  />
                </div>

                <div className="mt-4 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  <Smartphone className="h-3.5 w-3.5 text-orange-600" />
                  Scan for Menu &amp; Order
                </div>
                <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                  Order directly from your table
                </p>
              </div>

              {/* Action Footer */}
              <div className="no-print flex items-center justify-between gap-2 border-t border-slate-100 bg-stone-50/70 px-4 py-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => downloadLabeledQrPng(table)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    PNG
                  </button>
                  <a
                    href={table.menuUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-orange-200 bg-orange-50/80 px-2.5 py-1.5 text-xs font-bold text-orange-700 hover:bg-orange-100"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Test
                  </a>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => regenerateQr(table.id)}
                    title="Regenerate QR Token"
                    className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setTableToRemove(table)}
                    title="Remove Table"
                    className="inline-flex items-center rounded-xl border border-rose-200 bg-rose-50/70 p-1.5 text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(tableToRemove)}
        onOpenChange={(open) => {
          if (!open) setTableToRemove(null);
        }}
        title={`Remove ${tableToRemove?.label || 'Table'}?`}
        description="This table will be deleted permanently and its QR code will stop working for customers."
        confirmLabel="Yes, Remove Table"
        loading={removing}
        onConfirm={confirmRemoveTable}
      />
    </AppShell>
  );
}
