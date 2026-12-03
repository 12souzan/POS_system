-- Electra POS — PostgreSQL schema.

SET client_min_messages = warning;
-- Same tables and columns the old NestJS/TypeORM API created, so an existing database keeps working.
-- Safe to run again: everything is "IF NOT EXISTS" / "OR REPLACE".
-- Applied by:  npm run db:setup

CREATE TABLE IF NOT EXISTS "roles" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "updatedAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "name" varchar NOT NULL UNIQUE,
  "description" varchar,
  "permissions" jsonb NOT NULL DEFAULT '[]',          -- ["products-index","sales-add"] or ["*"]
  "isActive" boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS "users" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "updatedAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "name" varchar NOT NULL,
  "email" varchar NOT NULL UNIQUE,
  "password" varchar NOT NULL,                       -- bcrypt hash
  "phone" varchar,
  "roleId" integer REFERENCES "roles"("id"),
  "isActive" boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS "categories" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "updatedAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "name" varchar NOT NULL,
  "parentId" integer REFERENCES "categories"("id") ON DELETE SET NULL,
  "isActive" boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS "brands" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "updatedAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "title" varchar NOT NULL,
  "isActive" boolean NOT NULL DEFAULT true
);

-- Selling units: Piece, Metre... prices are per 1 unit, quantities may be decimal (2.5 m)
CREATE TABLE IF NOT EXISTS "units" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "updatedAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "unitCode" varchar NOT NULL,
  "unitName" varchar NOT NULL,
  "isActive" boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS "customers" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "updatedAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "name" varchar NOT NULL,
  "email" varchar,
  "phoneNumber" varchar,
  "address" varchar,
  "city" varchar,
  "isActive" boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS "suppliers" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "updatedAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "name" varchar NOT NULL,
  "email" varchar,
  "phoneNumber" varchar,
  "address" varchar,
  "city" varchar,
  "isActive" boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS "products" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "updatedAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "name" varchar NOT NULL,
  "code" varchar NOT NULL UNIQUE,
  "categoryId" integer REFERENCES "categories"("id") ON DELETE SET NULL,
  "brandId" integer REFERENCES "brands"("id") ON DELETE SET NULL,
  "unitId" integer REFERENCES "units"("id") ON DELETE SET NULL,
  "cost" numeric(14,2) NOT NULL DEFAULT 0,             -- per 1 unit
  "price" numeric(14,2) NOT NULL DEFAULT 0,            -- MAIN selling price per 1 unit
  "qty" double precision NOT NULL DEFAULT 0,           -- stock (single location)
  "alertQuantity" double precision,
  "image" text,                                        -- /uploads/... url
  "details" text,                                      -- rich text (HTML)
  "isActive" boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS "sales" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "updatedAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "referenceNo" varchar NOT NULL UNIQUE,
  "userId" integer REFERENCES "users"("id") ON DELETE SET NULL,
  "customerId" integer REFERENCES "customers"("id") ON DELETE SET NULL,
  "totalPrice" numeric(14,2) NOT NULL DEFAULT 0,       -- sum of the lines
  "orderDiscount" numeric(14,2) NOT NULL DEFAULT 0,
  "shippingCost" numeric(14,2) NOT NULL DEFAULT 0,
  "grandTotal" numeric(14,2) NOT NULL DEFAULT 0,
  "paidAmount" numeric(14,2) NOT NULL DEFAULT 0,
  "saleStatus" varchar NOT NULL DEFAULT 'completed',   -- completed | draft | returned
  "paymentStatus" varchar NOT NULL DEFAULT 'pending',  -- pending | partial | paid
  "note" text
);

CREATE TABLE IF NOT EXISTS "sale_items" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "updatedAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "saleId" integer NOT NULL REFERENCES "sales"("id") ON DELETE CASCADE,
  "productId" integer NOT NULL REFERENCES "products"("id") ON DELETE RESTRICT,
  "qty" double precision NOT NULL,                     -- quantity still sold (after returns)
  "returnedQty" double precision NOT NULL DEFAULT 0,   -- quantity given back by the customer
  "unitPrice" numeric(14,2) NOT NULL DEFAULT 0,        -- price per 1 unit used for THIS sale
  "discount" numeric(14,2) NOT NULL DEFAULT 0,
  "total" numeric(14,2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS "purchases" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "updatedAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "referenceNo" varchar NOT NULL UNIQUE,
  "userId" integer REFERENCES "users"("id") ON DELETE SET NULL,
  "supplierId" integer REFERENCES "suppliers"("id") ON DELETE SET NULL,
  "totalCost" numeric(14,2) NOT NULL DEFAULT 0,
  "orderDiscount" numeric(14,2) NOT NULL DEFAULT 0,
  "shippingCost" numeric(14,2) NOT NULL DEFAULT 0,
  "grandTotal" numeric(14,2) NOT NULL DEFAULT 0,
  "paidAmount" numeric(14,2) NOT NULL DEFAULT 0,
  "status" varchar NOT NULL DEFAULT 'received',        -- received | ordered | pending | returned
  "paymentStatus" varchar NOT NULL DEFAULT 'pending',  -- pending | partial | paid
  "note" text
);

CREATE TABLE IF NOT EXISTS "purchase_items" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "updatedAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "purchaseId" integer NOT NULL REFERENCES "purchases"("id") ON DELETE CASCADE,
  "productId" integer NOT NULL REFERENCES "products"("id") ON DELETE RESTRICT,
  "qty" double precision NOT NULL,                     -- quantity still kept (after returns)
  "returnedQty" double precision NOT NULL DEFAULT 0,   -- quantity sent back to the supplier
  "unitCost" numeric(14,2) NOT NULL DEFAULT 0,
  "discount" numeric(14,2) NOT NULL DEFAULT 0,
  "total" numeric(14,2) NOT NULL DEFAULT 0
);

-- Payments of sales AND purchases. A refund is a NEGATIVE amount.
CREATE TABLE IF NOT EXISTS "payments" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "updatedAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "referenceNo" varchar NOT NULL,
  "saleId" integer REFERENCES "sales"("id") ON DELETE CASCADE,
  "purchaseId" integer REFERENCES "purchases"("id") ON DELETE CASCADE,
  "userId" integer,
  "amount" numeric(14,2) NOT NULL DEFAULT 0,
  "change" numeric(14,2) NOT NULL DEFAULT 0,
  "method" varchar NOT NULL DEFAULT 'cash',            -- cash | whish
  "note" text
);

-- History of partially returned lines (see docs/item-returns.md)
CREATE TABLE IF NOT EXISTS "item_returns" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "updatedAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "saleId" integer,
  "purchaseId" integer,
  "itemId" integer NOT NULL,                           -- sale_items.id / purchase_items.id
  "productId" integer REFERENCES "products"("id") ON DELETE SET NULL,
  "qty" double precision NOT NULL,
  "unitPrice" numeric(14,2) NOT NULL DEFAULT 0,
  "amount" numeric(14,2) NOT NULL DEFAULT 0,
  "note" text,
  "userId" integer
);

CREATE TABLE IF NOT EXISTS "proposals" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "updatedAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "title" varchar NOT NULL,
  "subtitle" text,
  "intro" text,
  "customerName" varchar,
  "date" date,
  "companyName" varchar,
  "tel" varchar,
  "email" varchar,
  "thanks" text,
  "items" jsonb NOT NULL DEFAULT '[]',                 -- [{ description, qty, unitPrice }]
  "total" numeric(14,2) NOT NULL DEFAULT 0
);

-- One single row: shop name, contact details and logo (small data-URL image)
CREATE TABLE IF NOT EXISTS "settings" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "updatedAt" timestamp NOT NULL DEFAULT LOCALTIMESTAMP(0),
  "companyName" varchar NOT NULL DEFAULT 'My Shop',
  "phone" varchar,
  "email" varchar,
  "address" text,
  "logo" text
);

-- Indexes for the joins and filters the app uses
CREATE INDEX IF NOT EXISTS "idx_sales_customer"        ON "sales" ("customerId");
CREATE INDEX IF NOT EXISTS "idx_sales_created"         ON "sales" ("createdAt");
CREATE INDEX IF NOT EXISTS "idx_sale_items_sale"       ON "sale_items" ("saleId");
CREATE INDEX IF NOT EXISTS "idx_sale_items_product"    ON "sale_items" ("productId");
CREATE INDEX IF NOT EXISTS "idx_purchases_supplier"    ON "purchases" ("supplierId");
CREATE INDEX IF NOT EXISTS "idx_purchases_created"     ON "purchases" ("createdAt");
CREATE INDEX IF NOT EXISTS "idx_purchase_items_pur"    ON "purchase_items" ("purchaseId");
CREATE INDEX IF NOT EXISTS "idx_payments_sale"         ON "payments" ("saleId");
CREATE INDEX IF NOT EXISTS "idx_payments_purchase"     ON "payments" ("purchaseId");
CREATE INDEX IF NOT EXISTS "idx_item_returns_sale"     ON "item_returns" ("saleId");
CREATE INDEX IF NOT EXISTS "idx_item_returns_purchase" ON "item_returns" ("purchaseId");

-- "updatedAt" is refreshed automatically on every UPDATE (TypeORM used to do this in code)
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW."updatedAt" := LOCALTIMESTAMP(0);
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['roles','users','categories','brands','units','customers','suppliers','products','sales','sale_items',
                           'purchases','purchase_items','payments','item_returns','proposals','settings'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_updated ON %I', t, t);
    EXECUTE format('CREATE TRIGGER trg_%s_updated BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t, t);
    -- dates in the shop's local time, whole seconds (also fixes tables created by the old API)
    EXECUTE format('ALTER TABLE %I ALTER COLUMN "createdAt" SET DEFAULT LOCALTIMESTAMP(0), ALTER COLUMN "updatedAt" SET DEFAULT LOCALTIMESTAMP(0)', t);
  END LOOP;
END $$;
