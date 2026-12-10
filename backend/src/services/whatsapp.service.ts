import { env } from '../config/env';
import { supabase, withUpdatedAt } from '../config/supabase';
import { OrderStatus } from '../types/db';
import { normalizePhone } from '../utils/slug';
import { emitRestaurantEvent, emitSessionEvent } from './socket.service';

interface SessionWithOrders {
  id: string;
  restaurant_id: string;
  table_id: string;
  customer_name: string;
  customer_phone: string;
  payment_status: string;
  restaurants: {
    id: string;
    name: string;
    currency: string;
    payment_qr_url: string | null;
    upi_id: string | null;
  } | null;
  restaurant_tables: {
    table_number: number;
    label: string | null;
  } | null;
}

function buildAbsoluteMediaUrl(relativeOrAbsoluteUrl: string | null): string | null {
  if (!relativeOrAbsoluteUrl) return null;
  if (relativeOrAbsoluteUrl.startsWith('http://') || relativeOrAbsoluteUrl.startsWith('https://')) {
    return relativeOrAbsoluteUrl;
  }
  const base = env.BACKEND_PUBLIC_URL.replace(/\/+$/, '');
  const pathPart = relativeOrAbsoluteUrl.startsWith('/')
    ? relativeOrAbsoluteUrl
    : `/${relativeOrAbsoluteUrl}`;
  return `${base}${pathPart}`;
}

export async function sendPaymentWhatsAppForSession(sessionId: string) {
  const { data: sessionRaw, error: sessionErr } = await supabase
    .from('table_sessions')
    .select(
      'id, restaurant_id, table_id, customer_name, customer_phone, payment_status, restaurants(id, name, currency, payment_qr_url, upi_id), restaurant_tables(table_number, label)'
    )
    .eq('id', sessionId)
    .maybeSingle();

  if (sessionErr || !sessionRaw) {
    throw new Error(`Session not found (${sessionId})`);
  }

  const session = sessionRaw as unknown as SessionWithOrders;
  const restaurant = Array.isArray(session.restaurants)
    ? session.restaurants[0]
    : session.restaurants;
  const table = Array.isArray(session.restaurant_tables)
    ? session.restaurant_tables[0]
    : session.restaurant_tables;

  if (!restaurant) {
    throw new Error('Restaurant record missing for session');
  }

  const { data: orders, error: ordersErr } = await supabase
    .from('orders')
    .select('id, order_code, status, subtotal, tax_amount, total_amount, order_items(item_name, unit_price, quantity)')
    .eq('session_id', sessionId)
    .neq('status', OrderStatus.CANCELLED)
    .order('created_at', { ascending: true });

  if (ordersErr) {
    throw new Error(`Failed loading session orders: ${ordersErr.message}`);
  }

  const activeOrders = orders || [];
  if (activeOrders.length === 0) {
    throw new Error('Cannot send payment bill for a session with no active orders');
  }

  let grandTotal = 0;
  const itemLines: string[] = [];

  for (const order of activeOrders) {
    grandTotal += Number(order.total_amount || 0);
    const items = (order.order_items || []) as Array<{
      item_name: string;
      unit_price: number;
      quantity: number;
    }>;
    for (const item of items) {
      const lineTotal = (Number(item.unit_price) * item.quantity).toFixed(2);
      itemLines.push(`• ${item.item_name} x${item.quantity} = ${restaurant.currency} ${lineTotal}`);
    }
  }

  const qrPublicUrl = buildAbsoluteMediaUrl(restaurant.payment_qr_url);
  const tableLabel = table?.label || `Table ${table?.table_number ?? ''}`;

  const messageLines = [
    `Hello ${session.customer_name}, thank you for dining at *${restaurant.name}* (${tableLabel})!`,
    '',
    '*Your Bill Summary:*',
    ...itemLines,
    '',
    `*Total Payable (incl. tax): ${restaurant.currency} ${grandTotal.toFixed(2)}*`,
  ];

  if (restaurant.upi_id) {
    messageLines.push(`UPI ID: ${restaurant.upi_id}`);
  }
  if (qrPublicUrl) {
    messageLines.push(`Scan the attached Payment QR (or open: ${qrPublicUrl}) to pay.`);
  } else {
    messageLines.push('Please pay at the counter or request the payment QR from your waiter.');
  }

  const message = messageLines.join('\n');
  const recipientPhone = normalizePhone(session.customer_phone);

  let status: 'SENT' | 'MOCKED' | 'FAILED' = 'MOCKED';
  let errorMessage: string | null = null;

  if (env.WHATSAPP_PROVIDER === 'meta') {
    if (!env.WHATSAPP_PHONE_NUMBER_ID || !env.WHATSAPP_ACCESS_TOKEN) {
      status = 'FAILED';
      errorMessage = 'Meta WhatsApp credentials are missing in .env';
    } else {
      try {
        const endpoint = `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
        const payload = qrPublicUrl
          ? {
              messaging_product: 'whatsapp',
              to: recipientPhone,
              type: 'image',
              image: {
                link: qrPublicUrl,
                caption: message,
              },
            }
          : {
              messaging_product: 'whatsapp',
              to: recipientPhone,
              type: 'text',
              text: { body: message },
            };

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          const errText = await response.text();
          status = 'FAILED';
          errorMessage = `Meta API (${response.status}): ${errText}`;
        } else {
          status = 'SENT';
        }
      } catch (err) {
        status = 'FAILED';
        errorMessage = err instanceof Error ? err.message : 'Unknown Meta API error';
      }
    }
  } else {
    console.log('\n--- [MOCK WHATSAPP PAYMENT MESSAGE] ---');
    console.log(`To: +${recipientPhone}`);
    console.log(`QR Image: ${qrPublicUrl ?? 'None uploaded'}`);
    console.log(message);
    console.log('---------------------------------------\n');
  }

  const nowIso = new Date().toISOString();

  await supabase.from('whatsapp_logs').insert({
    restaurant_id: restaurant.id,
    session_id: session.id,
    recipient_phone: recipientPhone,
    message,
    qr_image_url: qrPublicUrl,
    provider: env.WHATSAPP_PROVIDER,
    status,
    error_message: errorMessage,
  });

  if (status !== 'FAILED') {
    await supabase
      .from('table_sessions')
      .update(
        withUpdatedAt({
          whatsapp_sent_at: nowIso,
          whatsapp_message: message,
        })
      )
      .eq('id', session.id);
  }

  emitRestaurantEvent(restaurant.id, 'whatsapp:sent', {
    sessionId: session.id,
    status,
    recipientPhone,
    sentAt: nowIso,
    errorMessage,
  });
  emitSessionEvent(session.id, 'session:updated', { sessionId: session.id });

  return { status, errorMessage, recipientPhone, message, qrImageUrl: qrPublicUrl };
}
