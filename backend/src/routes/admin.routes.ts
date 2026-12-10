import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { supabase, withUpdatedAt } from '../config/supabase';
import { requireAuth, requireRole } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/errorHandler';
import { Role } from '../types/db';
import { toSlug } from '../utils/slug';

const router = Router();

router.use(requireAuth, requireRole(Role.SUPER_ADMIN));

const createRestaurantSchema = z.object({
  name: z.string().min(2).max(120),
  address: z.string().max(300).optional(),
  phone: z.string().max(30).optional(),
  taxPercent: z.coerce.number().min(0).max(50).optional().default(5),
  paymentDelayMinutes: z.coerce.number().int().min(0).max(180).optional().default(5),
  adminName: z.string().min(2).max(100),
  adminEmail: z.string().email(),
  adminPassword: z.string().min(6).max(100),
});

const toggleStatusSchema = z.object({
  isActive: z.boolean(),
});

const updateRestaurantSchema = z.object({
  name: z.string().min(2).max(120),
  address: z.string().max(300).nullable().optional(),
  phone: z.string().max(30).nullable().optional(),
  taxPercent: z.coerce.number().min(0).max(50),
  paymentDelayMinutes: z.coerce.number().int().min(0).max(180),
  adminId: z.string().uuid().optional(),
  adminName: z.string().min(2).max(100).optional(),
  adminEmail: z.string().email().optional(),
  adminPassword: z.string().min(6).max(100).optional().or(z.literal('')),
});

const addAdminSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(6).max(100),
});

router.get(
  '/restaurants',
  asyncHandler(async (_req, res) => {
    const { data: restaurants, error } = await supabase
      .from('restaurants')
      .select(
        'id, name, slug, address, phone, is_active, payment_delay_minutes, tax_percent, currency, created_at, users(id, name, email, role, is_active), restaurant_tables(id), orders(id)'
      )
      .order('created_at', { ascending: false });

    if (error) {
      throw new HttpError(500, `Failed to load restaurants: ${error.message}`);
    }

    const formatted = (restaurants || []).map((r) => {
      const users = (r.users || []) as Array<{
        id: string;
        name: string;
        email: string;
        role: string;
        is_active: boolean;
      }>;
      const admins = users.filter((u) => u.role === Role.RESTRO_ADMIN);
      return {
        id: r.id,
        name: r.name,
        slug: r.slug,
        address: r.address,
        phone: r.phone,
        isActive: r.is_active,
        paymentDelayMinutes: r.payment_delay_minutes,
        taxPercent: Number(r.tax_percent),
        currency: r.currency,
        createdAt: r.created_at,
        tableCount: (r.restaurant_tables || []).length,
        orderCount: (r.orders || []).length,
        staffCount: users.length,
        admins: admins.map((a) => ({
          id: a.id,
          name: a.name,
          email: a.email,
          isActive: a.is_active,
        })),
      };
    });

    res.json({ restaurants: formatted });
  })
);

router.get(
  '/restaurants/:id',
  asyncHandler(async (req, res) => {
    const { data: r, error } = await supabase
      .from('restaurants')
      .select(
        'id, name, slug, address, phone, is_active, payment_delay_minutes, tax_percent, currency, created_at, users(id, name, email, role, is_active), restaurant_tables(id), orders(id)'
      )
      .eq('id', req.params.id)
      .maybeSingle();

    if (error || !r) {
      throw new HttpError(404, 'Restaurant not found');
    }

    const users = (r.users || []) as Array<{
      id: string;
      name: string;
      email: string;
      role: string;
      is_active: boolean;
    }>;

    res.json({
      restaurant: {
        id: r.id,
        name: r.name,
        slug: r.slug,
        address: r.address,
        phone: r.phone,
        isActive: r.is_active,
        paymentDelayMinutes: r.payment_delay_minutes,
        taxPercent: Number(r.tax_percent),
        currency: r.currency,
        createdAt: r.created_at,
        tableCount: (r.restaurant_tables || []).length,
        orderCount: (r.orders || []).length,
        staffCount: users.length,
        admins: users
          .filter((u) => u.role === Role.RESTRO_ADMIN)
          .map((a) => ({
            id: a.id,
            name: a.name,
            email: a.email,
            isActive: a.is_active,
          })),
      },
    });
  })
);

router.post(
  '/restaurants',
  asyncHandler(async (req, res) => {
    const body = createRestaurantSchema.parse(req.body);
    const adminEmail = body.adminEmail.trim().toLowerCase();

    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .eq('email', adminEmail)
      .maybeSingle();

    if (existingUser) {
      throw new HttpError(409, 'A user with this admin email already exists');
    }

    const baseSlug = toSlug(body.name);
    let slug = baseSlug;
    const { data: slugMatch } = await supabase
      .from('restaurants')
      .select('id')
      .eq('slug', slug)
      .maybeSingle();

    if (slugMatch) {
      slug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;
    }

    const { data: restaurant, error: restroErr } = await supabase
      .from('restaurants')
      .insert({
        name: body.name.trim(),
        slug,
        address: body.address?.trim() || null,
        phone: body.phone?.trim() || null,
        tax_percent: body.taxPercent,
        payment_delay_minutes: body.paymentDelayMinutes,
      })
      .select('*')
      .single();

    if (restroErr || !restaurant) {
      throw new HttpError(500, `Failed creating restaurant: ${restroErr?.message}`);
    }

    const passwordHash = await bcrypt.hash(body.adminPassword, 12);
    const { data: adminUser, error: userErr } = await supabase
      .from('users')
      .insert({
        name: body.adminName.trim(),
        email: adminEmail,
        password_hash: passwordHash,
        role: Role.RESTRO_ADMIN,
        is_active: true,
        restaurant_id: restaurant.id,
      })
      .select('id, name, email, role, is_active')
      .single();

    if (userErr || !adminUser) {
      // Roll back created restaurant if admin creation fails
      await supabase.from('restaurants').delete().eq('id', restaurant.id);
      throw new HttpError(500, `Failed creating restaurant admin: ${userErr?.message}`);
    }

    res.status(201).json({
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        slug: restaurant.slug,
        address: restaurant.address,
        phone: restaurant.phone,
        isActive: restaurant.is_active,
        paymentDelayMinutes: restaurant.payment_delay_minutes,
        taxPercent: Number(restaurant.tax_percent),
        currency: restaurant.currency,
      },
      admin: adminUser,
    });
  })
);

router.patch(
  '/restaurants/:id',
  asyncHandler(async (req, res) => {
    const body = updateRestaurantSchema.parse(req.body);

    const { data: existing, error: findErr } = await supabase
      .from('restaurants')
      .select('id')
      .eq('id', req.params.id)
      .maybeSingle();

    if (findErr || !existing) {
      throw new HttpError(404, 'Restaurant not found');
    }

    const { data: updated, error: updateErr } = await supabase
      .from('restaurants')
      .update(
        withUpdatedAt({
          name: body.name.trim(),
          address: body.address?.trim() || null,
          phone: body.phone?.trim() || null,
          tax_percent: body.taxPercent,
          payment_delay_minutes: body.paymentDelayMinutes,
        })
      )
      .eq('id', existing.id)
      .select('*')
      .single();

    if (updateErr || !updated) {
      throw new HttpError(500, `Failed updating restaurant: ${updateErr?.message}`);
    }

    if (body.adminId && (body.adminName || body.adminEmail || body.adminPassword)) {
      const { data: adminRow } = await supabase
        .from('users')
        .select('id, email')
        .eq('id', body.adminId)
        .eq('restaurant_id', existing.id)
        .eq('role', Role.RESTRO_ADMIN)
        .maybeSingle();

      if (!adminRow) {
        throw new HttpError(404, 'Restaurant admin account not found');
      }

      const adminUpdates: Record<string, unknown> = {};
      if (body.adminName) {
        adminUpdates.name = body.adminName.trim();
      }
      if (body.adminEmail) {
        const normalizedEmail = body.adminEmail.trim().toLowerCase();
        if (normalizedEmail !== adminRow.email) {
          const { data: emailOwner } = await supabase
            .from('users')
            .select('id')
            .eq('email', normalizedEmail)
            .maybeSingle();
          if (emailOwner && emailOwner.id !== adminRow.id) {
            throw new HttpError(409, 'Another user already uses this email');
          }
          adminUpdates.email = normalizedEmail;
        }
      }
      if (body.adminPassword && body.adminPassword.length >= 6) {
        adminUpdates.password_hash = await bcrypt.hash(body.adminPassword, 12);
        adminUpdates.refresh_token_hash = null;
      }

      if (Object.keys(adminUpdates).length > 0) {
        const { error: adminErr } = await supabase
          .from('users')
          .update(withUpdatedAt(adminUpdates))
          .eq('id', adminRow.id);

        if (adminErr) {
          throw new HttpError(500, `Failed updating admin: ${adminErr.message}`);
        }
      }
    }

    res.json({
      restaurant: {
        id: updated.id,
        name: updated.name,
        slug: updated.slug,
        address: updated.address,
        phone: updated.phone,
        isActive: updated.is_active,
        paymentDelayMinutes: updated.payment_delay_minutes,
        taxPercent: Number(updated.tax_percent),
        currency: updated.currency,
      },
    });
  })
);

router.patch(
  '/restaurants/:id/status',
  asyncHandler(async (req, res) => {
    const { isActive } = toggleStatusSchema.parse(req.body);
    const { data, error } = await supabase
      .from('restaurants')
      .update(withUpdatedAt({ is_active: isActive }))
      .eq('id', req.params.id)
      .select('id, name, is_active')
      .maybeSingle();

    if (error || !data) {
      throw new HttpError(404, 'Restaurant not found');
    }

    res.json({ restaurant: { id: data.id, name: data.name, isActive: data.is_active } });
  })
);

router.post(
  '/restaurants/:id/admins',
  asyncHandler(async (req, res) => {
    const body = addAdminSchema.parse(req.body);
    const email = body.email.trim().toLowerCase();

    const { data: restaurant } = await supabase
      .from('restaurants')
      .select('id')
      .eq('id', req.params.id)
      .maybeSingle();

    if (!restaurant) {
      throw new HttpError(404, 'Restaurant not found');
    }

    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    if (existingUser) {
      throw new HttpError(409, 'User with this email already exists');
    }

    const passwordHash = await bcrypt.hash(body.password, 12);
    const { data: admin, error } = await supabase
      .from('users')
      .insert({
        name: body.name.trim(),
        email,
        password_hash: passwordHash,
        role: Role.RESTRO_ADMIN,
        is_active: true,
        restaurant_id: restaurant.id,
      })
      .select('id, name, email, role, is_active')
      .single();

    if (error || !admin) {
      throw new HttpError(500, `Failed creating admin: ${error?.message}`);
    }

    res.status(201).json({ admin });
  })
);

export default router;
