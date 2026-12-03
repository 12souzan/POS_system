'use client';
import { useEffect, useRef, useState } from 'react';

const ALLOWED = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'A', 'P', 'BR', 'UL', 'OL', 'LI', 'H2', 'H3', 'H4', 'SPAN', 'DIV', 'BLOCKQUOTE']);
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META']);

/** Keeps only simple formatting (bold, italic, links, lists…). Everything else is stripped. */
export function sanitizeHtml(html: string): string {
  if (typeof window === 'undefined' || !html) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const walk = (node: Element) => {
    Array.from(node.children).forEach((ch) => {
      if (DROP.has(ch.tagName)) { ch.remove(); return; }
      walk(ch);
      if (!ALLOWED.has(ch.tagName)) { ch.replaceWith(...Array.from(ch.childNodes)); return; }
      Array.from(ch.attributes).forEach((a) => { if (!(ch.tagName === 'A' && a.name === 'href')) ch.removeAttribute(a.name); });
      if (ch.tagName === 'A') {
        const h = ch.getAttribute('href') ?? '';
        if (/^(https?:|mailto:|tel:)/i.test(h)) { ch.setAttribute('target', '_blank'); ch.setAttribute('rel', 'noopener noreferrer'); } else ch.removeAttribute('href');
      }
    });
  };
  walk(doc.body);
  return doc.body.innerHTML;
}

export function RichView({ html }: { html?: string | null }) {
  const [clean, setClean] = useState('');
  useEffect(() => setClean(sanitizeHtml(html ?? '')), [html]);
  if (!clean.trim()) return null;
  return <div className="rich" dangerouslySetInnerHTML={{ __html: clean }} />;
}

/** Small WYSIWYG editor: bold, italic, underline, headings, lists, links. */
export function RichEditor({ value, onChange }: { value: string; onChange: (html: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ref.current) ref.current.innerHTML = sanitizeHtml(value || ''); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const emit = () => onChange(ref.current?.innerHTML ?? '');
  const cmd = (c: string, v?: string) => { ref.current?.focus(); document.execCommand(c, false, v); emit(); };
  const link = () => {
    const url = prompt('Link address (https://…)');
    if (url) cmd('createLink', /^(https?:|mailto:|tel:)/i.test(url) ? url : `https://${url}`);
  };
  const Btn = ({ label, title, onClick, cls = '' }: { label: string; title: string; onClick: () => void; cls?: string }) => (
    <button type="button" title={title} onMouseDown={(e) => e.preventDefault()} onClick={onClick}
      className={`h-8 min-w-8 rounded px-2 text-sm text-slate-600 hover:bg-slate-200 ${cls}`}>{label}</button>
  );
  return (
    <div className="overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50 px-1.5 py-1">
        <Btn label="B" title="Bold" cls="font-bold" onClick={() => cmd('bold')} />
        <Btn label="I" title="Italic" cls="italic" onClick={() => cmd('italic')} />
        <Btn label="U" title="Underline" cls="underline" onClick={() => cmd('underline')} />
        <Btn label="H" title="Heading" cls="font-semibold" onClick={() => cmd('formatBlock', 'H3')} />
        <Btn label="¶" title="Normal text" onClick={() => cmd('formatBlock', 'P')} />
        <Btn label="• List" title="Bullet list" onClick={() => cmd('insertUnorderedList')} />
        <Btn label="1. List" title="Numbered list" onClick={() => cmd('insertOrderedList')} />
        <Btn label="Link" title="Add link" cls="text-brand-600" onClick={link} />
        <Btn label="Clear" title="Remove formatting" onClick={() => cmd('removeFormat')} />
      </div>
      <div ref={ref} contentEditable suppressContentEditableWarning onInput={emit} onBlur={emit} className="rich min-h-[130px] px-3 py-2 outline-none" />
    </div>
  );
}
