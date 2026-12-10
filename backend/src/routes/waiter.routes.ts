import { Router } from 'express';
import { supabase, withUpdatedAt } from '../config/supabase';
import { requireAuth, requireRestaurantScope, requireRole } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/errorHandler';
import { schedulePaymentWhatsAppIfAllOrdersCompleted } from '../services/paymentTimer.service';
import { emitRestaurantEvent, emitSessionEvent } from '../services/socket.service';
import { OrderStatus, Role } from '../types/db';

const router = Router();

router.use(
  requireAuth,
  requireRole(Role.WAITER, Role.RESTRO_ADMIN),
  requireRestaurantScope
);

router.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;

    const { data: orders, error } = await supabase
      .from('orders')
      .select(
        'id, order_code, table_id, session_id, customer_name, status, notes, total_amount, ready_at, completed_at, created_at, served_by_id, restaurant_tables(table_number, label), users!orders_served_by_id_fkey(id, name), order_items(id, item_name, quantity, is_veg)'
      )
      .eq('restaurant_id', restaurantId)
      .in('status', [OrderStatus.READY, OrderStatus.COMPLETED])
      .order('created_at', { ascending: false })
      .limit(60);

    if (error) {
      throw new HttpError(500, `Failed loading waiter orders: ${error.message}`);
    }

    const formatted = (orders || []).map((o) => {
      const table = Array.isArray(o.restaurant_tables)
        ? o.restaurant_tables[0]
        : o.restaurant_tables;
      const waiter = Array.isArray(o.users) ? o.users[0] : o.users;
      return {
        id: o.id,
        orderCode: o.order_code,
        tableId: o.table_id,
        tableNumber: table?.table_number ?? 0,
        tableLabel: table?.label ?? `Table ${table?.table_number ?? ''}`,
        sessionId: o.session_id,
        customerName: o.customer_name,
        status: o.status,
        notes: o.notes,
        totalAmount: Number(o.total_amount),
        readyAt: o.ready_at,
        completedAt: o.completed_at,
        createdAt: o.created_at,
        servedBy: waiter ? { id: waiter.id, name: waiter.name } : null,
        items: (o.order_items || []).map((item) => ({
          id: item.id,
          itemName: item.item_name,
          quantity: item.quantity,
          isVeg: item.is_veg,
        })),
      };
    });

    res.json({ orders: formatted });
  })
);

router.patch(
  '/orders/:orderId/complete',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;

    const { data: order, error: findErr } = await supabase
      .from('orders')
      .select('id, order_code, status, session_id')
      .eq('id', req.params.orderId)
      .eq('restaurant_id', restaurantId)
      .maybeSingle();

    if (findErr || !order) {
      throw new HttpError(404, 'Order not found');
    }

    if (order.status !== OrderStatus.READY) {
      throw new HttpError(400, 'Only READY orders can be served and marked COMPLETED');
    }

    const nowIso = new Date().toISOString();
    const { data: updated, error: updateErr } = await supabase
      .from('orders')
      .update(
        withUpdatedAt({
          status: OrderStatus.COMPLETED,
          served_by_id: req.user!.id,
          completed_at: nowIso,
        })
      )
      .eq('id', order.id)
      .select('id, order_code, status, session_id, completed_at, served_by_id')
      .single();

    if (updateErr || !updated) {
      throw new HttpError(500, `Failed completing order: ${updateErr?.message}`);
    }

    // Schedule WhatsApp payment QR after X minutes if all orders in this session are served
    await schedulePaymentWhatsAppIfAllOrdersCompleted(updated.session_id);

    const eventPayload = {
      orderId: updated.id,
      orderCode: updated.order_code,
      status: updated.status,
      sessionId: updated.session_id,
      servedByName: req.user!.name,
    };

    emitRestaurantEvent(restaurantId, 'order:updated', eventPayload);
    emitSessionEvent(updated.session_id, 'order:updated', eventPayload);

    res.json({ order: updated });
  })
);

export default router;
