import { useMemo, useState } from 'react';
import type { Dict, Lang } from '../i18n';
import { floorArea, floorRooms } from '../model/geometry';
import { takeoff } from '../model/quantities';
import type { Project, Room } from '../model/types';
import { setState, useApp, type State } from '../store';
import { FLOOR_TINT } from '../three/Building';
import House3D from '../three/House3D';
import { Icon } from './kit';
import { money } from './Quantities';

type D3 = State['d3'];

function Chip({ on, onClick, children, tint }: { on?: boolean; onClick: () => void; children: React.ReactNode; tint?: string }) {
  return (
    <button type="button" aria-pressed={!!on} onClick={onClick}
      className={`flex min-h-10 flex-none items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-[13px] font-semibold backdrop-blur-md transition-colors ${
        on ? 'bg-[#f0a63a] text-[#1b1206]' : 'bg-black/45 text-white ring-1 ring-white/15 hover:bg-black/60'}`}>
      {tint && <span className="size-2.5 rounded-full ring-1 ring-black/20" style={{ background: tint }} />}
      {children}
    </button>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-3 lg:flex-wrap lg:overflow-visible" data-lenis-prevent>{children}</div>;
}

const hh = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

/** Sun slider: drag from sunrise to night. */
function SunSlider({ hour, onChange, label }: { hour: number; onChange: (h: number) => void; label: string }) {
  return (
    <div className="mx-3 flex items-center gap-3 rounded-2xl bg-black/45 px-3 py-1.5 ring-1 ring-white/15 backdrop-blur-md" dir="ltr">
      <span className="text-lg text-[#ffcf7a]" aria-hidden="true">☀</span>
      <input type="range" min={5} max={21} step={0.25} value={hour} aria-label={label} onChange={(e) => onChange(+e.target.value)}
        className="h-10 flex-1 accent-[#f0a63a]" />
      <span className="text-lg text-[#9db4ff]" aria-hidden="true">☾</span>
      <span className="num w-12 text-end text-sm font-semibold text-white">{hh(hour)}</span>
    </div>
  );
}

export default function View3D({ p, t, lang }: { p: Project; t: Dict; lang: Lang }) {
  const d3 = useApp((s) => s.d3);
  const settings = useApp((s) => s.settings);
  const [room, setRoom] = useState<Room | null>(null);
  const [more, setMore] = useState(false);
  const set = (patch: Partial<D3>) => setState((s) => ({ d3: { ...s.d3, ...patch } }));
  const F = Math.max(1, p.floors);
  const tk = useMemo(() => takeoff(p, settings), [p, settings]);
  const focus = d3.focus !== null && d3.focus < F ? d3.focus : null;

  const walkFloor = (f: number, windowView = false) => set({ walk: true, floor: f, windowView, focus: null });

  return (
    <div className="relative h-full">
      <House3D key={d3.walk ? `walk${d3.windowView}` : 'orbit'} p={p} opts={{ ...d3, focus }} className="h-full" onRoom={setRoom} />

      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/55 to-transparent px-4 pt-3 pb-8">
        {d3.walk ? (
          <>
            <div className="text-xl font-extrabold text-white drop-shadow">{room?.name ?? t.d3.outside}</div>
            <div className="text-xs text-white/80">{t.d3.floorN[Math.min(d3.floor, F - 1)] ?? ''} · {t.d3.walkHint}</div>
          </>
        ) : (
          <div className="text-xs text-white/80">{t.d3.hint}</div>
        )}
      </div>

      {/* Floor card (floors view) */}
      {!d3.walk && focus !== null && (
        <div className="absolute inset-x-3 top-11 rounded-3xl border border-white/10 bg-[#0e131c]/90 p-3.5 shadow-2xl backdrop-blur-xl lg:inset-x-auto lg:end-4 lg:top-4 lg:w-[340px] lg:p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-lg font-extrabold">
                <span className="size-3 rounded-full" style={{ background: FLOOR_TINT[focus % FLOOR_TINT.length] }} />
                {t.d3.floorN[focus] ?? focus}
              </div>
              <div className="num mt-0.5 text-sm text-soft"><bdi>{floorArea(p, focus).toFixed(1)} m²</bdi> · {floorRooms(p, focus).length} {t.rooms}</div>
            </div>
            <button type="button" aria-label={t.common.close} onClick={() => set({ focus: null })} className="flex size-10 items-center justify-center rounded-xl text-muted hover:bg-white/5"><Icon name="close" /></button>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2 rounded-2xl bg-white/[0.04] px-3 py-2 lg:mt-3 lg:block lg:p-3">
            <div className="text-xs text-muted">{t.qty.total}</div>
            <div className="num text-lg font-bold text-[#ffcf7a] lg:text-xl" dir="ltr">{money(tk.total * (tk.floors[focus]?.share ?? 0), settings.currency, lang)}</div>
          </div>
          <ul className="mt-3 hidden max-h-48 gap-1 overflow-y-auto text-sm lg:grid" data-lenis-prevent>
            {floorRooms(p, focus).map((r) => (
              <li key={r.id} className="flex justify-between gap-2"><span className="truncate">{r.name}</span><bdi className="num text-muted">{(r.w * r.d).toFixed(1)} m²</bdi></li>
            ))}
          </ul>
          <div className="mt-2 grid grid-cols-3 gap-1.5 lg:mt-3">
            <button type="button" onClick={() => setState({ tab: 'plan', planFloor: focus })} className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl lg:min-h-14 bg-white/[0.06] text-[11px] font-semibold hover:bg-white/10"><Icon name="plan" />{t.d3.showPlan}</button>
            <button type="button" onClick={() => walkFloor(focus)} className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl lg:min-h-14 bg-white/[0.06] text-[11px] font-semibold hover:bg-white/10"><Icon name="eye" />{t.d3.walkFloor}</button>
            <button type="button" onClick={() => walkFloor(focus, true)} className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl lg:min-h-14 bg-[#f0a63a] text-[11px] font-bold text-[#1b1206]"><Icon name="window" />{t.d3.windowView}</button>
          </div>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-3 flex flex-col gap-1.5 lg:inset-x-auto lg:start-4 lg:bottom-4 lg:max-w-[min(760px,calc(100%-2rem))] lg:rounded-3xl lg:bg-black/30 lg:py-3 lg:backdrop-blur-md">
        {!d3.walk && (
          <Row>
            <Chip onClick={() => walkFloor(0)}><Icon name="eye" size={15} /> {t.d3.walk}</Chip>
            <Chip on={focus === null && !d3.bands} onClick={() => set({ focus: null, bands: false })}>{t.d3.allFloors}</Chip>
            <Chip on={d3.bands && focus === null} onClick={() => set({ bands: !d3.bands, focus: null })}>{t.d3.colorFloors}</Chip>
            {Array.from({ length: F }, (_, f) => (
              <Chip key={f} on={focus === f} tint={FLOOR_TINT[f % FLOOR_TINT.length]} onClick={() => set({ focus: focus === f ? null : f, bands: false })}>{t.d3.floorN[f] ?? f}</Chip>
            ))}
          </Row>
        )}
        {!d3.walk && (
          <Row>
            {(['persp', 'front', 'side', 'back', 'top', 'street'] as const).map((v) => (
              <Chip key={v} on={d3.view === v} onClick={() => set({ view: v })}>{t.d3.views[v]}</Chip>
            ))}
          </Row>
        )}
        <Row>
          {d3.walk && <Chip on onClick={() => set({ walk: false, windowView: false })}><Icon name="close" size={14} /> {t.d3.exitWalk}</Chip>}
          <Chip on={more} onClick={() => setMore(!more)}><Icon name="gear" size={15} /> {t.d3.options}</Chip>
          {d3.walk && Array.from({ length: F }, (_, f) => (
            <Chip key={f} on={d3.floor === f} onClick={() => set({ floor: f })}>{t.d3.floorN[f] ?? `${f}`}</Chip>
          ))}
          {!d3.walk && more && (
            <>
              <Chip on={d3.roof} onClick={() => set({ roof: !d3.roof })}>{t.d3.roof}</Chip>
              <Chip on={d3.labels} onClick={() => set({ labels: !d3.labels })}>{t.d3.labels}</Chip>
              <Chip on={d3.site} onClick={() => set({ site: !d3.site })}>{t.d3.site}</Chip>
            </>
          )}
          {more && <Chip on={d3.furniture} onClick={() => set({ furniture: !d3.furniture })}>{t.d3.furniture}</Chip>}
          {more && (['stone', 'plaster'] as const).map((x) => (
            <Chip key={x} on={d3.finish === x} onClick={() => set({ finish: x })}>{t.d3.finishes[x]}</Chip>
          ))}
        </Row>
        <SunSlider hour={d3.hour} onChange={(h) => set({ hour: h })} label={t.d3.sun} />
      </div>
    </div>
  );
}
