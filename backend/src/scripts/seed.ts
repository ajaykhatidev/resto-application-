import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { supabase } from '../config/supabase';
import { Role } from '../types/db';

async function main() {
  const email = (process.env.SUPER_ADMIN_EMAIL || 'admin@restro.local').toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD || 'Admin@12345';
  const name = process.env.SUPER_ADMIN_NAME || 'Platform Administrator';

  const { data: existing, error: findErr } = await supabase
    .from('users')
    .select('id, email')
    .eq('email', email)
    .maybeSingle();

  if (findErr) {
    throw new Error(`Failed checking existing Super Admin: ${findErr.message}`);
  }

  if (existing) {
    console.log(`Super Admin already exists: ${email}`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const { error: insertErr } = await supabase.from('users').insert({
    name,
    email,
    password_hash: passwordHash,
    role: Role.SUPER_ADMIN,
    is_active: true,
    restaurant_id: null,
  });

  if (insertErr) {
    throw new Error(`Failed creating Super Admin: ${insertErr.message}`);
  }

  console.log(`Seeded Super Admin: ${email}`);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
