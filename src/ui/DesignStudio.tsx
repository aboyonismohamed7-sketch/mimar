import { useRef } from 'react';
import { ask } from '../ai/run';
import type { Dict } from '../i18n';
import { STYLE_IDS, STYLES } from '../model/styles';
import type { Project, StyleId } from '../model/types';
import { setState, updateProject, useApp } from '../store';
import House3D from '../three/House3D';
import { fileToAi } from './Assistant';
import { Btn, Icon } from './kit';

export default function DesignStudio({ p, t }: { p: Project; t: Dict }) {
  const sel = useApp((s) => s.selectedRoomId);
  const fileRef = useRef<HTMLInputElement>(null);
  const room = p.rooms.find((r) => r.id === sel);
  const current: StyleId = room?.style ?? p.style;

  const apply = (style: StyleId) =>
    updateProject((pp) => (room ? { ...pp, rooms: pp.rooms.map((r) => (r.id === room.id ? { ...r, style } : r)) } : { ...pp, style, rooms: pp.rooms.map((r) => ({ ...r, style })) }));

  return (
    <div className="flex h-full flex-col overflow-y-auto lg:flex-row lg:overflow-hidden" data-lenis-prevent>
      <House3D p={p} opts={{ roof: false, labels: false, furniture: true, site: false, time: 'day' }} className="h-[42vh] min-h-[260px] flex-none lg:h-full lg:min-w-0 lg:flex-1" />
      <div className="px-4 pt-4 pb-10 lg:w-[440px] lg:flex-none lg:overflow-y-auto lg:border-s lg:border-white/5">
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          <Chip on={!room} onClick={() => setState({ selectedRoomId: null })}>{t.design.whole}</Chip>
          {p.rooms.map((r) => <Chip key={r.id} on={r.id === sel} onClick={() => setState({ selectedRoomId: r.id })}>{r.name}</Chip>)}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {STYLE_IDS.map((id) => {
            const st = STYLES[id];
            const on = id === current;
            return (
              <button key={id} type="button" aria-pressed={on} onClick={() => apply(id)}
                className={`overflow-hidden rounded-2xl text-start transition-all active:scale-[.98] ${on ? 'ring-2 ring-[#f0a63a]' : 'ring-1 ring-white/10'}`}>
                <div className="relative h-20" style={{ background: st.wall }}>
                  <div className="absolute inset-x-0 bottom-0 h-7" style={{ background: st.floor }} />
                  <div className="absolute bottom-4 start-3 h-6 w-14 rounded-md" style={{ background: st.fabric }} />
                  <div className="absolute bottom-7 end-4 h-10 w-3 rounded-sm" style={{ background: st.accent }} />
                  <div className="absolute end-10 top-3 size-6 rounded-full" style={{ background: st.wood, opacity: 0.85 }} />
                </div>
                <div className="flex items-center justify-between gap-2 bg-[#121722] px-3 py-2.5">
                  <span className="font-semibold">{t.styles[id]}</span>
                  {on && <span className="text-[#f0a63a]"><Icon name="check" size={16} /></span>}
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-3"><Btn icon="layers" onClick={() => updateProject((pp) => ({ ...pp, style: current, rooms: pp.rooms.map((r) => ({ ...r, style: current })) }))}>{t.design.applyAll}</Btn></div>

        <div className="relative mt-5 overflow-hidden rounded-3xl border border-[#f0a63a]/30 bg-gradient-to-br from-[#2a1d0a] to-[#121722] p-4">
          <div className="flex items-center gap-3">
            <div className="flex size-12 flex-none items-center justify-center rounded-2xl bg-[#f0a63a]/20 text-[#ffcf7a]"><Icon name="camera" size={24} /></div>
            <div>
              <div className="font-bold">{t.design.fromPhoto}</div>
              <div className="text-sm text-soft">{t.design.photoHint}</div>
            </div>
          </div>
          <Btn primary icon="sparkle" className="mt-3 w-full" onClick={() => fileRef.current?.click()}>{t.design.fromPhoto}</Btn>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              const ai = await fileToAi(f);
              ask(`${t.design.fromPhoto}${room ? ` — ${room.name} (${room.w}×${room.d} m, id ${room.id})` : ''}`, [ai]);
            }} />
        </div>
      </div>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`min-h-10 flex-none whitespace-nowrap rounded-full px-4 text-sm font-semibold ${on ? 'bg-white text-[#0b0f16]' : 'border border-white/10 bg-white/[0.04] text-soft'}`}>{children}</button>
  );
}
