'use client';
import { imgUrl } from '@/lib/api';
import { useSettings } from '@/lib/settings';

/** Shop logo: the one uploaded in Settings, otherwise the default Electra logo (/logo.png). `card` = white rounded background (for dark areas). */
export default function Logo({ size = 40, card = false, className = '' }: { size?: number; card?: boolean; className?: string }) {
  const { settings } = useSettings();
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={settings.logo ? imgUrl(settings.logo) : '/logo.png'} alt={settings.companyName} style={{ height: size, maxWidth: size * 3 }} className={`object-contain ${className}`} />
  );
  return card ? <div className="inline-flex rounded-xl bg-white p-1.5 shadow-sm">{img}</div> : img;
}
