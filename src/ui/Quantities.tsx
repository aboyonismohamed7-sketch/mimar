import { useMemo, useState } from 'react';
import type { Dict, Lang } from '../i18n';
import { DEFAULT_SETTINGS, takeoff, toCSV, type Group, type PriceKey, type Settings } from '../model/quantities';
import type { Project } from '../model/types';
import { setState, toast, updateProject, useApp } from '../store';
import { Btn, Field, Icon, NumberInput } from './kit';

const GROUPS: Group[] = ['structure', 'masonry', 'finishes', 'openings'];
const NUM_KEYS: (keyof Settings)[] = [
  'slabThickness', 'beamWidth', 'beamDepth', 'columnA', 'columnB', 'maxColumnSpan', 'footingW', 'footingD', 'footingH', 'tieBeamW', 'tieBeamH',
  'blinding', 'blocksPerM2', 'steelSlab', 'steelBeam', 'steelColumn', 'steelFooting', 'steelTie', 'wasteBlocks', 'wasteConcrete', 'wasteSteel', 'wasteTiles', 'bathTileHeight',
];

export const money = (n: number, cur: string, lang: Lang) => `${cur} ${Math.round(n).toLocaleString(lang === 'en' ? 'en-US' : 'en-US')}`;

export default function Quantities({ p, t, lang }: { p: Project; t: Dict; lang: Lang }) {
  const s = useApp((x) => x.settings);
  const tk = useMemo(() => takeoff(p, s), [p, s]);
  const [open, setOpen] = useState(false);
  const [how, setHow] = useState<string | null>(null);
  const setS = (patch: Partial<Settings>) => setState((x) => ({ settings: { ...x.settings, ...patch } }));

  const exportCSV = () => {
    const csv = toCSV(tk, t.lines, t.units, s.currency);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `${p.name.replace(/[^\p{L}\p{N}]+/gu, '_')}_BOQ.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };
  const copy = async () => {
    const txt = tk.lines.map((l) => `${t.lines[l.id]}\t${l.qty} ${t.units[l.unit]}\t${s.currency} ${l.cost}`).join('\n') + `\n${t.qty.total}\t${s.currency} ${tk.total}`;
    try {
      await navigator.clipboard.writeText(txt);
      toast(t.qty.copied);
    } catch {
      toast(txt.slice(0, 200));
    }
  };

  const cards = [
    { k: t.qty.area, v: `${tk.summary.floorArea}`, u: t.units.m2 },
    { k: t.qty.concrete, v: `${tk.summary.concrete}`, u: t.units.m3 },
    { k: t.qty.steel, v: `${tk.summary.steelTon}`, u: t.units.ton },
    { k: t.qty.blocks, v: tk.summary.blocks.toLocaleString('en-US'), u: t.units.pcs },
    { k: t.qty.columns, v: `${tk.summary.columns}`, u: '' },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 pt-4 pb-10 print:text-black" data-lenis-prevent>
      <div className="relative overflow-hidden rounded-3xl border border-[#f0a63a]/30 bg-gradient-to-br from-[#2a1d0a] via-[#141821] to-[#0e1219] p-5">
        <div aria-hidden="true" className="absolute -top-20 -end-16 size-64 rounded-full bg-[#f0a63a]/20 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-sm text-[#ffcf7a]">{t.qty.total}</div>
            <div className="num mt-1 text-4xl font-extrabold tracking-tight sm:text-5xl" dir="ltr">{money(tk.total, s.currency, lang)}</div>
            <div className="num mt-1 text-sm text-soft" dir="ltr">{money(tk.summary.costPerM2, s.currency, lang)} <span className="text-muted">{t.qty.perM2}</span></div>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            <Btn icon="download" onClick={exportCSV}>{t.qty.export}</Btn>
            <Btn icon="copy" onClick={copy}>{t.qty.copy}</Btn>
            <Btn icon="printer" onClick={() => window.print()}>{t.qty.print}</Btn>
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {cards.map((c) => (
          <div key={c.k} className="glass rounded-2xl p-3">
            <div className="text-xs text-muted">{c.k}</div>
            <div className="num mt-0.5 text-xl font-bold" dir="ltr">{c.v} <span className="text-sm font-normal text-muted">{c.u}</span></div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4">
        {GROUPS.map((g) => {
          const lines = tk.lines.filter((l) => l.group === g);
          if (!lines.length) return null;
          const sub = lines.reduce((a, l) => a + l.cost, 0);
          return (
            <section key={g} className="glass overflow-hidden rounded-3xl">
              <header className="flex items-center justify-between border-b border-white/5 px-4 py-3">
                <h3 className="font-bold">{t.qty.groups[g]}</h3>
                <span className="num text-sm text-[#ffcf7a]" dir="ltr">{money(sub, s.currency, lang)}</span>
              </header>
              <ul>
                {lines.map((l) => (
                  <li key={l.id} className="border-t border-white/5 first:border-t-0">
                    <button type="button" onClick={() => setHow(how === l.id ? null : l.id)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-start hover:bg-white/[0.03]" aria-expanded={how === l.id}>
                      <span className="flex-1 font-medium">{t.lines[l.id]}</span>
                      <span className="num w-28 text-end font-semibold" dir="ltr">{l.qty.toLocaleString('en-US')} <span className="text-xs font-normal text-muted">{t.units[l.unit]}</span></span>
                      <span className="num hidden w-28 text-end text-soft sm:block" dir="ltr">{money(l.cost, s.currency, lang)}</span>
                      <span className="text-muted"><Icon name="eye" size={16} /></span>
                    </button>
                    {how === l.id && (
                      <div className="flex flex-wrap justify-between gap-2 bg-black/20 px-4 py-2.5 text-xs text-muted">
                        <span dir="ltr" className="num">{l.how}</span>
                        <span className="num sm:hidden" dir="ltr">{money(l.cost, s.currency, lang)}</span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <p className="mt-4 text-xs leading-relaxed text-muted">{t.qty.note}</p>

      <section className="glass mt-4 rounded-3xl print:hidden">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-14 w-full items-center justify-between px-4 font-bold">
          <span className="flex items-center gap-2"><Icon name="gear" /> {t.qty.settings}</span>
          <span className={`transition-transform ${open ? 'rotate-90' : ''}`}><Icon name="back" /></span>
        </button>
        {open && (
          <div className="border-t border-white/5 p-4">
            <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label={t.plan.floors}><NumberInput value={p.floors} step={1} onChange={(v) => updateProject((x) => ({ ...x, floors: Math.max(1, Math.min(20, Math.round(v))) }))} /></Field>
              <Field label={t.plan.floorHeight}><NumberInput value={p.floorHeight} step={0.1} onChange={(v) => updateProject((x) => ({ ...x, floorHeight: Math.max(2.4, v) }))} /></Field>
              <Field label={t.settingsLabels.currency}>
                <select className="input" value={s.currency} onChange={(e) => setS({ currency: e.target.value })}>
                  {['₪', '$', 'JD', '€'].map((c) => <option key={c}>{c}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {NUM_KEYS.map((k) => (
                <Field key={k} label={t.settingsLabels[k]}><NumberInput value={s[k] as number} step={0.01} onChange={(v) => setS({ [k]: v } as Partial<Settings>)} /></Field>
              ))}
            </div>
            <h4 className="mt-5 mb-2 text-sm font-semibold text-muted">{s.currency}</h4>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(Object.keys(s.prices) as PriceKey[]).map((k) => (
                <Field key={k} label={t.priceLabels[k]}><NumberInput value={s.prices[k]} step={0.1} onChange={(v) => setS({ prices: { ...s.prices, [k]: v } })} /></Field>
              ))}
            </div>
            <div className="mt-4"><Btn icon="back" onClick={() => setState({ settings: DEFAULT_SETTINGS })}>{t.qty.reset}</Btn></div>
          </div>
        )}
      </section>
    </div>
  );
}
