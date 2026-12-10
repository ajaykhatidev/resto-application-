-- Migration: 202612100003_add_menu_variants
-- Adds JSONB portion variants (e.g. Half/Full, Regular/Large) to menu_items
-- and optional variant_label snapshot to order_items.

ALTER TABLE menu_items
  ADD COLUMN IF NOT EXISTS variants JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS variant_label TEXT;
