
'use client';

import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/icons';
import ResponsiveTable, { CardRole, MobileSummary } from '@/components/ResponsiveTable';
import { ErrorText, Field } from '@/components/ui';
import { api, fdate, money } from '@/lib/api';
import { downloadCsv } from '@/lib/csv';

const TABS = [
  ['daily', 'Daily'],
  ['monthly', 'Monthly'],
  ['yearly', 'Yearly'],
  ['products', 'Products'],
  ['customers', 'Customers'],
] as const;

type Tab = typeof TABS[number][0];

const iso = (d: Date) => d.toLocaleDateString('en-CA');
const now = new Date();

const safeArray = (value: any): any[] =>
  Array.isArray(value) ? value : [];

const safeNumber = (value: any): number => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const Stat = ({
  label,
  value,
  tone = '',
}: {
  label: string;
  value: string;
  tone?: string;
}) => (
  <div className="rounded-xl border border-slate-200 bg-white p-3">
    <div className="text-[11px] uppercase tracking-wide text-slate-500 sm:text-xs">
      {label}
    </div>
    <div className={`break-words text-lg font-semibold sm:text-xl ${tone}`}>
      {value}
    </div>
  </div>
);

/**
 * Report table: a table on desktop / print, cards on phones.
 * `card` says where each column goes on the phone card (see ResponsiveTable); `total` is the TOTAL row.
 */
function Table({
  head,
  rows,
  right = [],
  card = [],
  total,
}: {
  head: string[];
  rows: any[][];
  right?: number[];
  card?: (CardRole | undefined)[];
  total?: any[];
}) {
  const safeRows = safeArray(rows);

  return (
    <ResponsiveTable
      rows={safeRows}
      rowKey={(_r, i) => i}
      empty="No data for this period"
      rowClassName={() => 'hover:bg-slate-50'}
      columns={head.map((h, j) => ({
        key: `${h}-${j}`,
        header: h,
        align: right.includes(j) ? ('right' as const) : undefined,
        card: card[j],
        cell: (r: any[]) => safeArray(r)[j] ?? '—',
        // a corner value on the phone card gets its column name above it, so "0.00" is never unlabelled
        cardCell: card[j] === 'badge'
          ? (r: any[]) => <><div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{h}</div><div className="font-semibold">{safeArray(r)[j] ?? '—'}</div></>
          : undefined,
      }))}
      footer={
        total ? (
          <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold">
            {head.map((h, j) => (
              <td key={`${h}-${j}`} className={`td ${right.includes(j) ? 'text-right' : ''}`}>{total[j] ?? ''}</td>
            ))}
          </tr>
        ) : null
      }
      summary={
        total && safeRows.length ? (
          <MobileSummary title="Total" items={head.slice(1).map((h, j): [string, any] => [h, total[j + 1] ?? '—'])} />
        ) : null
      }
    />
  );
}

export default function Reports() {
  const [tab, setTab] = useState<Tab>('daily');

  const [date, setDate] = useState(iso(now));
  const [month, setMonth] = useState(iso(now).slice(0, 7));
  const [year, setYear] = useState(String(now.getFullYear()));

  const [from, setFrom] = useState(
    iso(new Date(now.getFullYear(), now.getMonth(), 1))
  );

  const [to, setTo] = useState(iso(now));

  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');

  const url = useMemo(() => {
    if (tab === 'daily') {
      return `/reports/daily?date=${date}`;
    }

    if (tab === 'monthly') {
      const [y, m] = month.split('-').map(Number);

      return `/reports/period?group=day&from=${month}-01&to=${iso(
        new Date(y, m, 0)
      )}`;
    }

    if (tab === 'yearly') {
      return `/reports/period?group=month&from=${year}-01-01&to=${year}-12-31`;
    }

    return `/reports/${tab}?from=${from}&to=${to}`;
  }, [tab, date, month, year, from, to]);

  useEffect(() => {
    let active = true;

    setData(null);
    setError('');

    api(url)
      .then((result) => {
        if (active) {
          setData(result);
        }
      })
      .catch((e) => {
        if (active) {
          setError(e?.message || 'Failed to load report');
        }
      });

    return () => {
      active = false;
    };
  }, [url]);

  const csv = (
    name: string,
    head: string[],
    rows: any[][]
  ) => {
    downloadCsv(`${name}.csv`, [head, ...safeArray(rows)]);
  };

  const totals = data?.totals ?? {};

  const periodTable = () => {
    const head = [
      'Period',
      'Invoices',
      'Sales',
      'Paid',
      'Due',
      'Cost',
      'Profit',
      'Purchases',
    ];

    const reportRows = safeArray(data?.rows);

    const rows = reportRows.map((r: any) => [
      r.period ?? '',
      safeNumber(r.invoices),
      safeNumber(r.sales),
      safeNumber(r.paid),
      safeNumber(r.due),
      safeNumber(r.cost),
      safeNumber(r.profit),
      safeNumber(r.purchases),
    ]);

    const displayRows = reportRows.map((r: any) => [
      r.period ?? '',
      safeNumber(r.invoices),
      money(safeNumber(r.sales)),
      money(safeNumber(r.paid)),
      money(safeNumber(r.due)),
      money(safeNumber(r.cost)),
      money(safeNumber(r.profit)),
      money(safeNumber(r.purchases)),
    ]);

    return (
      <>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Stat
            label="Invoices"
            value={String(safeNumber(totals.invoices))}
          />

          <Stat
            label="Sales"
            value={money(safeNumber(totals.sales))}
          />

          <Stat
            label="Paid"
            value={money(safeNumber(totals.paid))}
            tone="text-emerald-600"
          />

          <Stat
            label="Due"
            value={money(safeNumber(totals.due))}
          />

          <Stat
            label="Profit"
            value={money(safeNumber(totals.profit))}
          />

          <Stat
            label="Purchases"
            value={money(safeNumber(totals.purchases))}
          />
        </div>

        <Table
          head={head}
          right={[1, 2, 3, 4, 5, 6, 7]}
          card={[undefined, undefined, 'badge']}
          rows={displayRows}
          total={[
              'TOTAL',
              safeNumber(totals.invoices),
              money(safeNumber(totals.sales)),
              money(safeNumber(totals.paid)),
              money(safeNumber(totals.due)),
              money(safeNumber(totals.cost)),
              money(safeNumber(totals.profit)),
              money(safeNumber(totals.purchases)),
          ]}
        />

        <button
          className="btn-ghost"
          onClick={() => csv(`report-${tab}`, head, rows)}
        >
          <Icon name="download" className="h-4 w-4" />
          Export CSV
        </button>
      </>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="text-xl font-semibold">Reports</h1>

        <button
          className="btn-ghost"
          onClick={() => window.print()}
        >
          <Icon name="printer" className="h-4 w-4" />
          Print
        </button>
      </div>

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0 print:hidden">
      <div className="flex w-max gap-1 rounded-xl bg-white p-1 shadow-sm sm:w-auto sm:flex-wrap">
        {TABS.map(([k, l]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`shrink-0 rounded-lg px-4 py-2 text-sm font-medium ${
              tab === k
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {l}
          </button>
        ))}
      </div>
      </div>

      <div className="flex flex-wrap items-end gap-3 print:hidden">
        {tab === 'daily' && (
          <div className="w-full sm:w-48">
            <Field label="Day">
              <input
                type="date"
                className="input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
          </div>
        )}

        {tab === 'monthly' && (
          <div className="w-full sm:w-48">
            <Field label="Month">
              <input
                type="month"
                className="input"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              />
            </Field>
          </div>
        )}

        {tab === 'yearly' && (
          <div className="w-full sm:w-40">
            <Field label="Year">
              <input
                type="number"
                className="input"
                value={year}
                onChange={(e) => setYear(e.target.value)}
              />
            </Field>
          </div>
        )}

        {(tab === 'products' || tab === 'customers') && (
          <>
            <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
              <Field label="From">
                <input
                  type="date"
                  className="input"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </Field>
            </div>

            <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
              <Field label="To">
                <input
                  type="date"
                  className="input"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </Field>
            </div>
          </>
        )}
      </div>

      <ErrorText msg={error} />

      {!data && !error && (
        <p className="text-slate-400">Loading…</p>
      )}

      {data && (
        <div className="print-area space-y-4">

          {/* DAILY REPORT */}
          {tab === 'daily' && (
            <>
              <h2 className="font-semibold">
                Daily report —{' '}
                {data.date
                  ? fdate(data.date + 'T12:00:00')
                  : date}
              </h2>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <Stat
                  label="Invoices"
                  value={String(safeNumber(totals.invoices))}
                />

                <Stat
                  label="Sales"
                  value={money(safeNumber(totals.total))}
                />

                <Stat
                  label="Profit"
                  value={money(safeNumber(totals.profit))}
                />

                <Stat
                  label="Money received today"
                  value={money(safeNumber(totals.receivedToday))}
                  tone="text-emerald-600"
                />

                <Stat
                  label="Paid to suppliers"
                  value={money(safeNumber(totals.paidOutToday))}
                />

                <Stat
                  label="Purchases"
                  value={money(safeNumber(totals.purchasesTotal))}
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="card p-4">
                  <div className="mb-1 text-xs font-semibold uppercase text-slate-500">
                    Received by method
                  </div>

                  {safeArray(data.received).map((r: any, i: number) => (
                    <div
                      key={`${r.method ?? 'method'}-${i}`}
                      className="flex justify-between text-sm capitalize"
                    >
                      <span>{r.method ?? '—'}</span>
                      <b>{money(safeNumber(r.amount))}</b>
                    </div>
                  ))}

                  {!safeArray(data.received).length && (
                    <div className="text-sm text-slate-400">
                      Nothing received
                    </div>
                  )}
                </div>

                <div className="card p-4">
                  <div className="mb-1 text-xs font-semibold uppercase text-slate-500">
                    Paid to suppliers by method
                  </div>

                  {safeArray(data.paidOut).map((r: any, i: number) => (
                    <div
                      key={`${r.method ?? 'method'}-${i}`}
                      className="flex justify-between text-sm capitalize"
                    >
                      <span>{r.method ?? '—'}</span>
                      <b>{money(safeNumber(r.amount))}</b>
                    </div>
                  ))}

                  {!safeArray(data.paidOut).length && (
                    <div className="text-sm text-slate-400">
                      Nothing paid
                    </div>
                  )}
                </div>
              </div>

              <h3 className="font-semibold">Invoices</h3>

              <Table
                head={['Invoice', 'Customer', 'Total', 'Paid', 'Due']}
                right={[2, 3, 4]}
                card={['title', 'subtitle', 'field', 'field', 'badge']}
                rows={safeArray(data.sales).map((s: any) => [
                  s.referenceNo ?? '—',
                  s.customer ?? '—',
                  money(safeNumber(s.total)),
                  money(safeNumber(s.paid)),
                  <span
                    key="due"
                    className={
                      safeNumber(s.total) - safeNumber(s.paid) > 0.001
                        ? 'font-semibold text-orange-700'
                        : ''
                    }
                  >
                    {money(safeNumber(s.total) - safeNumber(s.paid))}
                  </span>,
                ])}
              />

              <h3 className="font-semibold">Purchases</h3>

              <Table
                head={['Reference', 'Supplier', 'Total', 'Paid', 'Status']}
                right={[2, 3]}
                card={['title', 'subtitle', 'field', 'field', 'badge']}
                rows={safeArray(data.purchases).map((s: any) => [
                  s.referenceNo ?? '—',
                  s.supplier || '—',
                  money(safeNumber(s.total)),
                  money(safeNumber(s.paid)),
                  s.status ?? '—',
                ])}
              />

              <button
                className="btn-ghost print:hidden"
                onClick={() =>
                  csv(
                    `daily-${data.date ?? date}`,
                    ['invoice', 'customer', 'total', 'paid'],
                    safeArray(data.sales).map((s: any) => [
                      s.referenceNo,
                      s.customer,
                      safeNumber(s.total),
                      safeNumber(s.paid),
                    ])
                  )
                }
              >
                <Icon name="download" className="h-4 w-4" />
                Export CSV
              </button>
            </>
          )}

          {/* MONTHLY AND YEARLY REPORTS */}
          {(tab === 'monthly' || tab === 'yearly') && (
            <>
              <h2 className="font-semibold">
                {tab === 'monthly'
                  ? `Monthly report — ${month}`
                  : `Yearly report — ${year}`}
              </h2>

              {periodTable()}
            </>
          )}

          {/* PRODUCTS REPORT */}
          {tab === 'products' && (
            <>
              <h2 className="font-semibold">
                Products report — {data.from ?? from} → {data.to ?? to}
              </h2>

              <Table
                head={[
                  'Code',
                  'Product',
                  'Sold',
                  'Revenue',
                  'Cost',
                  'Profit',
                  'In stock',
                ]}
                right={[2, 3, 4, 5, 6]}
                card={['subtitle', 'title', 'field', 'badge', 'field', 'field', 'field']}
                rows={safeArray(data.rows).map((r: any) => [
                  r.code ?? '—',
                  r.name ?? '—',
                  `${safeNumber(r.qtySold)} ${r.unit ?? ''}`,
                  money(safeNumber(r.revenue)),
                  money(safeNumber(r.cost)),
                  money(safeNumber(r.profit)),
                  `${safeNumber(r.stock)} ${r.unit ?? ''}`,
                ])}
              />

              <button
                className="btn-ghost print:hidden"
                onClick={() =>
                  csv(
                    'products-report',
                    [
                      'code',
                      'product',
                      'qty_sold',
                      'revenue',
                      'cost',
                      'profit',
                      'stock',
                    ],
                    safeArray(data.rows).map((r: any) => [
                      r.code,
                      r.name,
                      safeNumber(r.qtySold),
                      safeNumber(r.revenue),
                      safeNumber(r.cost),
                      safeNumber(r.profit),
                      safeNumber(r.stock),
                    ])
                  )
                }
              >
                <Icon name="download" className="h-4 w-4" />
                Export CSV
              </button>
            </>
          )}

          {/* CUSTOMERS REPORT */}
          {tab === 'customers' && (
            <>
              <h2 className="font-semibold">
                Customers report — {data.from ?? from} → {data.to ?? to}
              </h2>

              <Table
                head={[
                  'Customer',
                  'Phone',
                  'Invoices',
                  'Billed',
                  'Paid',
                  'Due',
                ]}
                right={[2, 3, 4, 5]}
                card={['title', 'subtitle', 'field', 'field', 'field', 'badge']}
                rows={safeArray(data.rows).map((r: any) => [
                  r.name ?? '—',
                  r.phone ?? '—',
                  safeNumber(r.invoices),
                  money(safeNumber(r.billed)),
                  money(safeNumber(r.paid)),
                  <span
                    key="due"
                    className={
                      safeNumber(r.due) > 0.001
                        ? 'rounded bg-orange-100 px-2 py-0.5 font-semibold text-orange-700'
                        : 'text-slate-400'
                    }
                  >
                    {money(safeNumber(r.due))}
                  </span>,
                ])}
              />

              <button
                className="btn-ghost print:hidden"
                onClick={() =>
                  csv(
                    'customers-report',
                    [
                      'customer',
                      'phone',
                      'invoices',
                      'billed',
                      'paid',
                      'due',
                    ],
                    safeArray(data.rows).map((r: any) => [
                      r.name,
                      r.phone,
                      safeNumber(r.invoices),
                      safeNumber(r.billed),
                      safeNumber(r.paid),
                      safeNumber(r.due),
                    ])
                  )
                }
              >
                <Icon name="download" className="h-4 w-4" />
                Export CSV
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
