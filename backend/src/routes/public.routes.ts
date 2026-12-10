import { Router } from 'express';
import { z } from 'zod';
import { supabase, withUpdatedAt } from '../config/supabase';
import { asyncHandler, HttpError } from '../middleware/errorHandler';
import { emitRestaurantEvent, emitSessionEvent } from '../services/socket.service';
import { OrderStatus, PaymentMethod, TableSessionStatus } from '../types/db';
import { generateOrderCode, normalizePhone } from '../utils/slug';

const router = Router();

const placeOrderSchema = z.object({
  slug: z.string().min(1),
  qrToken: z.string().min(1),
  customerName: z.string().trim().min(2, 'Please enter your name').max(80),
  customerPhone: z
    .string()
    .trim()
    .refine((val) => val.replace(/\D/g, '').length >= 10, {
      message: 'Please enter a valid 10-digit WhatsApp number',
    }),
  notes: z.string().trim().max(300).optional(),
  paymentMethod: z
    .enum([PaymentMethod.ONLINE, PaymentMethod.COUNTER, PaymentMethod.CASH])
    .optional()
    .default(PaymentMethod.ONLINE),
  items: z
    .array(
      z.object({
        menuItemId: z.string().uuid(),
        variantLabel: z.string().trim().max(40).optional(),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .min(1, 'Please add at least one item to your order'),
});

router.get(
  '/menu/:slug/:qrToken',
  asyncHandler(async (req, res) => {
    const { slug, qrToken } = req.params;

    const { data: restaurant, error: restErr } = await supabase
      .from('restaurants')
      .select('id, name, slug, address, phone, is_active, tax_percent, currency')
      .eq('slug', slug)
      .maybeSingle();

    if (restErr || !restaurant || !restaurant.is_active) {
      throw new HttpError(404, 'Restaurant not found or currently closed');
    }

    const { data: table, error: tableErr } = await supabase
      .from('restaurant_tables')
      .select('id, table_number, label, is_active')
      .eq('restaurant_id', restaurant.id)
      .eq('qr_token', qrToken)
      .maybeSingle();

    if (tableErr || !table || !table.is_active) {
      throw new HttpError(404, 'Invalid or inactive table QR code');
    }

    const { data: categories } = await supabase
      .from('menu_categories')
      .select('id, name, sort_order')
      .eq('restaurant_id', restaurant.id)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true });

    const { data: items } = await supabase
      .from('menu_items')
      .select(
        'id, category_id, name, description, price, variants, is_veg, image_url, is_available_today'
      )
      .eq('restaurant_id', restaurant.id)
      .eq('is_active', true)
      .order('name', { ascending: true });

    const { data: openSession } = await supabase
      .from('table_sessions')
      .select(
        'id, customer_name, customer_phone, payment_status, payment_method, whatsapp_sent_at, created_at'
      )
      .eq('restaurant_id', restaurant.id)
      .eq('table_id', table.id)
      .eq('status', TableSessionStatus.OPEN)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    res.json({
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        slug: restaurant.slug,
        address: restaurant.address,
        phone: restaurant.phone,
        taxPercent: Number(restaurant.tax_percent),
        currency: restaurant.currency,
      },
      table: {
        id: table.id,
        tableNumber: table.table_number,
        label: table.label || `Table ${table.table_number}`,
      },
      categories: (categories || []).map((c) => ({
        id: c.id,
        name: c.name,
        sortOrder: c.sort_order,
      })),
      items: (items || []).map((i) => ({
        id: i.id,
        categoryId: i.category_id,
        name: i.name,
        description: i.description,
        price: Number(i.price),
        variants: Array.isArray(i.variants)
          ? (i.variants as Array<{ label: string; price: number }>).map((v) => ({
              label: String(v.label),
              price: Number(v.price),
            }))
          : [],
        isVeg: i.is_veg,
        imageUrl: i.image_url,
        isAvailableToday: i.is_available_today,
      })),
      activeSession: openSession
        ? {
            id: openSession.id,
            customerName: openSession.customer_name,
            customerPhone: openSession.customer_phone,
            paymentStatus: openSession.payment_status,
            paymentMethod: openSession.payment_method,
            whatsappSentAt: openSession.whatsapp_sent_at,
          }
        : null,
    });
  })
);

router.post(
  '/orders',
  asyncHandler(async (req, res) => {
    const body = placeOrderSchema.parse(req.body);

    const { data: restaurant } = await supabase
      .from('restaurants')
      .select('id, name, is_active, tax_percent, currency')
      .eq('slug', body.slug)
      .maybeSingle();

    if (!restaurant || !restaurant.is_active) {
      throw new HttpError(404, 'Restaurant not found or inactive');
    }

    const { data: table } = await supabase
      .from('restaurant_tables')
      .select('id, table_number, label, is_active')
      .eq('restaurant_id', restaurant.id)
      .eq('qr_token', body.qrToken)
      .maybeSingle();

    if (!table || !table.is_active) {
      throw new HttpError(404, 'Invalid or inactive table QR code');
    }

    const requestedIds = Array.from(new Set(body.items.map((i) => i.menuItemId)));
    const { data: dbItems, error: itemsErr } = await supabase
      .from('menu_items')
      .select('id, name, price, variants, is_veg, is_active, is_available_today')
      .eq('restaurant_id', restaurant.id)
      .in('id', requestedIds);

    if (itemsErr || !dbItems || dbItems.length !== requestedIds.length) {
      throw new HttpError(400, 'One or more menu items are invalid');
    }

    const itemMap = new Map(dbItems.map((i) => [i.id, i]));
    let subtotal = 0;

    const orderItemDrafts = body.items.map((reqItem) => {
      const dbItem = itemMap.get(reqItem.menuItemId)!;
      if (!dbItem.is_active || !dbItem.is_available_today) {
        throw new HttpError(400, `"${dbItem.name}" is not available today`);
      }

      const dbVariants = Array.isArray(dbItem.variants)
        ? (dbItem.variants as Array<{ label: string; price: number }>).map((v) => ({
            label: String(v.label),
            price: Number(v.price),
          }))
        : [];

      let unitPrice = Number(dbItem.price);
      let itemName = dbItem.name;
      let variantLabel: string | null = null;

      if (dbVariants.length > 0) {
        const matched = dbVariants.find(
          (v) => v.label.toLowerCase() === (reqItem.variantLabel || '').toLowerCase()
        );
        if (!matched) {
          throw new HttpError(
            400,
            `Please select a valid portion for "${dbItem.name}" (${dbVariants
              .map((v) => v.label)
              .join(', ')})`
          );
        }
        unitPrice = matched.price;
        variantLabel = matched.label;
        itemName = `${dbItem.name} (${matched.label})`;
      }

      subtotal += unitPrice * reqItem.quantity;
      return {
        menu_item_id: dbItem.id,
        item_name: itemName,
        variant_label: variantLabel,
        unit_price: unitPrice,
        quantity: reqItem.quantity,
        is_veg: dbItem.is_veg,
      };
    });

    const taxRate = Number(restaurant.tax_percent) / 100;
    const taxAmount = Number((subtotal * taxRate).toFixed(2));
    const totalAmount = Number((subtotal + taxAmount).toFixed(2));
    const normalizedPhone = normalizePhone(body.customerPhone);

    // Reuse existing OPEN table session or start a new one
    let { data: session } = await supabase
      .from('table_sessions')
      .select('id')
      .eq('restaurant_id', restaurant.id)
      .eq('table_id', table.id)
      .eq('status', TableSessionStatus.OPEN)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!session) {
      const { data: newSession, error: sessErr } = await supabase
        .from('table_sessions')
        .insert({
          restaurant_id: restaurant.id,
          table_id: table.id,
          customer_name: body.customerName,
          customer_phone: normalizedPhone,
          payment_method: body.paymentMethod,
          status: TableSessionStatus.OPEN,
        })
        .select('id')
        .single();

      if (sessErr || !newSession) {
        throw new HttpError(500, `Failed creating table session: ${sessErr?.message}`);
      }
      session = newSession;
    } else {
      // Clear scheduled WhatsApp payment timer if customer orders additional items before closing
      await supabase
        .from('table_sessions')
        .update(
          withUpdatedAt({
            customer_name: body.customerName,
            customer_phone: normalizedPhone,
            payment_method: body.paymentMethod,
            whatsapp_scheduled_at: null,
          })
        )
        .eq('id', session.id);
    }

    const orderCode = generateOrderCode();
    const { data: createdOrder, error: orderErr } = await supabase
      .from('orders')
      .insert({
        order_code: orderCode,
        restaurant_id: restaurant.id,
        table_id: table.id,
        session_id: session.id,
        customer_name: body.customerName,
        customer_phone: normalizedPhone,
        status: OrderStatus.PENDING,
        notes: body.notes || null,
        subtotal: Number(subtotal.toFixed(2)),
        tax_amount: taxAmount,
        total_amount: totalAmount,
      })
      .select('*')
      .single();

    if (orderErr || !createdOrder) {
      throw new HttpError(500, `Failed placing order: ${orderErr?.message}`);
    }

    const { error: orderItemsErr } = await supabase.from('order_items').insert(
      orderItemDrafts.map((d) => ({
        ...d,
        order_id: createdOrder.id,
      }))
    );

    if (orderItemsErr) {
      await supabase.from('orders').delete().eq('id', createdOrder.id);
      throw new HttpError(500, `Failed saving order items: ${orderItemsErr.message}`);
    }

    const eventPayload = {
      orderId: createdOrder.id,
      orderCode: createdOrder.order_code,
      tableNumber: table.table_number,
      tableLabel: table.label || `Table ${table.table_number}`,
      sessionId: session.id,
      status: OrderStatus.PENDING,
    };

    emitRestaurantEvent(restaurant.id, 'order:created', eventPayload);
    emitSessionEvent(session.id, 'order:created', eventPayload);

    res.status(201).json({
      sessionId: session.id,
      order: {
        id: createdOrder.id,
        orderCode: createdOrder.order_code,
        status: createdOrder.status,
        subtotal: Number(createdOrder.subtotal),
        taxAmount: Number(createdOrder.tax_amount),
        totalAmount: Number(createdOrder.total_amount),
        createdAt: createdOrder.created_at,
      },
    });
  })
);

router.get(
  '/sessions/:sessionId',
  asyncHandler(async (req, res) => {
    const { data: session, error } = await supabase
      .from('table_sessions')
      .select(
        'id, restaurant_id, table_id, customer_name, customer_phone, status, payment_status, payment_method, whatsapp_scheduled_at, whatsapp_sent_at, paid_at, created_at, restaurants(name, currency, payment_qr_url, upi_id), restaurant_tables(table_number, label)'
      )
      .eq('id', req.params.sessionId)
      .maybeSingle();

    if (error || !session) {
      throw new HttpError(404, 'Session not found');
    }

    const { data: orders } = await supabase
      .from('orders')
      .select(
        'id, order_code, status, notes, subtotal, tax_amount, total_amount, created_at, completed_at, order_items(id, item_name, unit_price, quantity, is_veg)'
      )
      .eq('session_id', session.id)
      .order('created_at', { ascending: true });

    const restaurant = Array.isArray(session.restaurants)
      ? session.restaurants[0]
      : session.restaurants;
    const table = Array.isArray(session.restaurant_tables)
      ? session.restaurant_tables[0]
      : session.restaurant_tables;

    const validOrders = (orders || []).filter((o) => o.status !== OrderStatus.CANCELLED);
    const grandTotal = validOrders.reduce((acc, o) => acc + Number(o.total_amount), 0);

    res.json({
      session: {
        id: session.id,
        customerName: session.customer_name,
        customerPhone: session.customer_phone,
        status: session.status,
        paymentStatus: session.payment_status,
        paymentMethod: session.payment_method,
        whatsappScheduledAt: session.whatsapp_scheduled_at,
        whatsappSentAt: session.whatsapp_sent_at,
        paidAt: session.paid_at,
        createdAt: session.created_at,
        grandTotal: Number(grandTotal.toFixed(2)),
        restaurantName: restaurant?.name ?? '',
        currency: restaurant?.currency ?? 'INR',
        paymentQrUrl: session.whatsapp_sent_at ? restaurant?.payment_qr_url ?? null : null,
        upiId: session.whatsapp_sent_at ? restaurant?.upi_id ?? null : null,
        tableLabel: table?.label || `Table ${table?.table_number ?? ''}`,
      },
      orders: (orders || []).map((o) => ({
        id: o.id,
        orderCode: o.order_code,
        status: o.status,
        notes: o.notes,
        subtotal: Number(o.subtotal),
        taxAmount: Number(o.tax_amount),
        totalAmount: Number(o.total_amount),
        createdAt: o.created_at,
        completedAt: o.completed_at,
        items: (o.order_items || []).map((i) => ({
          id: i.id,
          itemName: i.item_name,
          unitPrice: Number(i.unit_price),
          quantity: i.quantity,
          isVeg: i.is_veg,
        })),
      })),
    });
  })
);

export default router;
