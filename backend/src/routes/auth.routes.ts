import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { supabase, withUpdatedAt } from '../config/supabase';
import { requireAuth } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/errorHandler';
import { Role } from '../types/db';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const normalizedEmail = email.trim().toLowerCase();

    const { data: user, error } = await supabase
      .from('users')
      .select(
        'id, name, email, password_hash, role, is_active, restaurant_id, restaurants(id, name, slug, is_active, currency)'
      )
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (error || !user) {
      throw new HttpError(401, 'Invalid email or password');
    }

    if (!user.is_active) {
      throw new HttpError(403, 'Your account has been deactivated');
    }

    const passwordValid = await bcrypt.compare(password, user.password_hash);
    if (!passwordValid) {
      throw new HttpError(401, 'Invalid email or password');
    }

    const role = user.role as Role;
    const restaurant = Array.isArray(user.restaurants) ? user.restaurants[0] : user.restaurants;

    if (role !== Role.SUPER_ADMIN) {
      if (!user.restaurant_id || !restaurant?.is_active) {
        throw new HttpError(403, 'Restaurant is currently inactive');
      }
    }

    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      role,
      restaurantId: user.restaurant_id,
    });
    const refreshToken = signRefreshToken(user.id);
    const refreshTokenHash = await bcrypt.hash(refreshToken, 10);

    await supabase
      .from('users')
      .update(withUpdatedAt({ refresh_token_hash: refreshTokenHash }))
      .eq('id', user.id);

    res.json({
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role,
        restaurantId: user.restaurant_id,
        restaurant: restaurant
          ? {
              id: restaurant.id,
              name: restaurant.name,
              slug: restaurant.slug,
              currency: restaurant.currency,
            }
          : null,
      },
    });
  })
);

router.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const { refreshToken } = refreshSchema.parse(req.body);

    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      throw new HttpError(401, 'Invalid or expired refresh token');
    }

    const { data: user, error } = await supabase
      .from('users')
      .select('id, email, role, is_active, restaurant_id, refresh_token_hash')
      .eq('id', payload.sub)
      .maybeSingle();

    if (error || !user || !user.is_active || !user.refresh_token_hash) {
      throw new HttpError(401, 'Session expired, please log in again');
    }

    const validRefresh = await bcrypt.compare(refreshToken, user.refresh_token_hash);
    if (!validRefresh) {
      throw new HttpError(401, 'Refresh token mismatch');
    }

    const newAccessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role as Role,
      restaurantId: user.restaurant_id,
    });
    const newRefreshToken = signRefreshToken(user.id);
    const newHash = await bcrypt.hash(newRefreshToken, 10);

    await supabase
      .from('users')
      .update(withUpdatedAt({ refresh_token_hash: newHash }))
      .eq('id', user.id);

    res.json({
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    });
  })
);

router.post(
  '/logout',
  requireAuth,
  asyncHandler(async (req, res) => {
    await supabase
      .from('users')
      .update(withUpdatedAt({ refresh_token_hash: null }))
      .eq('id', req.user!.id);
    res.json({ message: 'Logged out successfully' });
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { data: user, error } = await supabase
      .from('users')
      .select(
        'id, name, email, role, restaurant_id, restaurants(id, name, slug, currency, payment_qr_url, payment_delay_minutes)'
      )
      .eq('id', req.user!.id)
      .single();

    if (error || !user) {
      throw new HttpError(404, 'User not found');
    }

    const restaurant = Array.isArray(user.restaurants) ? user.restaurants[0] : user.restaurants;

    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        restaurantId: user.restaurant_id,
        restaurant: restaurant ?? null,
      },
    });
  })
);

export default router;
