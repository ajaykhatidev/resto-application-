import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, Printer, RefreshCw } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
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

  const downloadLabeledQrPng = (table: RestaurantTable) => {
    const img = new Image();
    img.onload = () => {
      const width = 600;
      const height = 760;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // White card background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      // Border
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 8;
      ctx.strokeRect(16, 16, width - 32, height - 32);

      // Restaurant name
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(user?.restaurant?.name || 'RestroQR', width / 2, 78);

      // Table label pill
      const pillW = 280;
      const pillH = 56;
      const pillX = (width - pillW) / 2;
      const pillY = 102;
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 14);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 32px sans-serif';
      ctx.fillText(table.label.toUpperCase(), width / 2, pillY + 39);

      // QR Code
      const qrSize = 440;
      ctx.drawImage(img, (width - qrSize) / 2, 184, qrSize, qrSize);

      // Footer instruction
      ctx.fillStyle = '#475569';
      ctx.font = '600 24px sans-serif';
      ctx.fillText('Scan to view menu & order', width / 2, 682);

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
      subtitle="Set the number of tables in your restaurant — each table gets its own unique QR code"
    >
      {error && (
        <div className="no-print mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="no-print mb-6 flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <form onSubmit={handleBulkSave} className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Total Number of Tables
            </label>
            <input
              type="number"
              min={1}
              max={200}
              required
              value={tableCount}
              onChange={(e) => setTableCount(e.target.value)}
              className="w-36 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
          >
            {saving ? 'Generating...' : 'Generate Table QRs'}
          </button>
        </form>

        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Printer className="h-4 w-4" />
          Print All QR Cards
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading tables...
        </div>
      ) : tables.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Enter your table count above to auto-generate QR codes for every table.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {tables.map((table) => (
            <div
              key={table.id}
              className={`flex flex-col items-center rounded-xl border bg-white p-4 text-center shadow-xs ${
                table.isActive ? 'border-slate-200' : 'border-slate-200 opacity-55'
              }`}
            >
              <div className="mb-2 flex w-full items-center justify-between">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    {user?.restaurant?.name || 'RestroQR'}
                  </div>
                  <div className="text-left text-base font-extrabold text-slate-900">
                    {table.label}
                  </div>
                </div>
                <button
                  onClick={() => toggleActive(table)}
                  className={`no-print rounded px-2 py-0.5 text-[11px] font-semibold ${
                    table.isActive
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {table.isActive ? 'Active' : 'Disabled'}
                </button>
              </div>

              <img
                src={table.qrDataUrl}
                alt={`QR for ${table.label}`}
                className="my-2 h-44 w-44 rounded-lg border border-slate-100 p-1"
              />
              <p className="text-xs font-medium text-slate-500">Scan to view menu & order</p>

              <div className="no-print mt-3 flex w-full flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadLabeledQrPng(table)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  PNG
                </button>
                <a
                  href={table.menuUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Test Menu
                </a>
                <button
                  onClick={() => regenerateQr(table.id)}
                  title="Regenerate QR Token"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
