-- Migration: 202612100004_add_kitchen_staff_tracking
-- Tracks which kitchen staff user handled/prepared an order.

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS prepared_by_id UUID REFERENCES users(id) ON DELETE SET NULL;
