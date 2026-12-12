import crypto from 'crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import QRCode from 'qrcode';
import { z } from 'zod';
import { env } from '../config/env';
import { supabase, withUpdatedAt } from '../config/supabase';
import { requireAuth, requireRestaurantScope, requireRole } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/errorHandler';
import { uploadImage } from '../middleware/upload';
import {
  emitPublicMenuEvent,
  emitRestaurantEvent,
  emitSessionEvent,
} from '../services/socket.service';
import {
  sendBroadcastWhatsAppBatch,
  sendPaymentWhatsAppForSession,
} from '../services/whatsapp.service';
import { OrderStatus, PaymentMethod, PaymentStatus, Role, TableSessionStatus } from '../types/db';
import { normalizePhone } from '../utils/slug';

const router = Router();

router.use(requireAuth, requireRole(Role.RESTRO_ADMIN), requireRestaurantScope);

const updateSettingsSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  address: z.string().max(300).nullable().optional(),
  phone: z.string().max(30).nullable().optional(),
  upiId: z.string().max(120).nullable().optional(),
  paymentDelayMinutes: z.coerce.number().int().min(0).max(180).optional(),
  taxPercent: z.coerce.number().min(0).max(50).optional(),
  currency: z.string().min(2).max(10).optional(),
});

const createStaffSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  role: z.enum([Role.KITCHEN, Role.WAITER]),
});

const bulkTablesSchema = z.object({
  tableCount: z.coerce.number().int().min(1).max(200),
});

const singleTableSchema = z.object({
  tableNumber: z.coerce.number().int().min(1).max(500),
  label: z.string().max(60).optional(),
});

const updateTableSchema = z.object({
  label: z.string().max(60).optional(),
  isActive: z.boolean().optional(),
  regenerateQr: z.boolean().optional(),
});

const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  sortOrder: z.coerce.number().int().optional().default(0),
});

const menuVariantSchema = z.object({
  label: z.string().trim().min(1).max(40),
  price: z.coerce.number().min(0),
});

const variantsFieldSchema = z.preprocess((v) => {
  if (typeof v === 'string') {
    const trimmed = v.trim();
    return trimmed ? JSON.parse(trimmed) : [];
  }
  return v;
}, z.array(menuVariantSchema).max(10));

const createMenuItemSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  description: z.string().max(300).optional(),
  price: z.coerce.number().min(0).optional().default(0),
  variants: variantsFieldSchema.optional().default([]),
  isVeg: z.preprocess(
    (v) => (v === 'true' ? true : v === 'false' ? false : v),
    z.boolean().default(true)
  ),
  isAvailableToday: z.preprocess(
    (v) => (v === 'true' ? true : v === 'false' ? false : v),
    z.boolean().default(true)
  ),
});

const updateMenuItemSchema = createMenuItemSchema.partial();

function normalizeVariants(raw: unknown): Array<{ label: string; price: number }> {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((v) => ({
      label: String((v as { label?: unknown }).label || '').trim(),
      price: Number((v as { price?: unknown }).price ?? 0),
    }))
    .filter((v) => v.label.length > 0 && Number.isFinite(v.price) && v.price >= 0);
}

const toggleAvailabilitySchema = z.object({
  isAvailableToday: z.boolean(),
});

/* ---------------- SETTINGS ---------------- */

router.get(
  '/settings',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const { data, error } = await supabase
      .from('restaurants')
      .select('*')
      .eq('id', restaurantId)
      .single();

    if (error || !data) {
      throw new HttpError(404, 'Restaurant not found');
    }

    res.json({
      restaurant: {
        id: data.id,
        name: data.name,
        slug: data.slug,
        address: data.address,
        phone: data.phone,
        paymentQrUrl: data.payment_qr_url,
        upiId: data.upi_id,
        paymentDelayMinutes: data.payment_delay_minutes,
        taxPercent: Number(data.tax_percent),
        currency: data.currency,
      },
    });
  })
);

router.patch(
  '/settings',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const body = updateSettingsSchema.parse(req.body);

    const updatePayload: Record<string, unknown> = {};
    if (body.name !== undefined) updatePayload.name = body.name.trim();
    if (body.address !== undefined) updatePayload.address = body.address;
    if (body.phone !== undefined) updatePayload.phone = body.phone;
    if (body.upiId !== undefined) updatePayload.upi_id = body.upiId;
    if (body.paymentDelayMinutes !== undefined)
      updatePayload.payment_delay_minutes = body.paymentDelayMinutes;
    if (body.taxPercent !== undefined) updatePayload.tax_percent = body.taxPercent;
    if (body.currency !== undefined) updatePayload.currency = body.currency.toUpperCase();

    const { data, error } = await supabase
      .from('restaurants')
      .update(withUpdatedAt(updatePayload))
      .eq('id', restaurantId)
      .select('*')
      .single();

    if (error || !data) {
      throw new HttpError(500, `Failed updating settings: ${error?.message}`);
    }

    res.json({
      restaurant: {
        id: data.id,
        name: data.name,
        slug: data.slug,
        address: data.address,
        phone: data.phone,
        paymentQrUrl: data.payment_qr_url,
        upiId: data.upi_id,
        paymentDelayMinutes: data.payment_delay_minutes,
        taxPercent: Number(data.tax_percent),
        currency: data.currency,
      },
    });
  })
);

router.post(
  '/settings/payment-qr',
  uploadImage.single('qr'),
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    if (!req.file) {
      throw new HttpError(400, 'Please upload a Payment QR image file');
    }

    const paymentQrUrl = `/uploads/qr/${req.file.filename}`;
    const { data, error } = await supabase
      .from('restaurants')
      .update(withUpdatedAt({ payment_qr_url: paymentQrUrl }))
      .eq('id', restaurantId)
      .select('payment_qr_url')
      .single();

    if (error || !data) {
      throw new HttpError(500, `Failed saving payment QR: ${error?.message}`);
    }

    res.json({ paymentQrUrl: data.payment_qr_url });
  })
);

/* ---------------- STAFF (KITCHEN & WAITER) ---------------- */

router.get(
  '/staff',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const { data, error } = await supabase
      .from('users')
      .select('id, name, email, role, is_active, created_at')
      .eq('restaurant_id', restaurantId)
      .in('role', [Role.KITCHEN, Role.WAITER])
      .order('created_at', { ascending: false });

    if (error) {
      throw new HttpError(500, `Failed fetching staff: ${error.message}`);
    }

    res.json({
      staff: (data || []).map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        isActive: u.is_active,
        createdAt: u.created_at,
      })),
    });
  })
);

router.post(
  '/staff',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const body = createStaffSchema.parse(req.body);
    const email = body.email.trim().toLowerCase();

    const { data: existing } = await supabase
      .from('users')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    if (existing) {
      throw new HttpError(409, 'Email is already registered');
    }

    const passwordHash = await bcrypt.hash(body.password, 12);
    const { data, error } = await supabase
      .from('users')
      .insert({
        name: body.name.trim(),
        email,
        password_hash: passwordHash,
        role: body.role,
        is_active: true,
        restaurant_id: restaurantId,
      })
      .select('id, name, email, role, is_active, created_at')
      .single();

    if (error || !data) {
      throw new HttpError(500, `Failed creating staff user: ${error?.message}`);
    }

    res.status(201).json({
      staff: {
        id: data.id,
        name: data.name,
        email: data.email,
        role: data.role,
        isActive: data.is_active,
        createdAt: data.created_at,
      },
    });
  })
);

const updateStaffSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  role: z.enum([Role.KITCHEN, Role.WAITER]),
  password: z.string().min(6).max(100).optional().or(z.literal('')),
});

router.get(
  '/staff/:id',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const { data, error } = await supabase
      .from('users')
      .select('id, name, email, role, is_active, created_at')
      .eq('id', req.params.id)
      .eq('restaurant_id', restaurantId)
      .in('role', [Role.KITCHEN, Role.WAITER])
      .maybeSingle();

    if (error || !data) {
      throw new HttpError(404, 'Staff member not found');
    }

    res.json({
      staff: {
        id: data.id,
        name: data.name,
        email: data.email,
        role: data.role,
        isActive: data.is_active,
        createdAt: data.created_at,
      },
    });
  })
);

router.patch(
  '/staff/:id',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const body = updateStaffSchema.parse(req.body);
    const normalizedEmail = body.email.trim().toLowerCase();

    const { data: existing, error: findErr } = await supabase
      .from('users')
      .select('id, email')
      .eq('id', req.params.id)
      .eq('restaurant_id', restaurantId)
      .in('role', [Role.KITCHEN, Role.WAITER])
      .maybeSingle();

    if (findErr || !existing) {
      throw new HttpError(404, 'Staff member not found');
    }

    if (normalizedEmail !== existing.email) {
      const { data: emailOwner } = await supabase
        .from('users')
        .select('id')
        .eq('email', normalizedEmail)
        .maybeSingle();
      if (emailOwner && emailOwner.id !== existing.id) {
        throw new HttpError(409, 'Email is already registered to another user');
      }
    }

    const updatePayload: Record<string, unknown> = {
      name: body.name.trim(),
      email: normalizedEmail,
      role: body.role,
    };

    if (body.password && body.password.length >= 6) {
      updatePayload.password_hash = await bcrypt.hash(body.password, 12);
      updatePayload.refresh_token_hash = null;
    }

    const { data, error } = await supabase
      .from('users')
      .update(withUpdatedAt(updatePayload))
      .eq('id', existing.id)
      .select('id, name, email, role, is_active, created_at')
      .single();

    if (error || !data) {
      throw new HttpError(500, `Failed updating staff member: ${error?.message}`);
    }

    res.json({
      staff: {
        id: data.id,
        name: data.name,
        email: data.email,
        role: data.role,
        isActive: data.is_active,
        createdAt: data.created_at,
      },
    });
  })
);

router.patch(
  '/staff/:id/status',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);

    const { data, error } = await supabase
      .from('users')
      .update(withUpdatedAt({ is_active: isActive }))
      .eq('id', req.params.id)
      .eq('restaurant_id', restaurantId)
      .in('role', [Role.KITCHEN, Role.WAITER])
      .select('id, is_active')
      .maybeSingle();

    if (error || !data) {
      throw new HttpError(404, 'Staff member not found');
    }

    res.json({ id: data.id, isActive: data.is_active });
  })
);

router.patch(
  '/staff/:id/password',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const { password } = z.object({ password: z.string().min(6).max(100) }).parse(req.body);
    const passwordHash = await bcrypt.hash(password, 12);

    const { data, error } = await supabase
      .from('users')
      .update(withUpdatedAt({ password_hash: passwordHash, refresh_token_hash: null }))
      .eq('id', req.params.id)
      .eq('restaurant_id', restaurantId)
      .in('role', [Role.KITCHEN, Role.WAITER])
      .select('id')
      .maybeSingle();

    if (error || !data) {
      throw new HttpError(404, 'Staff member not found');
    }

    res.json({ message: 'Password updated' });
  })
);

/* ---------------- TABLES & QR CODES ---------------- */

async function formatTableWithQr(
  restaurantSlug: string,
  table: {
    id: string;
    table_number: number;
    label: string | null;
    qr_token: string;
    is_active: boolean;
  }
) {
  const baseUrl = env.FRONTEND_URL.replace(/\/+$/, '');
  const menuUrl = `${baseUrl}/menu/${restaurantSlug}/${table.qr_token}`;
  const qrDataUrl = await QRCode.toDataURL(menuUrl, { width: 320, margin: 2 });

  return {
    id: table.id,
    tableNumber: table.table_number,
    label: table.label || `Table ${table.table_number}`,
    qrToken: table.qr_token,
    isActive: table.is_active,
    menuUrl,
    qrDataUrl,
  };
}

router.get(
  '/tables',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const { data: restro } = await supabase
      .from('restaurants')
      .select('slug')
      .eq('id', restaurantId)
      .single();

    const { data: tables, error } = await supabase
      .from('restaurant_tables')
      .select('id, table_number, label, qr_token, is_active')
      .eq('restaurant_id', restaurantId)
      .order('table_number', { ascending: true });

    if (error) {
      throw new HttpError(500, `Failed fetching tables: ${error.message}`);
    }

    const formatted = await Promise.all(
      (tables || []).map((t) => formatTableWithQr(restro!.slug, t))
    );

    res.json({ tables: formatted });
  })
);

router.post(
  '/tables/bulk',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const { tableCount } = bulkTablesSchema.parse(req.body);

    const { data: existingTables } = await supabase
      .from('restaurant_tables')
      .select('id, table_number')
      .eq('restaurant_id', restaurantId);

    const existingNums = new Set((existingTables || []).map((t) => t.table_number));
    const toInsert = [];

    for (let num = 1; num <= tableCount; num++) {
      if (!existingNums.has(num)) {
        toInsert.push({
          restaurant_id: restaurantId,
          table_number: num,
          label: `Table ${num}`,
          qr_token: crypto.randomBytes(10).toString('hex'),
          is_active: true,
        });
      }
    }

    if (toInsert.length > 0) {
      const { error } = await supabase.from('restaurant_tables').insert(toInsert);
      if (error) {
        throw new HttpError(500, `Failed creating tables: ${error.message}`);
      }
    }

    // Activate tables 1..tableCount and deactivate tables above tableCount
    await supabase
      .from('restaurant_tables')
      .update(withUpdatedAt({ is_active: true }))
      .eq('restaurant_id', restaurantId)
      .lte('table_number', tableCount);

    await supabase
      .from('restaurant_tables')
      .update(withUpdatedAt({ is_active: false }))
      .eq('restaurant_id', restaurantId)
      .gt('table_number', tableCount);

    res.json({ message: `Configured ${tableCount} tables`, createdCount: toInsert.length });
  })
);

router.post(
  '/tables',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const body = singleTableSchema.parse(req.body);

    const { data: existing } = await supabase
      .from('restaurant_tables')
      .select('id')
      .eq('restaurant_id', restaurantId)
      .eq('table_number', body.tableNumber)
      .maybeSingle();

    if (existing) {
      throw new HttpError(409, `Table ${body.tableNumber} already exists`);
    }

    const { data: restro } = await supabase
      .from('restaurants')
      .select('slug')
      .eq('id', restaurantId)
      .single();

    const { data, error } = await supabase
      .from('restaurant_tables')
      .insert({
        restaurant_id: restaurantId,
        table_number: body.tableNumber,
        label: body.label?.trim() || `Table ${body.tableNumber}`,
        qr_token: crypto.randomBytes(10).toString('hex'),
        is_active: true,
      })
      .select('id, table_number, label, qr_token, is_active')
      .single();

    if (error || !data) {
      throw new HttpError(500, `Failed creating table: ${error?.message}`);
    }

    const formatted = await formatTableWithQr(restro!.slug, data);
    res.status(201).json({ table: formatted });
  })
);

router.patch(
  '/tables/:id',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const body = updateTableSchema.parse(req.body);

    const updatePayload: Record<string, unknown> = {};
    if (body.label !== undefined) updatePayload.label = body.label.trim();
    if (body.isActive !== undefined) updatePayload.is_active = body.isActive;
    if (body.regenerateQr) updatePayload.qr_token = crypto.randomBytes(10).toString('hex');

    const { data, error } = await supabase
      .from('restaurant_tables')
      .update(withUpdatedAt(updatePayload))
      .eq('id', req.params.id)
      .eq('restaurant_id', restaurantId)
      .select('id, table_number, label, qr_token, is_active')
      .maybeSingle();

    if (error || !data) {
      throw new HttpError(404, 'Table not found');
    }

    const { data: restro } = await supabase
      .from('restaurants')
      .select('slug')
      .eq('id', restaurantId)
      .single();

    const formatted = await formatTableWithQr(restro!.slug, data);
    res.json({ table: formatted });
  })
);

router.delete(
  '/tables/:id',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;

    const { data: openSession } = await supabase
      .from('table_sessions')
      .select('id')
      .eq('restaurant_id', restaurantId)
      .eq('table_id', req.params.id)
      .eq('status', TableSessionStatus.OPEN)
      .limit(1)
      .maybeSingle();

    if (openSession) {
      throw new HttpError(
        400,
        'Cannot remove a table with an active dining session. Mark it paid/closed first.'
      );
    }

    const { error } = await supabase
      .from('restaurant_tables')
      .delete()
      .eq('id', req.params.id)
      .eq('restaurant_id', restaurantId);

    if (error) {
      throw new HttpError(400, `Failed removing table: ${error.message}`);
    }

    res.json({ message: 'Table removed' });
  })
);

/* ---------------- MENU & DAILY AVAILABILITY ---------------- */

router.get(
  '/menu',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;

    const [{ data: categories }, { data: items }] = await Promise.all([
      supabase
        .from('menu_categories')
        .select('id, name, sort_order, is_active')
        .eq('restaurant_id', restaurantId)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true }),
      supabase
        .from('menu_items')
        .select(
          'id, category_id, name, description, price, variants, is_veg, image_url, is_available_today, is_active'
        )
        .eq('restaurant_id', restaurantId)
        .order('name', { ascending: true }),
    ]);

    res.json({
      categories: (categories || []).map((c) => ({
        id: c.id,
        name: c.name,
        sortOrder: c.sort_order,
        isActive: c.is_active,
      })),
      items: (items || []).map((i) => ({
        id: i.id,
        categoryId: i.category_id,
        name: i.name,
        description: i.description,
        price: Number(i.price),
        variants: normalizeVariants(i.variants),
        isVeg: i.is_veg,
        imageUrl: i.image_url,
        isAvailableToday: i.is_available_today,
        isActive: i.is_active,
      })),
    });
  })
);

router.get(
  '/menu/items/:id',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const { data: i, error } = await supabase
      .from('menu_items')
      .select(
        'id, category_id, name, description, price, variants, is_veg, image_url, is_available_today, is_active'
      )
      .eq('id', req.params.id)
      .eq('restaurant_id', restaurantId)
      .maybeSingle();

    if (error || !i) {
      throw new HttpError(404, 'Menu item not found');
    }

    res.json({
      item: {
        id: i.id,
        categoryId: i.category_id,
        name: i.name,
        description: i.description,
        price: Number(i.price),
        variants: normalizeVariants(i.variants),
        isVeg: i.is_veg,
        imageUrl: i.image_url,
        isAvailableToday: i.is_available_today,
        isActive: i.is_active,
      },
    });
  })
);

router.post(
  '/menu/categories',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const body = createCategorySchema.parse(req.body);

    const { data, error } = await supabase
      .from('menu_categories')
      .insert({
        restaurant_id: restaurantId,
        name: body.name,
        sort_order: body.sortOrder,
      })
      .select('id, name, sort_order, is_active')
      .single();

    if (error || !data) {
      throw new HttpError(400, error?.message || 'Failed creating category');
    }

    emitRestaurantEvent(restaurantId, 'menu:updated', { categoryId: data.id });
    emitPublicMenuEvent(restaurantId, { categoryId: data.id });

    res.status(201).json({
      category: {
        id: data.id,
        name: data.name,
        sortOrder: data.sort_order,
        isActive: data.is_active,
      },
    });
  })
);

router.delete(
  '/menu/categories/:id',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const { error } = await supabase
      .from('menu_categories')
      .delete()
      .eq('id', req.params.id)
      .eq('restaurant_id', restaurantId);

    if (error) {
      throw new HttpError(400, `Failed deleting category: ${error.message}`);
    }

    emitRestaurantEvent(restaurantId, 'menu:updated', { categoryId: req.params.id });
    emitPublicMenuEvent(restaurantId, { categoryId: req.params.id });

    res.json({ message: 'Category deleted' });
  })
);

router.post(
  '/menu/items',
  uploadImage.single('image'),
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const body = createMenuItemSchema.parse(req.body);

    const { data: cat } = await supabase
      .from('menu_categories')
      .select('id')
      .eq('id', body.categoryId)
      .eq('restaurant_id', restaurantId)
      .maybeSingle();

    if (!cat) {
      throw new HttpError(404, 'Category not found');
    }

    const imageUrl = req.file ? `/uploads/menu/${req.file.filename}` : null;
    const cleanVariants = normalizeVariants(body.variants);
    const effectivePrice =
      cleanVariants.length > 0
        ? Math.min(...cleanVariants.map((v) => v.price))
        : body.price;

    const { data, error } = await supabase
      .from('menu_items')
      .insert({
        restaurant_id: restaurantId,
        category_id: body.categoryId,
        name: body.name,
        description: body.description?.trim() || null,
        price: effectivePrice,
        variants: cleanVariants,
        is_veg: body.isVeg,
        image_url: imageUrl,
        is_available_today: body.isAvailableToday,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new HttpError(500, `Failed creating menu item: ${error?.message}`);
    }

    emitRestaurantEvent(restaurantId, 'menu:updated', { itemId: data.id });
    emitPublicMenuEvent(restaurantId, { itemId: data.id });

    res.status(201).json({
      item: {
        id: data.id,
        categoryId: data.category_id,
        name: data.name,
        description: data.description,
        price: Number(data.price),
        variants: normalizeVariants(data.variants),
        isVeg: data.is_veg,
        imageUrl: data.image_url,
        isAvailableToday: data.is_available_today,
        isActive: data.is_active,
      },
    });
  })
);

router.patch(
  '/menu/items/:id',
  uploadImage.single('image'),
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const body = updateMenuItemSchema.parse(req.body);

    const updatePayload: Record<string, unknown> = {};
    if (body.categoryId !== undefined) updatePayload.category_id = body.categoryId;
    if (body.name !== undefined) updatePayload.name = body.name;
    if (body.description !== undefined)
      updatePayload.description = body.description?.trim() || null;
    if (body.variants !== undefined) {
      const cleanVariants = normalizeVariants(body.variants);
      updatePayload.variants = cleanVariants;
      if (cleanVariants.length > 0) {
        updatePayload.price = Math.min(...cleanVariants.map((v) => v.price));
      } else if (body.price !== undefined) {
        updatePayload.price = body.price;
      }
    } else if (body.price !== undefined) {
      updatePayload.price = body.price;
    }
    if (body.isVeg !== undefined) updatePayload.is_veg = body.isVeg;
    if (body.isAvailableToday !== undefined)
      updatePayload.is_available_today = body.isAvailableToday;
    if (req.file) updatePayload.image_url = `/uploads/menu/${req.file.filename}`;

    const { data, error } = await supabase
      .from('menu_items')
      .update(withUpdatedAt(updatePayload))
      .eq('id', req.params.id)
      .eq('restaurant_id', restaurantId)
      .select('*')
      .maybeSingle();

    if (error || !data) {
      throw new HttpError(404, 'Menu item not found');
    }

    emitRestaurantEvent(restaurantId, 'menu:updated', { itemId: data.id });
    emitPublicMenuEvent(restaurantId, { itemId: data.id });

    res.json({
      item: {
        id: data.id,
        categoryId: data.category_id,
        name: data.name,
        description: data.description,
        price: Number(data.price),
        variants: normalizeVariants(data.variants),
        isVeg: data.is_veg,
        imageUrl: data.image_url,
        isAvailableToday: data.is_available_today,
        isActive: data.is_active,
      },
    });
  })
);

router.patch(
  '/menu/items/:id/availability',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const { isAvailableToday } = toggleAvailabilitySchema.parse(req.body);

    const { data, error } = await supabase
      .from('menu_items')
      .update(withUpdatedAt({ is_available_today: isAvailableToday }))
      .eq('id', req.params.id)
      .eq('restaurant_id', restaurantId)
      .select('id, is_available_today')
      .maybeSingle();

    if (error || !data) {
      throw new HttpError(404, 'Menu item not found');
    }

    emitRestaurantEvent(restaurantId, 'menu:updated', { itemId: data.id });
    emitPublicMenuEvent(restaurantId, { itemId: data.id });
    res.json({ id: data.id, isAvailableToday: data.is_available_today });
  })
);

router.delete(
  '/menu/items/:id',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const { error } = await supabase
      .from('menu_items')
      .delete()
      .eq('id', req.params.id)
      .eq('restaurant_id', restaurantId);

    if (error) {
      throw new HttpError(400, `Failed deleting menu item: ${error.message}`);
    }

    emitRestaurantEvent(restaurantId, 'menu:updated', { itemId: req.params.id });
    emitPublicMenuEvent(restaurantId, { itemId: req.params.id });

    res.json({ message: 'Menu item deleted' });
  })
);

/* ---------------- LIVE DASHBOARD, WHATSAPP & BILLING ---------------- */

router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;

    const [{ data: sessions, error: sessErr }, { data: whatsappLogs }] = await Promise.all([
      supabase
        .from('table_sessions')
        .select(
          'id, table_id, customer_name, customer_phone, status, payment_status, payment_method, whatsapp_scheduled_at, whatsapp_sent_at, paid_at, created_at, restaurant_tables(table_number, label), orders(id, order_code, status, notes, subtotal, tax_amount, total_amount, created_at, completed_at, users!orders_served_by_id_fkey(id, name), order_items(id, item_name, unit_price, quantity, is_veg))'
        )
        .eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: false })
        .limit(40),
      supabase
        .from('whatsapp_logs')
        .select('*')
        .eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    if (sessErr) {
      throw new HttpError(500, `Failed loading dashboard: ${sessErr.message}`);
    }

    const formattedSessions = (sessions || []).map((s) => {
      const table = Array.isArray(s.restaurant_tables)
        ? s.restaurant_tables[0]
        : s.restaurant_tables;
      const rawOrders = (s.orders || []) as Array<Record<string, unknown>>;

      const orders = rawOrders
        .map((o) => {
          const waiter = Array.isArray(o.users) ? o.users[0] : o.users;
          const items = (o.order_items || []) as Array<{
            id: string;
            item_name: string;
            unit_price: number;
            quantity: number;
            is_veg: boolean;
          }>;
          return {
            id: o.id as string,
            orderCode: o.order_code as string,
            status: o.status as OrderStatus,
            notes: (o.notes as string | null) ?? null,
            subtotal: Number(o.subtotal),
            taxAmount: Number(o.tax_amount),
            totalAmount: Number(o.total_amount),
            createdAt: o.created_at as string,
            completedAt: (o.completed_at as string | null) ?? null,
            servedBy: waiter ? { id: waiter.id, name: waiter.name } : null,
            items: items.map((i) => ({
              id: i.id,
              itemName: i.item_name,
              unitPrice: Number(i.unit_price),
              quantity: i.quantity,
              isVeg: i.is_veg,
            })),
          };
        })
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

      const grandTotal = orders
        .filter((o) => o.status !== OrderStatus.CANCELLED)
        .reduce((acc, o) => acc + o.totalAmount, 0);

      return {
        id: s.id,
        tableId: s.table_id,
        tableNumber: table?.table_number ?? 0,
        tableLabel: table?.label || `Table ${table?.table_number ?? ''}`,
        customerName: s.customer_name,
        customerPhone: s.customer_phone,
        status: s.status,
        paymentStatus: s.payment_status,
        paymentMethod: s.payment_method,
        whatsappScheduledAt: s.whatsapp_scheduled_at,
        whatsappSentAt: s.whatsapp_sent_at,
        paidAt: s.paid_at,
        createdAt: s.created_at,
        grandTotal: Number(grandTotal.toFixed(2)),
        orders,
      };
    });

    res.json({
      sessions: formattedSessions,
      whatsappLogs: (whatsappLogs || []).map((w) => ({
        id: w.id,
        sessionId: w.session_id,
        recipientPhone: w.recipient_phone,
        message: w.message,
        qrImageUrl: w.qr_image_url,
        provider: w.provider,
        status: w.status,
        errorMessage: w.error_message,
        createdAt: w.created_at,
      })),
    });
  })
);

router.post(
  '/sessions/:sessionId/send-whatsapp',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const { data: session } = await supabase
      .from('table_sessions')
      .select('id')
      .eq('id', req.params.sessionId)
      .eq('restaurant_id', restaurantId)
      .maybeSingle();

    if (!session) {
      throw new HttpError(404, 'Table session not found');
    }

    const result = await sendPaymentWhatsAppForSession(session.id);
    res.json({ result });
  })
);

router.post(
  '/sessions/:sessionId/mark-paid',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const nowIso = new Date().toISOString();

    const { data, error } = await supabase
      .from('table_sessions')
      .update(
        withUpdatedAt({
          payment_status: PaymentStatus.PAID,
          status: TableSessionStatus.CLOSED,
          paid_at: nowIso,
          closed_at: nowIso,
        })
      )
      .eq('id', req.params.sessionId)
      .eq('restaurant_id', restaurantId)
      .select('id, status, payment_status, paid_at')
      .maybeSingle();

    if (error || !data) {
      throw new HttpError(404, 'Table session not found');
    }

    emitRestaurantEvent(restaurantId, 'session:updated', {
      sessionId: data.id,
      status: data.status,
      paymentStatus: data.payment_status,
    });
    emitSessionEvent(data.id, 'session:updated', {
      sessionId: data.id,
      status: data.status,
      paymentStatus: data.payment_status,
    });

    res.json({ session: data });
  })
);

router.patch(
  '/orders/:orderId/cancel',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const { data: order } = await supabase
      .from('orders')
      .select('id, status, session_id')
      .eq('id', req.params.orderId)
      .eq('restaurant_id', restaurantId)
      .maybeSingle();

    if (!order) {
      throw new HttpError(404, 'Order not found');
    }

    if (order.status === OrderStatus.COMPLETED) {
      throw new HttpError(400, 'Completed orders cannot be cancelled');
    }

    const { data: updated, error } = await supabase
      .from('orders')
      .update(withUpdatedAt({ status: OrderStatus.CANCELLED }))
      .eq('id', order.id)
      .select('id, status, session_id')
      .single();

    if (error || !updated) {
      throw new HttpError(500, `Failed cancelling order: ${error?.message}`);
    }

    emitRestaurantEvent(restaurantId, 'order:updated', {
      orderId: updated.id,
      status: updated.status,
      sessionId: updated.session_id,
    });
    emitSessionEvent(updated.session_id, 'order:updated', {
      orderId: updated.id,
      status: updated.status,
      sessionId: updated.session_id,
    });

    res.json({ order: updated });
  })
);

const analyticsQuerySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  paymentMethod: z
    .enum(['ALL', PaymentMethod.ONLINE, PaymentMethod.CASH, PaymentMethod.COUNTER])
    .optional()
    .default('ALL'),
  paymentStatus: z
    .enum(['ALL', PaymentStatus.PAID, PaymentStatus.UNPAID])
    .optional()
    .default('ALL'),
});

router.get(
  '/analytics',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const query = analyticsQuerySchema.parse(req.query);

    let dbQuery = supabase
      .from('table_sessions')
      .select(
        'id, table_id, customer_name, customer_phone, status, payment_status, payment_method, paid_at, created_at, restaurant_tables(table_number, label), orders(id, status, total_amount)'
      )
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: false })
      .limit(1000);

    if (query.from) {
      const startIso = query.from.includes('T') ? query.from : `${query.from}T00:00:00.000Z`;
      dbQuery = dbQuery.gte('created_at', startIso);
    }
    if (query.to) {
      const endIso = query.to.includes('T') ? query.to : `${query.to}T23:59:59.999Z`;
      dbQuery = dbQuery.lte('created_at', endIso);
    }
    if (query.paymentStatus !== 'ALL') {
      dbQuery = dbQuery.eq('payment_status', query.paymentStatus);
    }

    const { data: sessions, error } = await dbQuery;
    if (error) {
      throw new HttpError(500, `Failed loading analytics: ${error.message}`);
    }

    const emptyBucket = () => ({
      amount: 0,
      paidAmount: 0,
      unpaidAmount: 0,
      sessionCount: 0,
      orderCount: 0,
    });

    const breakdown: Record<PaymentMethod, ReturnType<typeof emptyBucket>> = {
      ONLINE: emptyBucket(),
      CASH: emptyBucket(),
      COUNTER: emptyBucket(),
    };

    const dailyMap = new Map<
      string,
      { date: string; online: number; cash: number; counter: number; total: number; sessions: number }
    >();

    const allTransactions = (sessions || []).map((s) => {
      const table = Array.isArray(s.restaurant_tables)
        ? s.restaurant_tables[0]
        : s.restaurant_tables;
      const validOrders = ((s.orders || []) as Array<{ id: string; status: string; total_amount: number }>).filter(
        (o) => o.status !== OrderStatus.CANCELLED
      );
      const totalAmount = Number(
        validOrders.reduce((acc, o) => acc + Number(o.total_amount || 0), 0).toFixed(2)
      );
      const method = (s.payment_method as PaymentMethod) || PaymentMethod.ONLINE;
      const isPaid = s.payment_status === PaymentStatus.PAID;

      const bucket = breakdown[method];
      bucket.amount = Number((bucket.amount + totalAmount).toFixed(2));
      if (isPaid) {
        bucket.paidAmount = Number((bucket.paidAmount + totalAmount).toFixed(2));
      } else {
        bucket.unpaidAmount = Number((bucket.unpaidAmount + totalAmount).toFixed(2));
      }
      bucket.sessionCount += 1;
      bucket.orderCount += validOrders.length;

      const dateKey = s.created_at.slice(0, 10);
      const dayEntry = dailyMap.get(dateKey) ?? {
        date: dateKey,
        online: 0,
        cash: 0,
        counter: 0,
        total: 0,
        sessions: 0,
      };
      if (method === PaymentMethod.ONLINE) dayEntry.online = Number((dayEntry.online + totalAmount).toFixed(2));
      if (method === PaymentMethod.CASH) dayEntry.cash = Number((dayEntry.cash + totalAmount).toFixed(2));
      if (method === PaymentMethod.COUNTER) dayEntry.counter = Number((dayEntry.counter + totalAmount).toFixed(2));
      dayEntry.total = Number((dayEntry.total + totalAmount).toFixed(2));
      dayEntry.sessions += 1;
      dailyMap.set(dateKey, dayEntry);

      return {
        id: s.id,
        tableLabel: table?.label || `Table ${table?.table_number ?? ''}`,
        customerName: s.customer_name,
        customerPhone: s.customer_phone,
        paymentMethod: method,
        paymentStatus: s.payment_status as PaymentStatus,
        status: s.status as TableSessionStatus,
        orderCount: validOrders.length,
        totalAmount,
        createdAt: s.created_at,
        paidAt: s.paid_at,
      };
    });

    const transactions =
      query.paymentMethod === 'ALL'
        ? allTransactions
        : allTransactions.filter((t) => t.paymentMethod === query.paymentMethod);

    const totalRevenue = Number(
      (breakdown.ONLINE.amount + breakdown.CASH.amount + breakdown.COUNTER.amount).toFixed(2)
    );
    const paidRevenue = Number(
      (
        breakdown.ONLINE.paidAmount +
        breakdown.CASH.paidAmount +
        breakdown.COUNTER.paidAmount
      ).toFixed(2)
    );
    const unpaidRevenue = Number((totalRevenue - paidRevenue).toFixed(2));
    const filteredRevenue = Number(
      transactions.reduce((acc, t) => acc + t.totalAmount, 0).toFixed(2)
    );

    const daily = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    res.json({
      summary: {
        totalRevenue,
        paidRevenue,
        unpaidRevenue,
        filteredRevenue,
        totalSessions: allTransactions.length,
        filteredSessions: transactions.length,
        totalOrders:
          breakdown.ONLINE.orderCount + breakdown.CASH.orderCount + breakdown.COUNTER.orderCount,
      },
      breakdown,
      daily,
      transactions,
    });
  })
);

/* ---------------- CUSTOMERS & WHATSAPP MARKETING ---------------- */

router.get(
  '/customers',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;

    const { data: sessions, error } = await supabase
      .from('table_sessions')
      .select(
        'id, customer_name, customer_phone, payment_method, payment_status, created_at, restaurant_tables(table_number, label), orders(id, order_code, status, total_amount, order_items(item_name, quantity))'
      )
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new HttpError(500, `Failed loading customer history: ${error.message}`);
    }

    interface VisitEntry {
      sessionId: string;
      visitedAt: string;
      tableLabel: string;
      customerName: string;
      orderCount: number;
      totalSpent: number;
      paymentMethod: string;
      paymentStatus: string;
      orderCodes: string[];
      itemsSummary: string[];
    }

    const customerMap = new Map<
      string,
      {
        phone: string;
        name: string;
        visitCount: number;
        orderCount: number;
        totalSpent: number;
        firstVisitAt: string;
        lastVisitAt: string;
        latestSessionId: string;
        lastPaymentMethod: string;
        visits: VisitEntry[];
      }
    >();

    let totalVisits = 0;

    for (const s of sessions || []) {
      const normalized = normalizePhone(s.customer_phone || '');
      if (!normalized) continue;

      totalVisits++;

      const tableRel = Array.isArray(s.restaurant_tables)
        ? s.restaurant_tables[0]
        : s.restaurant_tables;
      const tableLabel = tableRel?.label || `Table ${tableRel?.table_number ?? ''}`;

      const validOrders = (
        (s.orders || []) as Array<{
          id: string;
          order_code: string;
          status: string;
          total_amount: number;
          order_items?: Array<{ item_name: string; quantity: number }>;
        }>
      ).filter((o) => o.status !== OrderStatus.CANCELLED);

      const sessionSpent = validOrders.reduce((acc, o) => acc + Number(o.total_amount || 0), 0);
      const itemQtyMap = new Map<string, number>();
      const orderCodes: string[] = [];

      for (const order of validOrders) {
        if (order.order_code) orderCodes.push(order.order_code);
        for (const oi of order.order_items || []) {
          itemQtyMap.set(oi.item_name, (itemQtyMap.get(oi.item_name) || 0) + Number(oi.quantity || 0));
        }
      }

      const itemsSummary = Array.from(itemQtyMap.entries()).map(([itemName, qty]) => `${itemName} x${qty}`);

      const visitEntry: VisitEntry = {
        sessionId: s.id,
        visitedAt: s.created_at,
        tableLabel,
        customerName: (s.customer_name || 'Guest').trim(),
        orderCount: validOrders.length,
        totalSpent: Number(sessionSpent.toFixed(2)),
        paymentMethod: s.payment_method || PaymentMethod.ONLINE,
        paymentStatus: s.payment_status || PaymentStatus.UNPAID,
        orderCodes,
        itemsSummary,
      };

      const existing = customerMap.get(normalized);
      if (!existing) {
        customerMap.set(normalized, {
          phone: normalized,
          name: (s.customer_name || 'Guest').trim(),
          visitCount: 1,
          orderCount: validOrders.length,
          totalSpent: Number(sessionSpent.toFixed(2)),
          firstVisitAt: s.created_at,
          lastVisitAt: s.created_at,
          latestSessionId: s.id,
          lastPaymentMethod: s.payment_method || PaymentMethod.ONLINE,
          visits: [visitEntry],
        });
      } else {
        existing.visitCount += 1;
        existing.orderCount += validOrders.length;
        existing.totalSpent = Number((existing.totalSpent + sessionSpent).toFixed(2));
        existing.visits.push(visitEntry);
        if (s.created_at < existing.firstVisitAt) existing.firstVisitAt = s.created_at;
        if (s.created_at > existing.lastVisitAt) {
          existing.lastVisitAt = s.created_at;
          existing.latestSessionId = s.id;
          existing.name = (s.customer_name || existing.name).trim();
          existing.lastPaymentMethod = s.payment_method || existing.lastPaymentMethod;
        }
      }
    }

    for (const c of customerMap.values()) {
      c.visits.sort((a, b) => b.visitedAt.localeCompare(a.visitedAt));
    }

    const customers = Array.from(customerMap.values()).sort((a, b) => {
      if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
      return b.lastVisitAt.localeCompare(a.lastVisitAt);
    });

    const repeatCustomers = customers.filter((c) => c.visitCount >= 2).length;

    res.json({
      summary: {
        totalCustomers: customers.length,
        repeatCustomers,
        totalVisits,
        whatsappProvider: env.WHATSAPP_PROVIDER,
      },
      customers,
    });
  })
);

const whatsappBroadcastSchema = z.object({
  phones: z.array(z.string().trim().min(5).max(25)).min(1).max(500),
  message: z.string().trim().min(2).max(2000),
});

router.post(
  '/whatsapp/broadcast',
  asyncHandler(async (req, res) => {
    const restaurantId = req.user!.restaurantId!;
    const body = whatsappBroadcastSchema.parse(req.body);

    const uniquePhones = Array.from(new Set(body.phones.map((p) => normalizePhone(p)).filter(Boolean)));
    if (uniquePhones.length === 0) {
      throw new HttpError(400, 'Please select at least one valid customer phone number');
    }

    const { data: sessions } = await supabase
      .from('table_sessions')
      .select('id, customer_phone, created_at')
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: false });

    const latestSessionByPhone = new Map<string, string>();
    for (const s of sessions || []) {
      const normalized = normalizePhone(s.customer_phone || '');
      if (normalized && !latestSessionByPhone.has(normalized)) {
        latestSessionByPhone.set(normalized, s.id);
      }
    }

    const recipients = uniquePhones.map((phone) => ({
      phone,
      latestSessionId: latestSessionByPhone.get(phone) ?? null,
    }));

    const result = await sendBroadcastWhatsAppBatch({
      restaurantId,
      recipients,
      message: body.message,
    });

    res.json(result);
  })
);

export default router;
