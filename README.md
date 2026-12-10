# RestroQR — Multi-Restaurant QR Dining, KOT, Waiter & WhatsApp Billing Platform

## Architecture
- **Frontend (`frontend/`):** React + TypeScript + Vite + Tailwind CSS + Socket.io Client
- **Backend (`backend/`):** Node.js + TypeScript + Express + Socket.io + Multer + QRCode
- **Authentication:** 100% Node.js custom JWT (Access + Refresh tokens) & `bcryptjs` password hashing — **no Supabase Auth**
- **Database:** Supabase PostgreSQL accessed directly from the Node.js backend via `@supabase/supabase-js` (`SERVICE_ROLE_KEY`) — **no Prisma, no frontend DB access**

---

## 1. Supabase Database Migrations
All SQL migrations live in `backend/migrations/` (starting with `202612100001_initial_schema.sql`). You can apply them using either:

- **Option A — Node.js Migration Runner (`npm run migrate`):**
  1. Add `DATABASE_URL` (from Supabase **Project Settings → Database → Connection String**) in `backend/.env`.
  2. Run:
     ```bash
     cd backend
     npm run migrate
     ```
     *(Tracks applied migrations in `_app_migrations` inside Supabase Postgres.)*

- **Option B — Supabase Dashboard SQL Editor:**
  Copy & run `backend/migrations/202612100001_initial_schema.sql` in the SQL Editor.

Go to **Project Settings → API** and copy:
- `Project URL` (`SUPABASE_URL`)
- `service_role` secret key (`SUPABASE_SERVICE_ROLE_KEY`)

---

## 2. Backend Setup (`backend/`)
1. Copy `.env.example` to `.env`:
   ```bash
   cd backend
   cp .env.example .env
   ```
2. Fill in `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and secure `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` values in `backend/.env`.
3. Install dependencies and seed the initial **Super Administrator** account:
   ```bash
   npm install
   npm run seed
   ```
   *(Default seeded credentials in `.env.example`: `admin@restro.local` / `Admin@12345`)*
4. Start backend dev server:
   ```bash
   npm run dev
   ```

### WhatsApp Business Cloud API (Meta)
- By default, `WHATSAPP_PROVIDER="mock"` logs WhatsApp payment messages to the console and saves them in **Recent WhatsApp Payment Logs** on the Restro Admin Dashboard (with a one-click `wa.me` link).
- When ready for live automated messages, set in `backend/.env`:
  ```env
  WHATSAPP_PROVIDER="meta"
  WHATSAPP_PHONE_NUMBER_ID="your_meta_phone_number_id"
  WHATSAPP_ACCESS_TOKEN="your_meta_permanent_access_token"
  ```
- Note: For Meta Cloud API to fetch your uploaded Payment QR image, `BACKEND_PUBLIC_URL` must be a publicly reachable HTTPS URL (or ngrok URL during testing).

---

## 3. Frontend Setup (`frontend/`)
1. Copy `.env.example` to `.env`:
   ```bash
   cd frontend
   cp .env.example .env
   ```
2. Install dependencies & run dev server:
   ```bash
   npm install
   npm run dev
   ```
3. Open `http://localhost:5173`.

---

## 4. End-to-End Role Flow
1. **Super Administrator (`/super-admin`):** Logs in → Creates a Restaurant + Restro Admin account.
2. **Restro Admin (`/restro`):**
   - **Tables & QR Codes (`/restro/tables`):** Enters table count (e.g. 10) → generates unique QR codes per table.
   - **Menu & Availability (`/restro/menu`):** Adds categories, dishes, and toggles **Available Today / Unavailable Today**.
   - **Payment QR & Settings (`/restro/settings`):** Uploads UPI/Payment QR image and configures WhatsApp delay (`X` minutes after completion).
   - **Kitchen & Waiters (`/restro/staff`):** Creates Kitchen and Waiter login accounts.
3. **Customer (`/menu/:slug/:qrToken`):** Scans table QR → Browses menu (no login) → Enters **Name + WhatsApp Number** → Places order (supports add-on orders in the same sitting).
4. **Kitchen (`/kitchen`):** Sees live order (`Table No. X`) → Clicks **Start Processing** → Clicks **Mark Ready for Waiter**.
5. **Waiter (`/waiter`):** Picks up `READY` order → Serves table → Clicks **Serve & Mark Completed**.
6. **Automated / Manual WhatsApp Payment:** After `X` minutes of all orders in the table session being `COMPLETED` (or immediately on Restro Admin's **Send Payment QR Now** click), customer receives bill summary + Payment QR on WhatsApp. Restro Admin clicks **Mark Paid & Close Table** to finish.
