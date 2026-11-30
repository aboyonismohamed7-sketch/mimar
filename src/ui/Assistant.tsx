import { useEffect, useRef, useState } from 'react';
import { parseDesigns, stripBlocks, type Design } from '../ai/claude';
import { ask } from '../ai/run';
import type { Dict } from '../i18n';
import { STYLES } from '../model/styles';
import type { Project } from '../model/types';
import { downscale, loadPlanFile, readAsDataURL } from '../pdf';
import { setState, updateProject, useApp, type AiFile } from '../store';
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
  const hasKey = useApp((s) => !!s.apiKey);
  const sel = useApp((s) => s.selectedRoomId);
  const [text, setText] = useState('');
  const [files, setFiles] = useState<AiFile[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [chat?.length, busy]);

  const send = (msg = text) => {
    if (!msg.trim() && !files.length) return;
    ask(msg.trim() || t.ai.readPlanPrompt, files);
    setText('');
    setFiles([]);
  };

  const applyDesign = (d: Design) =>
    updateProject((pp) =>
      sel ? { ...pp, rooms: pp.rooms.map((r) => (r.id === sel ? { ...r, style: d.style } : r)) } : { ...pp, style: d.style, rooms: pp.rooms.map((r) => ({ ...r, style: d.style })) },
    );

  const msgs = chat ?? [];
  return (
    <div className="flex h-full flex-col">
      {!hasKey && (
        <div className="m-3 flex flex-wrap items-center gap-3 rounded-2xl border border-[#f0a63a]/40 bg-[#f0a63a]/10 p-3 text-sm">
          <span className="flex-1">{t.ai.needKey}</span>
          <Btn icon="gear" onClick={() => setState({ showSettings: true })}>{t.common.settings}</Btn>
        </div>
      )}
      <div ref={list} className="min-h-0 flex-1 overflow-y-auto px-3 py-4" data-lenis-prevent>
        <div className="mx-auto w-full max-w-3xl space-y-3">
        <Bubble role="assistant" text={t.ai.welcome} />
        {msgs.map((m, i) => {
          const designs = m.role === 'assistant' ? parseDesigns(m.text) : [];
          return (
            <div key={i}>
              <Bubble role={m.role} text={m.role === 'assistant' ? stripBlocks(m.text) : m.text} error={m.error} files={m.files?.map((f) => f.name)} />
              {m.applied && <div className="mt-1 flex items-center gap-1 text-xs text-[#7ee2b8]"><Icon name="check" size={14} /> {t.ai.applied}</div>}
              {designs.length > 0 && (
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {designs.map((d, j) => <DesignCard key={j} d={d} t={t} onApply={() => applyDesign(d)} />)}
                </div>
              )}
            </div>
          );
        })}
        {busy && (
          <div className="flex items-center gap-2 text-sm text-muted">
            <span className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-bounce rounded-full bg-[#f0a63a]" style={{ animationDelay: `${i * 120}ms` }} />)}</span>
            {t.ai.thinking}
          </div>
        )}
        {msgs.length === 0 && (
          <div className="flex flex-wrap gap-2 pt-2">
            {t.ai.suggestions.map((s) => (
              <button key={s} type="button" onClick={() => send(s)} className="min-h-11 rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm text-soft hover:bg-white/[0.08]">{s}</button>
            ))}
          </div>
        )}
        </div>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(); }} className="border-t border-white/5 bg-[#0d1118]/90 p-3 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-3xl">
        {files.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {files.map((f, i) => (
              <span key={i} className="flex items-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 py-1 text-xs">
                <Icon name={f.kind === 'pdf' ? 'plan' : 'camera'} size={14} /> {f.name}
                <button type="button" aria-label="remove" onClick={() => setFiles(files.filter((_, j) => j !== i))}><Icon name="close" size={14} /></button>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2">
          <Btn icon="clip" label={t.ai.attach} onClick={() => fileRef.current?.click()} />
          <input ref={fileRef} type="file" accept="application/pdf,image/*" multiple className="hidden"
            onChange={async (e) => { const fs = Array.from(e.target.files ?? []); e.target.value = ''; setFiles([...files, ...(await Promise.all(fs.map(fileToAi)))]); }} />
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} placeholder={t.ai.placeholder} dir="auto"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            className="input max-h-32 min-h-11 flex-1 resize-none py-2.5" />
          <Btn type="submit" primary icon="send" label={t.ai.send} busy={busy} className="rtl:[&_svg]:-scale-x-100" />
        </div>
        </div>
      </form>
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
