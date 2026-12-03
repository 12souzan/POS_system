# Electra POS — one Next.js app (pages + API with `route.ts`)

The old project had **two apps** (NestJS API on :4000 + Next.js web on :3000).
This version is **one Next.js app**: the API lives in `src/app/api/**/route.ts`, same URLs, same JSON, same database tables.
No NestJS, no TypeORM — plain SQL with the `pg` driver.

```
pos-next/
├─ src/app/(app)/...            pages (unchanged)
├─ src/app/login/               login page
├─ src/app/api/**/route.ts      the API  (GET/POST/PATCH/PUT/DELETE handlers)
├─ src/app/uploads/[...path]/   serves product photos at /uploads/...
├─ src/server/                  the logic used by the routes
│   ├─ db.ts                    PostgreSQL pool, tx() transactions, insert/update helpers
│   ├─ http.ts                  handler(): token check, permissions, JSON + errors
│   ├─ auth.ts                  login (JWT), current user
│   ├─ crud.ts                  list/get/create/update/delete for categories, brands, units, customers, suppliers, users, roles, proposals
│   ├─ products.ts  sales.ts  purchases.ts  payments.ts  item-returns.ts  pricing.ts
│   ├─ reports.ts (+ dashboard)  customers.ts  settings.ts  uploads.ts
├─ db/schema.sql                the tables (PostgreSQL)
├─ db/pos-data.sql              YOUR data, converted from pos.sql (git-ignored: customers + password hashes)
├─ scripts/db-setup.mjs         npm run db:setup   -> creates tables + admin/roles/units/settings if missing
├─ scripts/db-import.mjs        npm run db:import -- --yes  -> loads db/pos-data.sql (empties the tables first)
└─ tools/make_data_sql.py       converts a newer MySQL dump into db/pos-data.sql
```

## 1. Run it (Windows / Mac / Linux)

You need **Node 20+** and **PostgreSQL** (installed, or `docker compose up -d db`).

```bash
copy .env.example .env          # Mac/Linux: cp .env.example .env   — then set DB_PASSWORD and JWT_SECRET
npm install
npm run db:setup                # creates the tables (+ admin user if the DB is empty)
npm run db:import -- --yes      # OPTIONAL: loads your old data from db/pos-data.sql
npm run dev                     # http://localhost:3000
```

* Empty database → log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env` (default `admin@admin.com` / `admin123`).
* After `db:import` → log in with your **old** account (old passwords work).
* Already have the database made by the old NestJS API? Just point `.env` at it and run `npm run db:setup` — the tables are the same, nothing is deleted.

Production: `npm run build && npm start`, or `docker compose up -d --build` (Postgres + the app).

## 2. Newer dump of the old MySQL system?

```bash
python tools/make_data_sql.py path/to/pos.sql > db/pos-data.sql
npm run db:import -- --yes
```

Product photos of the old system: copy the old `public/images/product` folder into `uploads/product`.

## 3. API (all under `/api`, Bearer token from `/api/auth/login`)

| Route | Methods |
|---|---|
| `/api/auth/login`, `/api/auth/me` | POST, GET |
| `/api/products` `/api/products/[id]` `/api/products/[id]/price-log` `/api/products/import` | CRUD, GET, POST |
| `/api/categories` `/api/brands` `/api/units` `/api/suppliers` `/api/users` `/api/roles` `/api/proposals` (+ `/[id]`) | CRUD |
| `/api/customers` (+ `/[id]`, `/[id]/last-prices`, `/[id]/price-log`) | CRUD, GET |
| `/api/sales` `/api/sales/[id]` `/api/sales/import` `/api/sales/export/lines` | GET POST PATCH DELETE |
| `/api/sales/[id]/payments` (+ `/[pid]`), `/return-items`, `/refunds`, `/return` | POST, PATCH, DELETE |
| `/api/purchases` … same as sales + `/api/purchases/[id]/receive` | |
| `/api/dashboard`, `/api/reports/daily|period|products|customers` | GET |
| `/api/settings` (GET is public), `/api/uploads` (multipart `file`) | GET PUT, POST |

Permissions work as before: `<module>-index|add|edit|delete` (GET → index, POST → add, PATCH/PUT → edit, DELETE → delete), `*` = everything.

Adding a new endpoint = add a folder with a `route.ts`:

```ts
// src/app/api/hello/route.ts
import { handler } from '@/server/http';
import { db } from '@/server/db';
export const dynamic = 'force-dynamic';
export const GET = handler({ perm: 'products' }, async (c) => db.query('SELECT COUNT(*)::int AS n FROM products'));
```

## 4. Notes
* Time zone: `APP_TZ` (default `Asia/Beirut`) — every DB connection uses it, so "today", daily/monthly reports and invoice numbers follow Lebanon time even if the server runs in UTC.
* Photos are saved on disk in `UPLOAD_DIR`. On Vercel (read-only disk) uploads won't persist — host on a VPS/Docker, or switch `src/server/uploads.ts` to a storage service.
* Hosted Postgres (Neon, Supabase…): set `DATABASE_URL` and `DB_SSL=true`.
* Change `JWT_SECRET` and the admin password in production.
