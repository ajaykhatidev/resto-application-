-- Migration: 202612100002_add_payment_method
-- Stores customer's chosen payment method ('ONLINE', 'COUNTER', or 'CASH') on table_sessions.

ALTER TABLE table_sessions
  ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'ONLINE';

ALTER TABLE table_sessions
  DROP CONSTRAINT IF EXISTS table_sessions_payment_method_check;

ALTER TABLE table_sessions
  ADD CONSTRAINT table_sessions_payment_method_check
  CHECK (payment_method IN ('ONLINE', 'COUNTER', 'CASH'));
