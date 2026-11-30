import { useEffect, useRef, useState } from 'react';
import type { Dict } from '../i18n';
import type { AiFile } from '../store';
import { fileToAi } from './Assistant';
import { Btn, Icon } from './kit';

/** The chat box: attach a plan or photo, type, send. Used on the home page and in the assistant. */
export function Composer({ t, onSend, busy, big, placeholder, pickRef }: {
  t: Dict; onSend: (text: string, files: AiFile[]) => void; busy?: boolean; big?: boolean; placeholder?: string;
  /** Lets a parent open the file picker (e.g. a "read my plan" chip) */
  pickRef?: React.MutableRefObject<(() => void) | null>;
}) {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<AiFile[]>([]);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (pickRef) pickRef.current = () => fileRef.current?.click();
  }, [pickRef]);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [text]);

  const send = () => {
    if (busy || loading || (!text.trim() && !files.length)) return;
    onSend(text.trim() || t.ai.readPlanPrompt, files);
    setText('');
    setFiles([]);
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); send(); }}
      className={`rounded-[26px] border border-white/12 bg-[#121826]/85 p-2 shadow-[0_20px_60px_-20px_rgba(0,0,0,.8)] backdrop-blur-xl transition-colors focus-within:border-[#f0a63a]/60 ${big ? 'sm:p-3' : ''}`}>
      {(files.length > 0 || loading) && (
        <div className="flex flex-wrap gap-2 px-1 pt-1 pb-2">
          {files.map((f, i) => (
            <span key={i} className="flex max-w-full items-center gap-1.5 rounded-xl bg-white/[0.07] py-1.5 ps-2.5 pe-1 text-xs">
              <Icon name={f.kind === 'pdf' ? 'plan' : 'camera'} size={14} />
              <span className="truncate" dir="ltr">{f.name}</span>
              {f.pages && <span className="text-muted">· {f.pages.length}p</span>}
              <button type="button" aria-label={t.common.delete} className="flex size-7 items-center justify-center rounded-lg hover:bg-white/10" onClick={() => setFiles(files.filter((_, j) => j !== i))}><Icon name="close" size={14} /></button>
            </span>
          ))}
          {loading && <span className="flex items-center gap-2 px-2 text-xs text-muted"><span className="size-3.5 animate-spin rounded-full border-2 border-[#f0a63a] border-t-transparent" />{t.common.loading}</span>}
        </div>
      )}
      <textarea ref={area} value={text} onChange={(e) => setText(e.target.value)} rows={big ? 2 : 1} placeholder={placeholder ?? t.ai.placeholder} dir="auto"
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); send(); } }}
        className={`block w-full resize-none bg-transparent px-3 py-2 leading-relaxed outline-none placeholder:text-muted ${big ? 'text-[17px]' : 'text-[15px]'}`} />
      <div className="flex items-center justify-between gap-2 px-1">
        <Btn icon="clip" label={t.ai.attach} onClick={() => fileRef.current?.click()} />
        <input ref={fileRef} type="file" accept="application/pdf,image/*" multiple className="hidden"
          onChange={async (e) => {
            const fs = Array.from(e.target.files ?? []);
            e.target.value = '';
            if (!fs.length) return;
            setLoading(true);
            try {
              const add = await Promise.all(fs.map(fileToAi));
              setFiles((cur) => [...cur, ...add]);
            } finally {
              setLoading(false);
            }
          }} />
        <Btn type="submit" primary icon="send" label={t.ai.send} busy={busy} disabled={loading || (!text.trim() && !files.length)} className="size-11 rounded-full rtl:[&_svg]:-scale-x-100" />
      </div>
    </form>
  );
}
