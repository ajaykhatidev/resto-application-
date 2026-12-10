export enum Role {
  SUPER_ADMIN = 'SUPER_ADMIN',
  RESTRO_ADMIN = 'RESTRO_ADMIN',
  KITCHEN = 'KITCHEN',
  WAITER = 'WAITER',
}

export enum OrderStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  READY = 'READY',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum TableSessionStatus {
  OPEN = 'OPEN',
  CLOSED = 'CLOSED',
}

export enum PaymentStatus {
  UNPAID = 'UNPAID',
  PAID = 'PAID',
}

export enum PaymentMethod {
  ONLINE = 'ONLINE',
  COUNTER = 'COUNTER',
  CASH = 'CASH',
}

export interface RestaurantRow {
  id: string;
  name: string;
  slug: string;
  address: string | null;
  phone: string | null;
  is_active: boolean;
  payment_qr_url: string | null;
  upi_id: string | null;
  payment_delay_minutes: number;
  tax_percent: number;
  currency: string;
  created_at: string;
  updated_at: string;
}

export interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: Role;
  is_active: boolean;
  restaurant_id: string | null;
  refresh_token_hash: string | null;
  created_at: string;
  updated_at: string;
}

export interface RestaurantTableRow {
  id: string;
  restaurant_id: string;
  table_number: number;
  label: string | null;
  qr_token: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MenuCategoryRow {
  id: string;
  restaurant_id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MenuVariant {
  label: string;
  price: number;
}

export interface MenuItemRow {
  id: string;
  restaurant_id: string;
  category_id: string;
  name: string;
  description: string | null;
  price: number;
  variants: MenuVariant[];
  is_veg: boolean;
  image_url: string | null;
  is_available_today: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface TableSessionRow {
  id: string;
  restaurant_id: string;
  table_id: string;
  customer_name: string;
  customer_phone: string;
  status: TableSessionStatus;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  whatsapp_scheduled_at: string | null;
  whatsapp_sent_at: string | null;
  whatsapp_message: string | null;
  paid_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderRow {
  id: string;
  order_code: string;
  restaurant_id: string;
  table_id: string;
  session_id: string;
  customer_name: string;
  customer_phone: string;
  status: OrderStatus;
  notes: string | null;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  served_by_id: string | null;
  processing_at: string | null;
  ready_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItemRow {
  id: string;
  order_id: string;
  menu_item_id: string | null;
  item_name: string;
  variant_label: string | null;
  unit_price: number;
  quantity: number;
  is_veg: boolean;
}

export interface WhatsAppLogRow {
  id: string;
  restaurant_id: string;
  session_id: string;
  recipient_phone: string;
  message: string;
  qr_image_url: string | null;
  provider: string;
  status: string;
  error_message: string | null;
  created_at: string;
}
