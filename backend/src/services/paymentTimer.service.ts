import { supabase, withUpdatedAt } from '../config/supabase';
import { OrderStatus, PaymentMethod, PaymentStatus, TableSessionStatus } from '../types/db';
import { sendPaymentWhatsAppForSession } from './whatsapp.service';

let workerInterval: NodeJS.Timeout | null = null;
let isProcessingTick = false;

export async function schedulePaymentWhatsAppIfAllOrdersCompleted(sessionId: string) {
  const { data: session, error: sessionErr } = await supabase
    .from('table_sessions')
    .select('id, restaurant_id, status, payment_status, payment_method, whatsapp_sent_at')
    .eq('id', sessionId)
    .maybeSingle();

  if (sessionErr || !session) return;
  if (
    session.status !== TableSessionStatus.OPEN ||
    session.payment_status !== PaymentStatus.UNPAID ||
    session.payment_method !== PaymentMethod.ONLINE ||
    session.whatsapp_sent_at
  ) {
    return;
  }

  const { data: orders, error: ordersErr } = await supabase
    .from('orders')
    .select('id, status')
    .eq('session_id', sessionId)
    .neq('status', OrderStatus.CANCELLED);

  if (ordersErr || !orders || orders.length === 0) return;

  const allCompleted = orders.every((o) => o.status === OrderStatus.COMPLETED);
  if (!allCompleted) return;

  const { data: restaurant } = await supabase
    .from('restaurants')
    .select('payment_delay_minutes')
    .eq('id', session.restaurant_id)
    .maybeSingle();

  const delayMinutes = restaurant?.payment_delay_minutes ?? 5;
  const scheduledAt = new Date(Date.now() + delayMinutes * 60 * 1000).toISOString();

  await supabase
    .from('table_sessions')
    .update(withUpdatedAt({ whatsapp_scheduled_at: scheduledAt }))
    .eq('id', session.id);

  if (delayMinutes === 0) {
    try {
      await sendPaymentWhatsAppForSession(session.id);
    } catch (err) {
      console.error('Immediate WhatsApp send failed:', err);
    }
  }
}

async function processDueWhatsAppMessages() {
  if (isProcessingTick) return;
  isProcessingTick = true;

  try {
    const nowIso = new Date().toISOString();
    const { data: dueSessions, error } = await supabase
      .from('table_sessions')
      .select('id')
      .eq('status', TableSessionStatus.OPEN)
      .eq('payment_status', PaymentStatus.UNPAID)
      .eq('payment_method', PaymentMethod.ONLINE)
      .is('whatsapp_sent_at', null)
      .not('whatsapp_scheduled_at', 'is', null)
      .lte('whatsapp_scheduled_at', nowIso)
      .limit(20);

    if (error || !dueSessions || dueSessions.length === 0) {
      return;
    }

    for (const session of dueSessions) {
      try {
        await sendPaymentWhatsAppForSession(session.id);
      } catch (err) {
        console.error(`Failed processing due WhatsApp for session ${session.id}:`, err);
      }
    }
  } finally {
    isProcessingTick = false;
  }
}

export function startPaymentTimerWorker() {
  if (workerInterval) return;
  workerInterval = setInterval(() => {
    void processDueWhatsAppMessages();
  }, 15_000);
  console.log('Payment WhatsApp timer worker started (15s interval)');
}

export function stopPaymentTimerWorker() {
  if (workerInterval) {
    clearInterval(workerInterval);
    workerInterval = null;
  }
}
