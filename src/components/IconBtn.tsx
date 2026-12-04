'use client';
import Link from 'next/link';
import { Icon } from './icons';

const TONES: Record<string, string> = {
  brand: 'text-brand-600 hover:bg-brand-50',
  red: 'text-red-500 hover:bg-red-50',
  green: 'text-emerald-600 hover:bg-emerald-50',
  orange: 'text-orange-600 hover:bg-orange-100',
  slate: 'text-slate-500 hover:bg-slate-100',
};

/** Round icon button used for table actions (view, edit, delete, pay, print...). */
export default function IconBtn({ icon, label, onClick, href, tone = 'slate' }: {
  icon: string; label: string; onClick?: () => void; href?: string; tone?: keyof typeof TONES;
}) {
  const cls = `inline-flex h-10 w-10 md:h-8 md:w-8 items-center justify-center rounded-lg transition ${TONES[tone]}`;
  return href ? (
    <Link href={href} title={label} aria-label={label} className={cls}><Icon name={icon} className="h-[18px] w-[18px]" /></Link>
  ) : (
    <button type="button" title={label} aria-label={label} onClick={onClick} className={cls}><Icon name={icon} className="h-[18px] w-[18px]" /></button>
  );
}
