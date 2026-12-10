import { Loader2 } from 'lucide-react';

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} />;
}

export function PageLoader({
  label = 'Loading...',
  fullScreen = false,
}: {
  label?: string;
  fullScreen?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 ${
        fullScreen
          ? 'min-h-screen bg-stone-50 p-6'
          : 'rounded-2xl border border-slate-200/80 bg-white p-14 shadow-xs'
      }`}
    >
      <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-orange-600 ring-1 ring-orange-200/70">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
      <p className="text-sm font-semibold text-slate-500">{label}</p>
    </div>
  );
}
