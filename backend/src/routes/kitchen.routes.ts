import { Router } from 'express';
import { z } from 'zod';
import { supabase, withUpdatedAt } from '../config/supabase';
import { requireAuth, requireRestaurantScope, requireRole } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/errorHandler';
import { emitRestaurantEvent, emitSessionEvent } from '../services/socket.service';
import { OrderStatus, Role } from '../types/db';

const router = Router();

router.use(
  requireAuth,
  requireRole(Role.KITCHEN, Role.RESTRO_ADMIN),
  requireRestaurantScope
);

const updateStatusSchema = z.object({
  status: z.enum([OrderStatus.PROCESSING, OrderStatus.READY]),
  kitchenStaffId: z.string().uuid().optional(),
});

router.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;

    const [{ data: orders, error }, { data: staffRows }] = await Promise.all([
      supabase
        .from('orders')
        .select(
          'id, order_code, table_id, session_id, customer_name, status, notes, subtotal, tax_amount, total_amount, prepared_by_id, processing_at, ready_at, created_at, restaurant_tables(table_number, label), order_items(id, item_name, unit_price, quantity, is_veg)'
        )
        .eq('restaurant_id', restaurantId)
        .in('status', [OrderStatus.PENDING, OrderStatus.PROCESSING, OrderStatus.READY])
        .order('created_at', { ascending: true }),
      supabase
        .from('users')
        .select('id, name, email, is_active')
        .eq('restaurant_id', restaurantId)
        .eq('role', Role.KITCHEN)
        .order('name', { ascending: true }),
    ]);

    if (error) {
      throw new HttpError(500, `Failed loading kitchen orders: ${error.message}`);
    }

    const staffMap = new Map(
      (staffRows || []).map((s) => [s.id, { id: s.id, name: s.name }])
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
        preparedBy: o.prepared_by_id ? staffMap.get(o.prepared_by_id) ?? null : null,
        processingAt: o.processing_at,
        readyAt: o.ready_at,
        createdAt: o.created_at,
        items: (o.order_items || []).map((item) => ({
          id: item.id,
          itemName: item.item_name,
          unitPrice: Number(item.unit_price),
          quantity: item.quantity,
          isVeg: item.is_veg,
        })),
      };
    });

    res.json({
      orders: formatted,
      kitchenStaff: (staffRows || []).map((s) => ({
        id: s.id,
        name: s.name,
        email: s.email,
        isActive: s.is_active,
      })),
    });
  })
);

router.patch(
  '/orders/:orderId/status',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const { status: nextStatus, kitchenStaffId } = updateStatusSchema.parse(req.body);

    const { data: order, error: findErr } = await supabase
      .from('orders')
      .select('id, status, session_id, restaurant_id, prepared_by_id')
      .eq('id', req.params.orderId)
      .eq('restaurant_id', restaurantId)
      .maybeSingle();

    if (findErr || !order) {
      throw new HttpError(404, 'Order not found');
    }

    if (nextStatus === OrderStatus.PROCESSING && order.status !== OrderStatus.PENDING) {
      throw new HttpError(400, 'Only PENDING orders can be moved to PROCESSING');
    }
    if (
      nextStatus === OrderStatus.READY &&
      order.status !== OrderStatus.PROCESSING &&
      order.status !== OrderStatus.PENDING
    ) {
      throw new HttpError(400, 'Only PENDING or PROCESSING orders can be marked READY');
    }

    let effectiveStaffId = order.prepared_by_id ?? (req.user!.role === Role.KITCHEN ? req.user!.id : null);
    if (req.user!.role === Role.RESTRO_ADMIN && kitchenStaffId) {
      const { data: staffRow } = await supabase
        .from('users')
        .select('id')
        .eq('id', kitchenStaffId)
        .eq('restaurant_id', restaurantId)
        .eq('role', Role.KITCHEN)
        .maybeSingle();
      if (!staffRow) {
        throw new HttpError(400, 'Invalid kitchen staff selection');
      }
      effectiveStaffId = staffRow.id;
    } else if (req.user!.role === Role.KITCHEN) {
      effectiveStaffId = req.user!.id;
    }

    const nowIso = new Date().toISOString();
    const updateData =
      nextStatus === OrderStatus.PROCESSING
        ? {
            status: OrderStatus.PROCESSING,
            processing_at: nowIso,
            prepared_by_id: effectiveStaffId,
          }
        : {
            status: OrderStatus.READY,
            processing_at: order.status === OrderStatus.PENDING ? nowIso : undefined,
            ready_at: nowIso,
            prepared_by_id: effectiveStaffId,
          };

    const { data: updated, error: updateErr } = await supabase
      .from('orders')
      .update(withUpdatedAt(updateData))
      .eq('id', order.id)
      .select('id, order_code, status, session_id, processing_at, ready_at, prepared_by_id')
      .single();

    if (updateErr || !updated) {
      throw new HttpError(500, `Failed updating order status: ${updateErr?.message}`);
    }

    const eventPayload = {
      orderId: updated.id,
      orderCode: updated.order_code,
      status: updated.status,
      sessionId: updated.session_id,
    };

    emitRestaurantEvent(restaurantId, 'order:updated', eventPayload);
    emitSessionEvent(updated.session_id, 'order:updated', eventPayload);

    res.json({ order: updated });
  })
);

export default router;
