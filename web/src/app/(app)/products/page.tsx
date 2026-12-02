'use client';
import { useState } from 'react';
import ImportModal from '@/components/ImportModal';
import { Icon } from '@/components/icons';
import ResourcePage from '@/components/ResourcePage';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { downloadCsv } from '@/lib/csv';
import { RESOURCES } from '@/lib/resources';

const HEADERS = ['code', 'name', 'category', 'brand', 'unit', 'cost', 'price', 'qty', 'alert_quantity'];

export default function ProductsPage() {
  const { can } = useAuth();
  const [importing, setImporting] = useState(false);
  const [reload, setReload] = useState(0);

  const exportCsv = async () => {
    const r = await api('/products?all=1');
    downloadCsv('products.csv', [HEADERS, ...r.data.map((p: any) => [p.code, p.name, p.category?.name ?? '', p.brand?.title ?? '', p.unit?.unitName ?? '', p.cost, p.price, p.qty, p.alertQuantity ?? ''])]);
  };

  return (
    <>
      <ResourcePage key={reload} res={RESOURCES.products} toolbar={
        <>
          <button className="btn-ghost" onClick={exportCsv}><Icon name="download" className="h-4 w-4" /> Export</button>
          {can('products-add') && <button className="btn-ghost" onClick={() => setImporting(true)}><Icon name="upload" className="h-4 w-4" /> Import</button>}
        </>
      } />
      {importing && (
        <ImportModal title="Import products (CSV)" endpoint="/products/import" headers={HEADERS}
          example={['LED-9W', 'LED bulb 9W', 'Bulbs', 'Philips', 'Piece', 0.6, 1.5, 100, 10]}
          hint="Products are matched by code: existing codes are updated, new codes are created. Category, brand and unit are matched by name (created if missing)."
          onClose={() => setImporting(false)} onDone={() => setReload((n) => n + 1)} />
      )}
    </>
  );
}
