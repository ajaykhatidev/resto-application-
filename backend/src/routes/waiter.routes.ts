import { Router } from 'express';
import { z } from 'zod';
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

const completeOrderSchema = z.object({
  waiterId: z.string().uuid().optional(),
});

router.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;

    const [{ data: orders, error }, { data: waiterRows }] = await Promise.all([
      supabase
        .from('orders')
        .select(
          'id, order_code, table_id, session_id, customer_name, status, notes, total_amount, ready_at, completed_at, created_at, served_by_id, restaurant_tables(table_number, label), order_items(id, item_name, quantity, is_veg)'
        )
        .eq('restaurant_id', restaurantId)
        .in('status', [OrderStatus.READY, OrderStatus.COMPLETED])
        .order('created_at', { ascending: false })
        .limit(80),
      supabase
        .from('users')
        .select('id, name, email, is_active')
        .eq('restaurant_id', restaurantId)
        .eq('role', Role.WAITER)
        .order('name', { ascending: true }),
    ]);

    if (error) {
      throw new HttpError(500, `Failed loading waiter orders: ${error.message}`);
    }

    const waiterMap = new Map(
      (waiterRows || []).map((w) => [w.id, { id: w.id, name: w.name }])
    );

    const formatted = (orders || []).map((o) => {
      const table = Array.isArray(o.restaurant_tables)
        ? o.restaurant_tables[0]
        : o.restaurant_tables;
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
        servedBy: o.served_by_id ? waiterMap.get(o.served_by_id) ?? null : null,
        items: (o.order_items || []).map((item) => ({
          id: item.id,
          itemName: item.item_name,
          quantity: item.quantity,
          isVeg: item.is_veg,
        })),
      };
    });

    res.json({
      orders: formatted,
      waiters: (waiterRows || []).map((w) => ({
        id: w.id,
        name: w.name,
        email: w.email,
        isActive: w.is_active,
      })),
    });
  })
);

router.patch(
  '/orders/:orderId/complete',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const body = completeOrderSchema.parse(req.body ?? {});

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

    let servedById = req.user!.id;
    let servedByName = req.user!.name;

    if (req.user!.role === Role.RESTRO_ADMIN && body.waiterId) {
      const { data: waiterRow } = await supabase
        .from('users')
        .select('id, name')
        .eq('id', body.waiterId)
        .eq('restaurant_id', restaurantId)
        .eq('role', Role.WAITER)
        .maybeSingle();
      if (!waiterRow) {
        throw new HttpError(400, 'Invalid waiter selection');
      }
      servedById = waiterRow.id;
      servedByName = waiterRow.name;
    }

    const nowIso = new Date().toISOString();
    const { data: updated, error: updateErr } = await supabase
      .from('orders')
      .update(
        withUpdatedAt({
          status: OrderStatus.COMPLETED,
          served_by_id: servedById,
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
      servedByName,
    };

    emitRestaurantEvent(restaurantId, 'order:updated', eventPayload);
    emitSessionEvent(updated.session_id, 'order:updated', eventPayload);

    res.json({ order: updated });
  })
);

export default router;
