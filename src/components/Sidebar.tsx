'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useSettings } from '@/lib/settings';
import { Icon } from './icons';
import Logo from './Logo';

type Item = { href: string; label: string; icon: string; perm: string | null };
type Entry = { type: 'link'; item: Item } | { type: 'group'; key: string; label: string; icon: string; items: Item[] };

const MENU: Entry[] = [
  { type: 'link', item: { href: '/dashboard', label: 'Dashboard', icon: 'dashboard', perm: null } },
  { type: 'group', key: 'sales', label: 'Sales', icon: 'cart', items: [
    { href: '/pos', label: 'Point of sale', icon: 'cart', perm: 'sales-add' },
    { href: '/sales', label: 'Invoices', icon: 'receipt', perm: 'sales-index' },
    { href: '/customers', label: 'Customers', icon: 'users', perm: 'customers-index' },
  ] },
    { type: 'group', key: 'products', label: 'Products', icon: 'bulb', items: [
    { href: '/products', label: 'Products', icon: 'bulb', perm: 'products-index' },
    { href: '/categories', label: 'Categories', icon: 'folder', perm: 'category-index' },
    { href: '/brands', label: 'Brands', icon: 'tag', perm: 'brand-index' },
    { href: '/units', label: 'Units (piece / metre)', icon: 'ruler', perm: 'unit-index' },
  ] },
  { type: 'group', key: 'purchases', label: 'Purchases', icon: 'truck', items: [
    { href: '/purchases', label: 'All purchases', icon: 'truck', perm: 'purchases-index' },
    { href: '/purchases/due', label: 'Due purchases', icon: 'alert', perm: 'purchases-index' },
    { href: '/purchases/new', label: 'New purchase', icon: 'plus', perm: 'purchases-add' },
    { href: '/suppliers', label: 'Suppliers', icon: 'store', perm: 'suppliers-index' },
  ] },

  { type: 'link', item: { href: '/proposals', label: 'Proposals', icon: 'clipboard', perm: 'proposals-index' } },
  { type: 'link', item: { href: '/reports', label: 'Reports', icon: 'chart', perm: 'reports-index' } },
  { type: 'group', key: 'admin', label: 'Administration', icon: 'sliders', items: [
    { href: '/users', label: 'Users', icon: 'user', perm: 'users-index' },
    { href: '/roles', label: 'Roles & permissions', icon: 'shield', perm: 'roles-index' },
    { href: '/settings', label: 'Shop settings & logo', icon: 'sliders', perm: 'settings-edit' },
  ] },
];

export default function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const path = usePathname();
  const { user, can, logout } = useAuth();
  const { settings } = useSettings();
  const [manual, setManual] = useState<Record<string, boolean>>({});

  // the most specific link wins (so "Due purchases" does not also light up "All purchases")
  const all = MENU.flatMap((e) => (e.type === 'link' ? [e.item] : e.items));
  const activeHref = all.filter((i) => path === i.href || path.startsWith(i.href + '/')).sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const linkCls = (active: boolean) => `group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${active ? 'bg-amber-400/15 font-medium text-amber-200' : 'text-slate-300 hover:bg-white/5 hover:text-white'}`;

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-slate-900/60 lg:hidden" onClick={onClose} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col bg-slate-950 text-slate-300 transition-transform lg:static lg:translate-x-0 print:hidden ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-4">
          <Logo size={44} card />
          <div className="min-w-0">
            <div className="truncate font-semibold leading-tight text-white">{settings.companyName}</div>
            <div className="text-xs text-amber-300">Point of sale</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {MENU.map((e) => {
            if (e.type === 'link') {
              if (e.item.perm && !can(e.item.perm)) return null;
              const active = activeHref === e.item.href;
              return (
                <Link key={e.item.href} href={e.item.href} onClick={onClose} className={linkCls(active)}>
                  {active && <span className="absolute -left-3 bottom-1.5 top-1.5 w-1 rounded-r bg-amber-400" />}
                  <Icon name={e.item.icon} className={`h-[18px] w-[18px] ${active ? 'text-amber-300' : 'text-slate-400 group-hover:text-amber-200'}`} />
                  {e.item.label}
                </Link>
              );
            }
            const items = e.items.filter((i) => !i.perm || can(i.perm));
            if (!items.length) return null;
            const hasActive = items.some((i) => i.href === activeHref);
            const isOpen = manual[e.key] ?? hasActive;
            return (
              <div key={e.key}>
                <button onClick={() => setManual({ ...manual, [e.key]: !isOpen })}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition hover:bg-white/5 ${hasActive ? 'text-white' : 'text-slate-300'}`}>
                  <Icon name={e.icon} className={`h-[18px] w-[18px] ${hasActive ? 'text-amber-300' : 'text-slate-400'}`} />
                  <span className="flex-1 text-left">{e.label}</span>
                  <Icon name="chevron" className={`h-4 w-4 text-slate-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="ml-[22px] mt-0.5 space-y-0.5 border-l border-white/10 pl-3">
                    {items.map((m) => {
                      const active = activeHref === m.href;
                      return (
                        <Link key={m.href} href={m.href} onClick={onClose} className={linkCls(active)}>
                          <Icon name={m.icon} className={`h-4 w-4 ${active ? 'text-amber-300' : 'text-slate-500 group-hover:text-amber-200'}`} />
                          {m.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="mb-3 flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-400 font-semibold text-slate-900">{user?.name?.[0]?.toUpperCase()}</div>
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-white">{user?.name}</div>
              <div className="truncate text-xs text-slate-400">{user?.roleName}</div>
            </div>
          </div>
          <button onClick={logout} className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-sm hover:bg-white/10">
            <Icon name="logout" className="h-4 w-4" /> Log out
          </button>
        </div>
      </aside>
    </>
  );
}
