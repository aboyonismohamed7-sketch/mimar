import { useEffect, useRef } from 'react';
import { parseDesigns, stripBlocks, type Design } from '../ai/claude';
import { ask, retry } from '../ai/run';
import type { Dict } from '../i18n';
import { STYLES } from '../model/styles';
import type { Project } from '../model/types';
import { downscale, loadPlanFile, readAsDataURL } from '../pdf';
import { setState, updateProject, useApp, type AiFile } from '../store';
import { Composer } from './Composer';
import { Btn, Icon } from './kit';

export async function fileToAi(f: File): Promise<AiFile> {
  if (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')) return (await loadPlanFile(f)).ai;
  const src = await downscale(await readAsDataURL(f), 1600);
  return { name: f.name, kind: 'image', mime: 'image/jpeg', data: src.split(',')[1] };
}

export function DesignCard({ d, t, onApply }: { d: Design; t: Dict; onApply: () => void }) {
  return (
    <div className="glass rounded-2xl p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-bold">{d.title}</div>
          <div className="text-xs text-[#ffcf7a]">{t.styles[d.style]}</div>
        </div>
        <div className="flex gap-1">
          {(d.palette.length ? d.palette : STYLES[d.style].palette).map((c, i) => (
            <span key={i} className="size-6 rounded-md ring-1 ring-white/15" style={{ background: c }} />
          ))}
        </div>
      </div>
      {d.why && <p className="mt-2 text-sm text-soft">{d.why}</p>}
      <dl className="mt-2 grid gap-1 text-xs text-muted">
        {d.materials?.length > 0 && <div><dt className="inline font-semibold text-soft">{t.design.materials}: </dt><dd className="inline">{d.materials.join('، ')}</dd></div>}
        {d.furniture?.length > 0 && <div><dt className="inline font-semibold text-soft">{t.design.furniture}: </dt><dd className="inline">{d.furniture.join('، ')}</dd></div>}
        {d.budget && <div><dt className="inline font-semibold text-soft">{t.design.budget}: </dt><dd className="inline" dir="auto">{d.budget}</dd></div>}
      </dl>
      <Btn icon="cube" className="mt-3 w-full" onClick={onApply}>{t.design.apply}</Btn>
    </div>
  );
}

export default function Assistant({ p, t }: { p: Project; t: Dict }) {
  const chat = useApp((s) => s.chats[p.id]);
  const busy = useApp((s) => s.aiBusy);
  const status = useApp((s) => s.aiStatus);
  const noKeys = useApp((s) => !Object.values(s.keys).some(Boolean));
  const sel = useApp((s) => s.selectedRoomId);
  const list = useRef<HTMLDivElement>(null);
  const pick = useRef<(() => void) | null>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [chat?.length, busy]);

  const applyDesign = (d: Design) =>
    updateProject((pp) =>
      sel ? { ...pp, rooms: pp.rooms.map((r) => (r.id === sel ? { ...r, style: d.style } : r)) } : { ...pp, style: d.style, rooms: pp.rooms.map((r) => ({ ...r, style: d.style })) },
    );

  const msgs = chat ?? [];
  return (
    <div className="flex h-full flex-col">
      {noKeys && (
        <div className="mx-3 mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-[#f0a63a]/40 bg-[#f0a63a]/10 p-3 text-sm">
          <span className="flex-1">{t.ai.keysHint}</span>
          <Btn icon="gear" onClick={() => setState({ showSettings: true })}>{t.common.settings}</Btn>
        </div>
      )}
      <div ref={list} className="min-h-0 flex-1 overflow-y-auto px-3 py-4" data-lenis-prevent>
        <div className="mx-auto w-full max-w-3xl space-y-3">
          {msgs.length === 0 ? (
            <div className="flex flex-col items-center pt-6 text-center sm:pt-14">
              <div className="mb-4 flex size-16 items-center justify-center rounded-3xl bg-gradient-to-br from-[#ffd98f] to-[#e8962c] text-[#1b1206] shadow-[0_10px_40px_-10px_rgba(240,166,58,.8)]"><Icon name="sparkle" size={30} /></div>
              <h2 className="text-2xl font-extrabold sm:text-3xl">{t.home.hello}</h2>
              <p className="mt-2 max-w-md text-soft">{t.ai.welcome}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {t.home.chips.map((c, i) => (
                  <button key={c} type="button" onClick={() => (i === 0 ? pick.current?.() : ask(c))}
                    className="min-h-11 rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm text-soft transition-colors hover:border-[#f0a63a]/50 hover:bg-white/[0.08]">{c}</button>
                ))}
              </div>
            </div>
          ) : (
            msgs.map((m, i) => {
              const designs = m.role === 'assistant' ? parseDesigns(m.text) : [];
              return (
                <div key={i}>
                  <Bubble role={m.role} text={m.role === 'assistant' ? stripBlocks(m.text) : m.text} error={m.error} files={m.files?.map((f) => f.name)} />
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                    {m.applied && <span className="flex items-center gap-1 text-[#7ee2b8]"><Icon name="check" size={14} /> {t.ai.applied}</span>}
                    {m.via && <span className="text-muted">{t.ai.via} {m.via}</span>}
                    {m.error && m.retry && i === msgs.length - 1 && (
                      <Btn icon="refresh" className="min-h-10" disabled={busy} onClick={() => retry(m.retry!.text)}>{t.ai.retry}</Btn>
                    )}
                    {m.error && <Btn icon="gear" className="min-h-10" onClick={() => setState({ showSettings: true })}>{t.common.settings}</Btn>}
                  </div>
                  {designs.length > 0 && (
                    <div className="mt-2 grid gap-2 sm:grid-cols-3">
                      {designs.map((d, j) => <DesignCard key={j} d={d} t={t} onApply={() => applyDesign(d)} />)}
                    </div>
                  )}
                </div>
              );
            })
          )}
          {busy && (
            <div className="flex items-center gap-2 text-sm text-muted" role="status">
              <span className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-bounce rounded-full bg-[#f0a63a]" style={{ animationDelay: `${i * 120}ms` }} />)}</span>
              {status ? `${t.ai.trying} ${status}…` : t.ai.thinking}
            </div>
          )}
        </div>
      </div>
      <div className="border-t border-white/5 bg-[#0b0f16]/80 p-3 pb-[max(.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl">
        <div className="mx-auto w-full max-w-3xl">
          <Composer t={t} busy={busy} pickRef={pick} onSend={(text, files) => ask(text, files)} />
        </div>
      </div>
    </div>
  );
}

function Bubble({ role, text, error, files }: { role: 'user' | 'assistant'; text: string; error?: boolean; files?: string[] }) {
  const me = role === 'user';
  return (
    <div className={`flex ${me ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed ${
        me ? 'rounded-ee-md bg-gradient-to-b from-[#ffcf7a] to-[#f0a63a] text-[#1b1206]' : error ? 'border border-[#ff6b6b]/40 bg-[#ff6b6b]/10' : 'glass rounded-es-md'
      }`} dir="auto">
        {files?.length ? <div className="mb-1 text-xs opacity-75">📎 {files.join(', ')}</div> : null}
        {text}
      </div>
    </div>
  );
}
