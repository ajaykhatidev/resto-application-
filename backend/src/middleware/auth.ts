import { NextFunction, Request, Response } from 'express';
import { supabase } from '../config/supabase';
import { Role } from '../types/db';
import { verifyAccessToken } from '../utils/jwt';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  restaurantId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ message: 'Missing or invalid authorization token' });
      return;
    }

    const token = authHeader.slice(7);
    const payload = verifyAccessToken(token);

    const { data: user, error } = await supabase
      .from('users')
      .select('id, name, email, role, is_active, restaurant_id, restaurants(id, is_active)')
      .eq('id', payload.sub)
      .maybeSingle();

    if (error || !user || !user.is_active) {
      res.status(401).json({ message: 'Account not found or inactive' });
      return;
    }

    const role = user.role as Role;
    const restaurantRelation = Array.isArray(user.restaurants)
      ? user.restaurants[0]
      : user.restaurants;

    if (role !== Role.SUPER_ADMIN) {
      if (!user.restaurant_id || !restaurantRelation?.is_active) {
        res.status(403).json({ message: 'Restaurant account is inactive' });
        return;
      }
    }

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role,
      restaurantId: user.restaurant_id,
    };

    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired access token' });
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ message: 'Authentication required' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ message: 'You do not have permission to access this resource' });
      return;
    }
    next();
  };
}

export function requireRestaurantScope(req: Request, res: Response, next: NextFunction) {
  if (!req.user?.restaurantId) {
    res.status(403).json({ message: 'Restaurant context required for this action' });
    return;
  }
  next();
}
