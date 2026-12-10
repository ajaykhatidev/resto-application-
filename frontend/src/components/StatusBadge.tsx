import { OrderStatus, PaymentStatus } from '../types';

const ORDER_STYLES: Record<
  OrderStatus,
  { label: string; dot: string; classes: string }
> = {
  PENDING: {
    label: 'Pending',
    dot: 'bg-amber-500',
    classes: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80',
  },
  PROCESSING: {
    label: 'Cooking',
    dot: 'bg-blue-500 animate-pulse',
    classes: 'bg-blue-50 text-blue-800 ring-1 ring-blue-200/80',
  },
  READY: {
    label: 'Ready to Serve',
    dot: 'bg-violet-500 animate-pulse',
    classes: 'bg-violet-50 text-violet-800 ring-1 ring-violet-200/80',
  },
  COMPLETED: {
    label: 'Served',
    dot: 'bg-emerald-500',
    classes: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80',
  },
  CANCELLED: {
    label: 'Cancelled',
    dot: 'bg-rose-500',
    classes: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80',
  },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const style = ORDER_STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${style.classes}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const isPaid = status === 'PAID';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
        isPaid
          ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80'
          : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${isPaid ? 'bg-emerald-500' : 'bg-amber-500'}`} />
      {isPaid ? 'Paid' : 'Unpaid'}
    </span>
  );
}

export function VegIndicator({ isVeg }: { isVeg: boolean }) {
  return (
    <span
      title={isVeg ? 'Veg' : 'Non-Veg'}
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] ${
        isVeg ? 'border-emerald-600' : 'border-rose-600'
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full ${isVeg ? 'bg-emerald-600' : 'bg-rose-600'}`}
      />
    </span>
  );
}
