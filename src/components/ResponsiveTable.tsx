'use client';
import { ReactNode } from 'react';

/**
 * Where a column goes when a row is shown as a card on a phone:
 *  leading  – left of the title (photo, avatar)
 *  title    – bold first line (default: the first column)
 *  subtitle – small grey line under the title
 *  badge    – top-right corner (status, amounts)
 *  field    – "LABEL / value" in a 2-column grid (default for the other columns)
 *  full     – like field, but the full card width (long text, inputs)
 *  hidden   – not on the card
 * Row actions (the icon buttons) go in a bar at the bottom of the card.
 */
export type CardRole = 'leading' | 'title' | 'subtitle' | 'badge' | 'field' | 'full' | 'hidden';

export type Col<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T, index: number) => ReactNode;
  align?: 'right' | 'center';
  /** Classes for the column's <th> and <td> on desktop. */
  className?: string;
  /** Extra classes for one desktop <td>, per row. */
  cellClassName?: (row: T, index: number) => string | undefined;
  card?: CardRole;
  /** Label on the card (defaults to `header`; '' hides it). */
  cardLabel?: ReactNode;
  /** Content on the card instead of `cell`. */
  cardCell?: (row: T, index: number) => ReactNode;
};

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

const ALIGN = { right: 'text-right', center: 'text-center' };

/**
 * One table for every screen. From 768px wide (and always when printing) it is a normal table;
 * on phones every row becomes a card that is easy to read and tap. Use it for every list.
 */
export default function ResponsiveTable<T>({
  rows, columns, rowKey, actions, rowClassName, cardClassName, empty = 'No records',
  footer, summary, expanded, after, wrapClassName = 'card overflow-x-auto', tableClassName = 'w-full text-sm',
  headClassName = 'border-b border-slate-200 bg-slate-50', bodyClassName = 'divide-y divide-slate-100', hideHeader,
}: {
  rows: T[];
  columns: Col<T>[];
  rowKey: (row: T, index: number) => string | number;
  /** Icon buttons for a row: end of the row on desktop, bottom bar of the card on phones. */
  actions?: (row: T, index: number) => ReactNode;
  /** Extra classes for the desktop row (colours for unpaid / returned…). */
  rowClassName?: (row: T, index: number) => string | undefined;
  /** Extra classes for the phone card (defaults to rowClassName). */
  cardClassName?: (row: T, index: number) => string | undefined;
  /** Shown when there are no rows. */
  empty?: ReactNode;
  /** <tr> rows for the desktop <tfoot> (totals). */
  footer?: ReactNode;
  /** The same totals for phones, shown under the cards. */
  summary?: ReactNode;
  /** Extra content under a row (desktop: a full-width row, phone: bottom of the card). */
  expanded?: (row: T, index: number) => ReactNode;
  /** Shown under the table and under the cards (e.g. the pager). */
  after?: ReactNode;
  wrapClassName?: string;
  tableClassName?: string;
  headClassName?: string;
  bodyClassName?: string;
  hideHeader?: boolean;
}) {
  const roles: CardRole[] = columns.map((c) => c.card ?? 'field');
  if (!columns.some((c) => c.card === 'title')) {
    const first = columns.findIndex((c) => c.card === undefined);
    if (first >= 0) roles[first] = 'title';
  }
  const pick = (role: CardRole) => columns.filter((_, i) => roles[i] === role);
  const leading = pick('leading'), titles = pick('title'), subtitles = pick('subtitle'), badges = pick('badge');
  const fields = columns.filter((_, i) => roles[i] === 'field' || roles[i] === 'full');
  const show = (c: Col<T>, r: T, i: number) => (c.cardCell ?? c.cell)(r, i);
  const span = columns.length + (actions ? 1 : 0);

  return (
    <>
      {/* Desktop, tablet and print: the table */}
      <div className={cx('hidden md:block print:block', wrapClassName)}>
        <table className={tableClassName}>
          {!hideHeader && (
            <thead className={headClassName}>
              <tr>
                {columns.map((c) => <th key={c.key} className={cx('th', c.align && ALIGN[c.align], c.className)}>{c.header}</th>)}
                {actions && <th className="th print:hidden" />}
              </tr>
            </thead>
          )}
          <tbody className={bodyClassName}>
            {rows.map((r, i) => {
              const more = expanded?.(r, i);
              return [
                <tr key={rowKey(r, i)} className={rowClassName?.(r, i)}>
                  {columns.map((c) => <td key={c.key} className={cx('td', c.align && ALIGN[c.align], c.className, c.cellClassName?.(r, i))}>{c.cell(r, i)}</td>)}
                  {actions && <td className="td print:hidden"><div className="flex justify-end gap-0.5">{actions(r, i)}</div></td>}
                </tr>,
                more ? <tr key={`${rowKey(r, i)}-more`}><td colSpan={span} className="bg-slate-50 px-6 py-3">{more}</td></tr> : null,
              ];
            })}
            {!rows.length && <tr><td colSpan={span} className="td py-10 text-center text-slate-400">{empty}</td></tr>}
          </tbody>
          {footer && <tfoot>{footer}</tfoot>}
        </table>
        {after}
      </div>

      {/* Phones: one card per row */}
      <div className="space-y-2 md:hidden print:hidden">
        {rows.map((r, i) => {
          const acts = actions?.(r, i);
          const more = expanded?.(r, i);
          const hasHead = leading.length + titles.length + subtitles.length + badges.length > 0;
          return (
            <div key={rowKey(r, i)} className={cx('rounded-xl border border-slate-200 bg-white p-3.5 text-sm shadow-sm', (cardClassName ?? rowClassName)?.(r, i))}>
              {hasHead && (
                <div className="flex items-start gap-3">
                  {leading.map((c) => <div key={c.key} className="shrink-0">{show(c, r, i)}</div>)}
                  <div className="min-w-0 flex-1">
                    {titles.map((c) => <div key={c.key} className="break-words text-[15px] font-semibold leading-snug text-slate-900">{show(c, r, i)}</div>)}
                    {subtitles.map((c) => <div key={c.key} className="mt-0.5 text-xs text-slate-500">{show(c, r, i)}</div>)}
                  </div>
                  {badges.length > 0 && (
                    <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                      {badges.map((c) => <div key={c.key}>{show(c, r, i)}</div>)}
                    </div>
                  )}
                </div>
              )}
              {fields.length > 0 && (
                <dl className={cx('grid grid-cols-2 gap-x-4 gap-y-2.5', hasHead && 'mt-3 border-t border-slate-100 pt-3')}>
                  {fields.map((c) => {
                    const label = c.cardLabel ?? c.header;
                    return (
                      <div key={c.key} className={cx('min-w-0', roles[columns.indexOf(c)] === 'full' && 'col-span-2')}>
                        {label ? <dt className="mb-0.5 text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</dt> : null}
                        <dd className="min-w-0 break-words text-slate-700">{show(c, r, i)}</dd>
                      </div>
                    );
                  })}
                </dl>
              )}
              {acts && (
                <div className="-mx-1.5 -mb-1.5 mt-2.5 flex flex-wrap items-center justify-end gap-1 border-t border-slate-100 pt-1.5">{acts}</div>
              )}
              {more ? <div className="mt-3 border-t border-slate-100 pt-3">{more}</div> : null}
            </div>
          );
        })}
        {!rows.length && <div className="rounded-xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-400">{empty}</div>}
        {summary}
        {after && <div className="card">{after}</div>}
      </div>
    </>
  );
}

/** A totals box for phones: label / value lines. */
export function MobileSummary({ title = 'Totals', items }: { title?: ReactNode; items: [ReactNode, ReactNode][] }) {
  return (
    <div className="rounded-xl border-2 border-slate-300 bg-slate-50 p-3.5 text-sm">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</div>
      <div className="space-y-1">
        {items.map(([l, v], i) => <div key={i} className="flex justify-between gap-3"><span className="text-slate-600">{l}</span><span className="text-right font-semibold">{v}</span></div>)}
      </div>
    </div>
  );
}
