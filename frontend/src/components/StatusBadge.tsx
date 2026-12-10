import { OrderStatus, PaymentStatus } from '../types';

const ORDER_STYLES: Record<OrderStatus, { label: string; classes: string }> = {
  PENDING: {
    label: 'Pending',
    classes: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  PROCESSING: {
    label: 'Processing',
    classes: 'bg-blue-100 text-blue-800 border-blue-200',
  },
  READY: {
    label: 'Ready to Serve',
    classes: 'bg-purple-100 text-purple-800 border-purple-200',
  },
  COMPLETED: {
    label: 'Served / Completed',
    classes: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  CANCELLED: {
    label: 'Cancelled',
    classes: 'bg-rose-100 text-rose-800 border-rose-200',
  },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const style = ORDER_STYLES[status];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.classes}`}
    >
      {style.label}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const isPaid = status === 'PAID';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        isPaid
          ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
          : 'bg-orange-100 text-orange-800 border-orange-200'
      }`}
    >
      {isPaid ? 'Paid' : 'Unpaid'}
    </span>
  );
}
