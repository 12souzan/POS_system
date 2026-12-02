# Electra POS — NestJS + Next.js + PostgreSQL + Tailwind + Docker

Point of sale for a single-location electrical shop (lighting, cables…): sold by **piece** or **metre**, payments in
**Cash** or **Whish**, no tax, no warehouses, no billers.

```
pos-system/
├─ docker-compose.yml     db (Postgres) + api (NestJS) + web (Next.js) [+ optional mysql-legacy for the import]
├─ .env.example
├─ legacy/legacy.sql      your latest old database dump (only used for the one-time import)
├─ uploads/               product photos & uploaded files (mounted into the api container)
├─ tools/make_data_sql.py converts an old MySQL dump into legacy/pos-data.sql (PostgreSQL data for the new tables)
├─ api/src                NestJS: auth, users/roles, catalog, partners, products (+customer prices, import),
│                         sales, purchases, reports, proposals, uploads, settings, scripts/import-legacy.ts
└─ web/src                Next.js (App Router) + Tailwind
```

## 1. Run it
```bash
copy .env.example .env      # Windows (Mac/Linux: cp)  — then edit DB_PASSWORD and JWT_SECRET
docker compose up -d --build
docker compose logs -f api  # wait for "API running on http://localhost:4000"
```
Open **http://localhost:3000** — `admin@admin.com` / `admin123` (from `.env`).

## 2. NEW database with your OLD data  (deletes the current new database)

### Option A — ready-made SQL file (easiest: no Node, no MariaDB)
`legacy/pos-data.sql` already contains your old data converted for the new tables (old ids kept, stock from `products.qty`).
```bash
docker compose down -v
docker compose up -d --build                  # wait for "API running…" in: docker compose logs -f api   (it creates the empty tables)
docker compose cp legacy/pos-data.sql db:/tmp/pos-data.sql
docker compose exec db psql -U pos -d pos -v ON_ERROR_STOP=1 -f /tmp/pos-data.sql
```
(use `DB_USER` / `DB_NAME` from your `.env` if you changed them). No restart needed — log in with your OLD account.
Made a newer dump of the old system later? Regenerate the file: `python tools/make_data_sql.py legacy/legacy.sql > legacy/pos-data.sql`

### Option B — import script (same result)
```bash
docker compose --profile import up -d mysql-legacy && docker compose logs -f mysql-legacy   # wait for "ready for connections"
cd api && npm install && npm run import:legacy && cd ..
docker compose --profile import stop mysql-legacy
```
Imported: roles, users (old passwords work), units (+ Piece & Metre), categories, brands, customers, suppliers, products, stock,
sales, purchases, payments, shop name. Dropped on purpose: taxes, customer groups, warehouses, billers.
The old products have no photos linked (they all use the old placeholder), so add photos from the product form.

## 3. What is in this version
| Area | Details |
|---|---|
| Products | Table footer with **total cost / total price** (+ stock value); photo upload; rich-text details (bold, italic, links…); **Export / Import CSV**; detail page showing which customer paid which price |
| **Last price per customer** | When you sell a product to a customer, the price you gave him is remembered. Next time, selecting that customer shows **that price automatically** (orange "last price"); you can still type another price in the POS — the new one becomes the next "last price". The product's main price never changes |
| **Price log** | Customers → tag icon: every product sold to that customer, the price each time, and how it changed (history per product). Product page: the same by customer. Print / export CSV |
| Customers | List shows invoices, total billed and **due**; statement page with all invoices |
| Invoices (sales) | Orange rows when unpaid; print invoice; **return only some items** of an invoice (stock, total and refund update — see `docs/item-returns.md`) or the whole invoice; Export invoices / Export lines / **Import CSV** |
| Purchases | Invoice for every purchase; open a purchase to **add / edit / delete every payment** (date, method, note) — due is recalculated; **return some items** to the supplier or cancel the whole purchase (stock removed); **Due purchases** page with totals per supplier |
| Proposals | Printable quotation in the Electra template; add products from the catalogue or free lines |
| Reports | Daily, Monthly, Yearly, Products, Customers (print + CSV) |
| Look | Dark sidebar with sub-menus (Sales, Purchases, Products, Administration), logo in sidebar & login, electricity background icons |
| Settings | Shop name, phone, address and logo (Administration → Shop settings & logo) |

CSV formats: products → `code,name,category,brand,unit,cost,price,qty,alert_quantity` (existing codes are updated);
invoices → `invoice,date,customer,product_code,qty,unit_price,discount,paid_amount,payment_method,note`
(same-`invoice` rows = one invoice; stock is only reduced if you tick the box). Use the **Download template** button in the import window.

## 4. Develop without Docker for the apps
```bash
docker compose up -d db
cd api && npm install && npm run start:dev          # http://localhost:4000 (reads ../.env; photos go to api/uploads)
cd web && npm install && echo NEXT_PUBLIC_API_URL=http://localhost:4000 > .env.local && npm run dev
```

## 5. Production notes
* Change `DB_PASSWORD`, `JWT_SECRET`, `ADMIN_PASSWORD`; remove the `5432:5432` mapping from `db`.
* `NEXT_PUBLIC_API_URL` is baked in at build time (browser must reach it) — rebuild `web` after changing it; set `CORS_ORIGIN`.
* Tables are auto-created (`synchronize`). Use migrations for production (`DB_SYNC=false`).
* `GET /settings` and `/uploads/*` are public on purpose (login page logo, product photos).
* Times use `TZ=Asia/Beirut` (set in compose) so daily/monthly reports follow Lebanon time.

## 6. Troubleshooting
* **"Failed to fetch"** — `NEXT_PUBLIC_API_URL` must be reachable from the browser.
* **403** — give the role the permission in *Roles & permissions* (new modules: proposals, reports, settings).
* **Import: connection refused** — wait until MariaDB finished loading the dump.
* **Product photos** — upload them in the product form (old data has none).
