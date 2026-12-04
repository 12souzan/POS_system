import { ReactNode } from 'react';
import { Badge } from '@/components/ui';
import type { CardRole } from '@/components/ResponsiveTable';
import { imgUrl, money } from './api';

export type FieldDef = {
  key: string; label: string;
  type?: 'text' | 'number' | 'email' | 'password' | 'textarea' | 'checkbox' | 'select' | 'date' | 'richtext' | 'image';
  options?: { value: string; label: string }[];
  from?: { path: string; label?: string };   // load select options from the API
  createOnly?: boolean; required?: boolean; defaultValue?: any;
  table?: boolean | ((r: any) => ReactNode);  // show in the table (true) or custom render
  card?: CardRole;                            // where it goes on the phone card (default: first = title, others = fields)
};
export type Resource = {
  title: string; singular: string; path: string; perm: string; fields: FieldDef[];
  extraColumns?: { label: string; render: (r: any) => ReactNode; card?: CardRole }[];
  extraActions?: (r: any) => { href: string; icon: string; label: string }[];
  footer?: (totals: any) => ReactNode;   // <tr> shown under the table (uses totals returned by the API)
  summary?: (totals: any) => [ReactNode, ReactNode][];   // the same totals as label / value lines for phones
};

const active: FieldDef = { key: 'isActive', label: 'Active', type: 'checkbox', defaultValue: true, card: 'badge', table: (r) => <Badge value={r.isActive ? 'paid' : 'draft'} label={r.isActive ? 'Active' : 'Inactive'} /> };

// Customers & suppliers: only the fields the shop really uses.
const contact: FieldDef[] = [
  { key: 'name', label: 'Name', required: true, table: true },
  { key: 'phoneNumber', label: 'Phone', table: true, card: 'subtitle' },
  { key: 'email', label: 'Email', type: 'email', table: true, card: 'full' },
  { key: 'address', label: 'Address' },
  { key: 'city', label: 'City', table: true },
  active,
];

export const RESOURCES: Record<string, Resource> = {
  products: {
    title: 'Products', singular: 'Product', path: '/products', perm: 'products',
    fields: [
      { key: 'image', label: 'Photo', type: 'image', card: 'leading',
        table: (r) => (r.image
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={imgUrl(r.image)} alt="" className="h-10 w-10 rounded-lg object-cover" />
          : <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-300">–</span>) },
      { key: 'name', label: 'Name', required: true, table: true },
      { key: 'code', label: 'Code / barcode', required: true, table: true, card: 'subtitle' },
      { key: 'categoryId', label: 'Category', type: 'select', from: { path: '/categories' } },
      { key: 'brandId', label: 'Brand', type: 'select', from: { path: '/brands', label: 'title' } },
      { key: 'unitId', label: 'Unit (piece / metre)', type: 'select', from: { path: '/units', label: 'unitName' }, required: true },
      { key: 'cost', label: 'Cost (per 1 unit)', type: 'number', required: true, table: (r) => money(r.cost) },
      { key: 'price', label: 'Main price (per 1 unit)', type: 'number', required: true,
        table: (r) => <span>{money(r.price)} <span className="text-xs text-slate-400">/ {r.unit?.unitCode ?? 'unit'}</span></span> },
      { key: 'qty', label: 'Stock quantity', type: 'number', defaultValue: 0 },
      { key: 'alertQuantity', label: 'Low-stock alert quantity', type: 'number' },
      { key: 'details', label: 'Details (bold, italic, links…)', type: 'richtext' },
      active,
    ],
    extraColumns: [
      { label: 'Category', render: (r) => r.category?.name ?? '' },
      { label: 'Stock', render: (r) => (
        <span className={r.alertQuantity != null && r.qty <= r.alertQuantity ? 'font-semibold text-orange-600' : ''}>
          {r.qty} <span className="text-xs text-slate-400">{r.unit?.unitCode}</span>
        </span>
      ) },
    ],
    extraActions: (r) => [{ href: `/products/${r.id}`, icon: 'eye', label: 'Details & customer prices' }],
    footer: (t) => (
      <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold">
        <td className="td" colSpan={3}>Totals — {t.count} products</td>
        <td className="td">{money(t.sumCost)}</td>
        <td className="td">{money(t.sumPrice)}</td>
        <td className="td text-xs font-normal text-slate-500" colSpan={3}>Stock value: cost {money(t.stockCost)} · selling {money(t.stockPrice)}</td>
      </tr>
    ),
    summary: (t) => [['Products', t.count], ['Sum of costs', money(t.sumCost)], ['Sum of prices', money(t.sumPrice)], ['Stock value (cost)', money(t.stockCost)], ['Stock value (selling)', money(t.stockPrice)]],
  },
  categories: { title: 'Categories', singular: 'Category', path: '/categories', perm: 'category',
    fields: [{ key: 'name', label: 'Name', required: true, table: true }, { key: 'parentId', label: 'Parent category', type: 'select', from: { path: '/categories' } }, active],
    extraColumns: [{ label: 'Parent', render: (r) => r.parent?.name ?? '' }] },
  brands: { title: 'Brands', singular: 'Brand', path: '/brands', perm: 'brand',
    fields: [{ key: 'title', label: 'Title', required: true, table: true }, active] },
  units: { title: 'Units', singular: 'Unit', path: '/units', perm: 'unit',
    fields: [{ key: 'unitCode', label: 'Short code (pc, m)', required: true, table: true }, { key: 'unitName', label: 'Name (Piece, Metre)', required: true, table: true }, active] },
  customers: { title: 'Customers', singular: 'Customer', path: '/customers', perm: 'customers', fields: contact,
    extraColumns: [
      { label: 'Invoices', render: (r) => r.invoices ?? 0 },
      { label: 'Total billed', render: (r) => money(r.billed) },
      { label: 'Due', render: (r) => <span className={r.due > 0.001 ? 'rounded bg-orange-100 px-2 py-0.5 font-semibold text-orange-700' : 'text-slate-400'}>{money(r.due)}</span> },
    ],
    extraActions: (r) => [
      { href: `/customers/${r.id}/prices`, icon: 'tag', label: 'Price log (what he bought and at which price)' },
      { href: `/customers/${r.id}`, icon: 'file', label: 'Invoices & statement' },
    ] },
  suppliers: { title: 'Suppliers', singular: 'Supplier', path: '/suppliers', perm: 'suppliers', fields: contact },
  users: { title: 'Users', singular: 'User', path: '/users', perm: 'users',
    fields: [
      { key: 'name', label: 'Name', required: true, table: true },
      { key: 'email', label: 'Email', type: 'email', required: true, table: true, card: 'subtitle' },
      { key: 'password', label: 'Password (leave empty to keep)', type: 'password' },
      { key: 'phone', label: 'Phone' },
      { key: 'roleId', label: 'Role', type: 'select', from: { path: '/roles' }, required: true },
      active,
    ],
    extraColumns: [{ label: 'Role', render: (r) => r.role?.name ?? '' }] },
};

// DISABLED for now (kept for later): customer groups.
//   'customer-groups': { title: 'Customer groups', singular: 'Customer group', path: '/customer-groups', perm: 'customer_group', fields: [...] },

export const PERMISSION_MODULES = [
  'products', 'category', 'brand', 'unit', 'customers', 'suppliers', 'sales', 'purchases', 'proposals', 'reports', 'users', 'roles', 'settings',
];
export const PERMISSION_ACTIONS = ['index', 'add', 'edit', 'delete'];
