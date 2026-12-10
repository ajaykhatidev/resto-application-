export type Role = 'SUPER_ADMIN' | 'RESTRO_ADMIN' | 'KITCHEN' | 'WAITER';

export type OrderStatus = 'PENDING' | 'PROCESSING' | 'READY' | 'COMPLETED' | 'CANCELLED';

export type TableSessionStatus = 'OPEN' | 'CLOSED';
export type PaymentStatus = 'UNPAID' | 'PAID';
export type PaymentMethod = 'ONLINE' | 'COUNTER' | 'CASH';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  restaurantId: string | null;
  restaurant?: {
    id: string;
    name: string;
    slug: string;
    currency: string;
    payment_qr_url?: string | null;
    payment_delay_minutes?: number;
  } | null;
}

export interface RestaurantSummary {
  id: string;
  name: string;
  slug: string;
  address: string | null;
  phone: string | null;
  isActive: boolean;
  paymentDelayMinutes: number;
  taxPercent: number;
  currency: string;
  createdAt: string;
  tableCount: number;
  orderCount: number;
  staffCount: number;
  admins: Array<{
    id: string;
    name: string;
    email: string;
    isActive: boolean;
  }>;
}

export interface RestaurantSettings {
  id: string;
  name: string;
  slug: string;
  address: string | null;
  phone: string | null;
  paymentQrUrl: string | null;
  upiId: string | null;
  paymentDelayMinutes: number;
  taxPercent: number;
  currency: string;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: 'KITCHEN' | 'WAITER';
  isActive: boolean;
  createdAt: string;
}

export interface RestaurantTable {
  id: string;
  tableNumber: number;
  label: string;
  qrToken: string;
  isActive: boolean;
  menuUrl: string;
  qrDataUrl: string;
}

export interface MenuCategory {
  id: string;
  name: string;
  sortOrder: number;
  isActive?: boolean;
}

export interface MenuVariant {
  label: string;
  price: number;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  price: number;
  variants?: MenuVariant[];
  isVeg: boolean;
  imageUrl: string | null;
  isAvailableToday: boolean;
  isActive?: boolean;
}

export interface OrderItem {
  id: string;
  itemName: string;
  unitPrice?: number;
  quantity: number;
  isVeg: boolean;
}

export interface Order {
  id: string;
  orderCode: string;
  tableId?: string;
  tableNumber?: number;
  tableLabel?: string;
  sessionId: string;
  customerName?: string;
  status: OrderStatus;
  notes: string | null;
  subtotal?: number;
  taxAmount?: number;
  totalAmount: number;
  createdAt: string;
  processingAt?: string | null;
  readyAt?: string | null;
  completedAt?: string | null;
  preparedBy?: { id: string; name: string } | null;
  servedBy?: { id: string; name: string } | null;
  items: OrderItem[];
}

export interface StaffOption {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
}

export interface TableSession {
  id: string;
  tableId: string;
  tableNumber: number;
  tableLabel: string;
  customerName: string;
  customerPhone: string;
  status: TableSessionStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  whatsappScheduledAt: string | null;
  whatsappSentAt: string | null;
  paidAt: string | null;
  createdAt: string;
  grandTotal: number;
  orders: Order[];
}

export interface WhatsAppLog {
  id: string;
  sessionId: string;
  recipientPhone: string;
  message: string;
  qrImageUrl: string | null;
  provider: string;
  status: string;
  errorMessage: string | null;
  createdAt: string;
}
