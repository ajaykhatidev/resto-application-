import { createClient } from '@supabase/supabase-js';
import { env } from './env';

/**
 * Direct Supabase client used strictly for PostgreSQL database operations
 * from the Node.js backend via the service role key.
 * Authentication, authorization, sessions, and file storage are handled in Node.js.
 */
export const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

export function withUpdatedAt<T extends Record<string, unknown>>(
  payload: T
): T & { updated_at: string } {
  return {
    ...payload,
    updated_at: new Date().toISOString(),
  };
}

export function assertDbSuccess<T>(
  result: { data: T | null; error: { message: string; code?: string } | null },
  context: string
): T {
  if (result.error) {
    throw new Error(`${context}: ${result.error.message}`);
  }
  if (result.data === null) {
    throw new Error(`${context}: Unexpected null result`);
  }
  return result.data;
}
