import { useMemo, useRef, useState } from 'react';
import type { Dict } from '../i18n';
import { bounds, deriveWalls, floorOf, floorRooms, openingPosition, overlaps, snap } from '../model/geometry';
import { ROOM_TINT } from '../model/styles';
import { type Opening, type Project, type Room, type RoomType, type Side, uid } from '../model/types';
import { setState, toast, updateProject, useApp, type Underlay } from '../store';
import { loadPlanFile } from '../pdf';
import { Btn, Field, Icon, NumberInput, Sheet } from './kit';

type Drag = { id: string; mode: 'move' | 'resize'; sx: number; sy: number; orig: Room } | { mode: 'pan'; sx: number; sy: number; vb: VB } | { mode: 'underlay'; sx: number; sy: number; orig: Underlay };
type VB = { x: number; y: number; w: number; h: number };

const ROOM_TYPES: RoomType[] = ['living', 'bedroom', 'kitchen', 'bath', 'corridor', 'balcony', 'office', 'storage', 'other'];

/** Snap a value to the nearest edge of another room (within 0.2 m), else to the 5 cm grid. */
function magnet(v: number, edges: number[]) {
  let best = snap(v);
  let d = 0.2;
  for (const e of edges)
    if (Math.abs(e - v) < d) {
      d = Math.abs(e - v);
      best = e;
    }
  return Math.round(best * 1000) / 1000;
}

export default function PlanEditor({ p, t, onAiRead }: { p: Project; t: Dict; onAiRead: () => void }) {
  const sel = useApp((s) => s.selectedRoomId);
  const underlay = useApp((s) => s.underlays[p.id]);
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [busy, setBusy] = useState(false);
  const [showUnderlay, setShowUnderlay] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const F = Math.max(1, p.floors);
  const planFloor = useApp((s) => s.planFloor);
  const floor = Math.min(planFloor, F - 1);
  const rooms = useMemo(() => p.rooms.filter((r) => floorOf(r) === floor), [p.rooms, floor]);
  const below = useMemo(() => (floor > 0 ? floorRooms(p, floor - 1) : []), [p, floor]);
  const fOpenings = useMemo(() => { const ids = new Set(rooms.map((r) => r.id)); return p.openings.filter((o) => ids.has(o.roomId)); }, [rooms, p.openings]);
  const typical = floor > 0 && rooms.length === 0;
  const walls = useMemo(() => deriveWalls(rooms), [rooms]);
  const bad = useMemo(() => new Set(overlaps(rooms).flat()), [rooms]);
  const fit = (): VB => {
    const b = bounds(rooms);
    let { minX, minY, maxX, maxY } = b;
    if (underlay) {
      minX = Math.min(minX, underlay.x);
      minY = Math.min(minY, underlay.y);
      maxX = Math.max(maxX, underlay.x + underlay.widthM);
      maxY = Math.max(maxY, underlay.y + underlay.widthM / underlay.aspect);
    }
    const pad = 1.5;
    return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
  };
  const [vb, setVb] = useState<VB>(fit);

  const toPlan = (e: React.PointerEvent) => {
    const m = svg.current!.getScreenCTM()!.inverse();
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return { x: pt.x, y: pt.y };
  };

  const edgesX = (id: string) => [...rooms, ...below].filter((r) => r.id !== id).flatMap((r) => [r.x, r.x + r.w]);
  const edgesY = (id: string) => [...rooms, ...below].filter((r) => r.id !== id).flatMap((r) => [r.y, r.y + r.d]);

  const onDown = (e: React.PointerEvent, room?: Room, mode: 'move' | 'resize' = 'move') => {
    e.stopPropagation();
    try {
      (e.target as Element).setPointerCapture?.(e.pointerId);
    } catch {
      /* synthetic events have no pointer to capture */
    }
    const { x, y } = toPlan(e);
    if (room) {
      setState({ selectedRoomId: room.id });
      setDrag({ id: room.id, mode, sx: x, sy: y, orig: room });
    } else if (showUnderlay && underlay) setDrag({ mode: 'underlay', sx: x, sy: y, orig: underlay });
    else {
      setState({ selectedRoomId: null });
      setDrag({ mode: 'pan', sx: e.clientX, sy: e.clientY, vb });
    }
  };

  const onMove = (e: React.PointerEvent) => {
    if (!drag) return;
    if (drag.mode === 'pan') {
      const r = svg.current!.getBoundingClientRect();
      const k = drag.vb.w / r.width;
      setVb({ ...drag.vb, x: drag.vb.x - (e.clientX - drag.sx) * k, y: drag.vb.y - (e.clientY - drag.sy) * k });
      return;
    }
    const { x, y } = toPlan(e);
    if (drag.mode === 'underlay') {
      setState((s) => ({ underlays: { ...s.underlays, [p.id]: { ...drag.orig, x: drag.orig.x + x - drag.sx, y: drag.orig.y + y - drag.sy } } }));
      return;
    }
    const o = drag.orig;
    updateProject((pp) => ({
      ...pp,
      rooms: pp.rooms.map((r) => {
        if (r.id !== drag.id) return r;
        if (drag.mode === 'move') {
          let nx = o.x + x - drag.sx;
          let ny = o.y + y - drag.sy;
          const ex = edgesX(r.id);
          const ey = edgesY(r.id);
          const sx1 = magnet(nx, ex);
          const sx2 = magnet(nx + o.w, ex) - o.w;
          nx = Math.abs(sx1 - nx) <= Math.abs(sx2 - nx) ? sx1 : sx2;
          const sy1 = magnet(ny, ey);
          const sy2 = magnet(ny + o.d, ey) - o.d;
          ny = Math.abs(sy1 - ny) <= Math.abs(sy2 - ny) ? sy1 : sy2;
          return { ...r, x: Math.round(nx * 1000) / 1000, y: Math.round(ny * 1000) / 1000 };
        }
        const w = Math.max(0.6, magnet(o.x + o.w + x - drag.sx, edgesX(r.id)) - o.x);
        const d = Math.max(0.6, magnet(o.y + o.d + y - drag.sy, edgesY(r.id)) - o.y);
        return { ...r, w: Math.round(w * 1000) / 1000, d: Math.round(d * 1000) / 1000 };
      }),
    }));
  };

  const zoom = (k: number) => setVb((v) => ({ x: v.x + (v.w * (1 - k)) / 2, y: v.y + (v.h * (1 - k)) / 2, w: v.w * k, h: v.h * k }));

  const addRoom = () => {
    const ref = rooms.length ? rooms : below;
    const b = bounds(ref);
    const r: Room = { id: uid(), name: t.roomTypes.bedroom, type: 'bedroom', x: rooms.length ? snap(b.maxX) : ref.length ? snap(b.minX) : 0, y: ref.length ? snap(b.minY) : 0, w: 4, d: 3.5, style: p.style, floor };
    updateProject((pp) => ({ ...pp, rooms: [...pp.rooms, r] }));
    setState({ selectedRoomId: r.id });
    setTimeout(() => setVb(fit()), 0);
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const plan = await loadPlanFile(f);
      const b = bounds(rooms);
      const widthM = rooms.length ? Math.max(8, b.w) : 12;
      setState((s) => ({
        underlays: { ...s.underlays, [p.id]: { src: plan.src, aspect: plan.aspect, widthM, x: rooms.length ? b.minX : 0, y: rooms.length ? b.minY : 0, opacity: 0.55 } },
        planFiles: { ...s.planFiles, [p.id]: plan.ai },
      }));
      setShowUnderlay(true);
      setTimeout(() => setVb(fit()), 0);
    } catch (err) {
      toast(String(err));
    } finally {
      setBusy(false);
    }
  };

  const selRoom = rooms.find((r) => r.id === sel);
  const fs = Math.max(0.22, Math.min(0.4, vb.w / 40));

  return (
    <div className="flex h-full flex-col lg:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-white/5 bg-white/[0.02] px-3 py-2" data-lenis-prevent role="tablist" aria-label={t.plan.floors}>
        {Array.from({ length: F }, (_, f) => (
          <button key={f} type="button" role="tab" aria-selected={f === floor} onClick={() => setState({ planFloor: f, selectedRoomId: null })}
            className={`min-h-10 flex-none whitespace-nowrap rounded-xl px-3.5 text-sm font-semibold ${f === floor ? 'bg-white text-[#0b0f16]' : 'text-muted hover:bg-white/5 hover:text-text'}`}>
            {t.d3.floorN[f] ?? `${f}`}
          </button>
        ))}
        <button type="button" onClick={() => { updateProject((pp) => ({ ...pp, floors: Math.min(8, pp.floors + 1) })); setState({ planFloor: F, selectedRoomId: null }); }}
          className="flex min-h-10 flex-none items-center gap-1 whitespace-nowrap rounded-xl border border-dashed border-white/20 px-3 text-sm font-semibold text-soft hover:bg-white/5">
          <Icon name="plus" size={16} /> {t.plan.addFloor}
        </button>
        {F > 1 && floor === F - 1 && (
          <button type="button" aria-label={t.plan.removeFloor} onClick={() => { updateProject((pp) => ({ ...pp, floors: pp.floors - 1, rooms: pp.rooms.filter((r) => floorOf(r) !== floor), openings: pp.openings.filter((o) => { const r = pp.rooms.find((x) => x.id === o.roomId); return !r || floorOf(r) !== floor; }) })); setState({ planFloor: floor - 1, selectedRoomId: null }); }}
            className="flex min-h-10 flex-none items-center gap-1 whitespace-nowrap rounded-xl px-3 text-sm text-muted hover:text-[#ff8a8a]">
            <Icon name="trash" size={16} /> {t.plan.removeFloor}
          </button>
        )}
      </div>
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto border-b border-white/5 px-3 py-2.5" data-lenis-prevent>
        <Btn onClick={addRoom} primary icon="plus">{t.plan.addRoom}</Btn>
        <Btn onClick={() => fileRef.current?.click()} icon="upload" busy={busy}>{t.plan.upload}</Btn>
        <input ref={fileRef} type="file" accept="application/pdf,image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        <Btn onClick={onAiRead} icon="sparkle">{t.plan.aiRead}</Btn>
        {underlay && <Btn onClick={() => setShowUnderlay((v) => !v)} icon="layers" active={showUnderlay}>{t.plan.underlay}</Btn>}
        <span className="mx-1 h-6 w-px flex-none bg-white/10" />
        <Btn onClick={() => zoom(0.8)} icon="zoomIn" label="+" />
        <Btn onClick={() => zoom(1.25)} icon="zoomOut" label="−" />
        <Btn onClick={() => setVb(fit())} icon="fit" label="fit" />
      </div>

      {showUnderlay && underlay && (
        <div className="flex flex-wrap items-end gap-3 border-b border-white/5 bg-white/[0.02] px-3 py-2.5 text-sm">
          <Field label={t.plan.underlayWidth}>
            <NumberInput value={underlay.widthM} step={0.1} onChange={(v) => setState((s) => ({ underlays: { ...s.underlays, [p.id]: { ...underlay, widthM: Math.max(1, v) } } }))} />
          </Field>
          <Field label={t.plan.opacity}>
            <input type="range" min={0.1} max={1} step={0.05} value={underlay.opacity} className="h-11 w-32 accent-[#f0a63a]"
              onChange={(e) => setState((s) => ({ underlays: { ...s.underlays, [p.id]: { ...underlay, opacity: +e.target.value } } }))} />
          </Field>
          <Btn onClick={() => { setState((s) => { const u = { ...s.underlays }; delete u[p.id]; return { underlays: u }; }); setShowUnderlay(false); }} icon="trash">{t.plan.remove}</Btn>
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        <svg
          ref={svg}
          viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
          className="absolute inset-0 h-full w-full touch-none select-none"
          onPointerDown={(e) => onDown(e)}
          onPointerMove={onMove}
          onPointerUp={() => setDrag(null)}
          onPointerCancel={() => setDrag(null)}
          onWheel={(e) => zoom(e.deltaY > 0 ? 1.1 : 0.9)}
          style={{ direction: 'ltr' }}
          role="application"
          aria-label={t.tabs.plan}
        >
          <defs>
            <pattern id="grid" width="1" height="1" patternUnits="userSpaceOnUse">
              <path d="M1 0H0V1" fill="none" stroke="rgba(255,255,255,.06)" strokeWidth="0.02" />
            </pattern>
          </defs>
          <rect x={vb.x - 50} y={vb.y - 50} width={vb.w + 100} height={vb.h + 100} fill="url(#grid)" />
          {underlay && (
            <image href={underlay.src} x={underlay.x} y={underlay.y} width={underlay.widthM} height={underlay.widthM / underlay.aspect} opacity={underlay.opacity} preserveAspectRatio="none"
              style={{ filter: 'invert(1) hue-rotate(180deg)' }} />
          )}
          {below.map((r) => (
            <rect key={`b${r.id}`} x={r.x} y={r.y} width={r.w} height={r.d} fill="none" stroke="rgba(255,255,255,.22)" strokeWidth={0.04} strokeDasharray="0.15 0.12" pointerEvents="none" />
          ))}
          {rooms.map((r) => (
            <g key={r.id} onPointerDown={(e) => onDown(e, r)} style={{ cursor: 'move' }}>
              <rect x={r.x} y={r.y} width={r.w} height={r.d} fill={ROOM_TINT[r.type]} fillOpacity={r.id === sel ? 0.32 : 0.16}
                stroke={bad.has(r.id) ? '#ff6b6b' : r.id === sel ? '#3fe0b0' : 'transparent'} strokeWidth={0.06} strokeDasharray={bad.has(r.id) ? '0.2 0.12' : undefined} />
              <text x={r.x + r.w / 2} y={r.y + r.d / 2 - fs * 0.3} fontSize={fs} textAnchor="middle" fill="#e8ecf2" fontWeight={600} style={{ direction: 'rtl', unicodeBidi: 'plaintext' } as React.CSSProperties}>{r.name}</text>
              <text x={r.x + r.w / 2} y={r.y + r.d / 2 + fs * 0.9} fontSize={fs * 0.8} textAnchor="middle" fill="#9aa4b2">{`${r.w.toFixed(2)} × ${r.d.toFixed(2)} · ${(r.w * r.d).toFixed(1)} m²`}</text>
            </g>
          ))}
          {walls.map((w, i) => (
            <line key={i} x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} stroke={w.external ? '#e8ecf2' : '#aab4c3'} strokeWidth={w.external ? 0.25 : 0.12} strokeLinecap="square" pointerEvents="none" />
          ))}
          {fOpenings.map((o) => <OpeningMark key={o.id} o={o} rooms={rooms} />)}
          {selRoom && (
            <g>
              <rect x={selRoom.x + selRoom.w - 0.3} y={selRoom.y + selRoom.d - 0.3} width={0.6} height={0.6} rx={0.12} fill="#3fe0b0" stroke="#04130e" strokeWidth={0.04}
                style={{ cursor: 'nwse-resize' }} onPointerDown={(e) => onDown(e, selRoom, 'resize')} />
              <DimLine x1={selRoom.x} y1={selRoom.y - 0.7} x2={selRoom.x + selRoom.w} y2={selRoom.y - 0.7} label={`${selRoom.w.toFixed(2)} m`} fs={fs} />
              <DimLine x1={selRoom.x - 0.7} y1={selRoom.y} x2={selRoom.x - 0.7} y2={selRoom.y + selRoom.d} label={`${selRoom.d.toFixed(2)} m`} fs={fs} vertical />
            </g>
          )}
        </svg>
        {typical && (
          <div className="absolute inset-x-3 top-3 flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-[#121722]/95 p-3 text-sm backdrop-blur">
            <span className="flex-1">{t.plan.typical}</span>
            <Btn primary icon="copy" onClick={() => copyFloor(p, floor - 1, floor)}>{t.plan.copyBelow}</Btn>
          </div>
        )}
        {!rooms.length && !below.length && !underlay && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-8 text-center text-muted">{t.plan.empty}</div>
        )}
        {bad.size > 0 && <div className="absolute inset-x-3 top-3 rounded-xl border border-[#ff6b6b]/40 bg-[#ff6b6b]/10 px-3 py-2 text-sm">{t.plan.overlap}</div>}
        {!selRoom && rooms.length > 0 && <div className="pointer-events-none absolute inset-x-3 bottom-3 text-center text-xs text-muted">{t.plan.hint}</div>}
      </div>

      </div>
      {selRoom && <RoomPanel room={selRoom} p={p} t={t} />}
    </div>
  );
}

/** Copies the rooms (and their doors/windows) of one floor onto another, so it can be edited on its own. */
export function copyFloor(p: Project, from: number, to: number) {
  const src = floorRooms(p, from);
  const ids = new Map(src.map((r) => [r.id, uid()]));
  const rooms = src.map((r) => ({ ...r, id: ids.get(r.id)!, floor: to }));
  const openings = p.openings.filter((o) => ids.has(o.roomId)).map((o) => ({ ...o, id: uid(), roomId: ids.get(o.roomId)! }));
  updateProject((pp) => ({ ...pp, rooms: [...pp.rooms.filter((r) => floorOf(r) !== to), ...rooms], openings: [...pp.openings, ...openings] }));
}

function DimLine({ x1, y1, x2, y2, label, fs, vertical }: { x1: number; y1: number; x2: number; y2: number; label: string; fs: number; vertical?: boolean }) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  return (
    <g pointerEvents="none">
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#3fe0b0" strokeWidth={0.03} />
      <line x1={x1} y1={y1 - (vertical ? 0 : 0.15)} x2={x1 - (vertical ? 0.15 : 0)} y2={y1 + (vertical ? 0 : 0.15)} stroke="#3fe0b0" strokeWidth={0.03} />
      <text x={mx} y={my - (vertical ? 0 : 0.12)} fontSize={fs * 0.85} fill="#3fe0b0" textAnchor="middle" fontWeight={600}
        transform={vertical ? `rotate(-90 ${mx - 0.12} ${my})` : undefined}>{label}</text>
    </g>
  );
}

function OpeningMark({ o, rooms }: { o: Opening; rooms: Room[] }) {
  const pos = openingPosition(o, rooms);
  if (!pos) return null;
  const h = pos.dir === 'h';
  const a = { x: h ? pos.x - o.width / 2 : pos.x, y: h ? pos.y : pos.y - o.width / 2 };
  const b = { x: h ? pos.x + o.width / 2 : pos.x, y: h ? pos.y : pos.y + o.width / 2 };
  if (o.kind === 'window')
    return (
      <g pointerEvents="none">
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#0b0f16" strokeWidth={0.27} />
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#6aa8ff" strokeWidth={0.08} />
      </g>
    );
  const r = o.width;
  const sweep = h ? `M${a.x},${a.y} L${a.x},${a.y + r} A${r},${r} 0 0 0 ${b.x},${b.y}` : `M${a.x},${a.y} L${a.x + r},${a.y} A${r},${r} 0 0 1 ${b.x},${b.y}`;
  return (
    <g pointerEvents="none">
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#0b0f16" strokeWidth={0.28} />
      <path d={sweep} fill="none" stroke="#f5a524" strokeWidth={0.03} />
    </g>
  );
}

function RoomPanel({ room, p, t }: { room: Room; p: Project; t: Dict }) {
  const set = (patch: Partial<Room>) => updateProject((pp) => ({ ...pp, rooms: pp.rooms.map((r) => (r.id === room.id ? { ...r, ...patch } : r)) }));
  const ops = p.openings.filter((o) => o.roomId === room.id);
  const addOpening = (kind: 'door' | 'window') => {
    const side: Side = 'n';
    const o: Opening = { id: uid(), roomId: room.id, side, offset: room.w / 2, width: kind === 'door' ? 0.9 : 1.4, height: kind === 'door' ? 2.1 : 1.3, sill: kind === 'door' ? 0 : 1, kind };
    updateProject((pp) => ({ ...pp, openings: [...pp.openings, o] }));
  };
  const setOp = (id: string, patch: Partial<Opening>) => updateProject((pp) => ({ ...pp, openings: pp.openings.map((o) => (o.id === id ? { ...o, ...patch } : o)) }));
  return (
    <Sheet onClose={() => setState({ selectedRoomId: null })} title={room.name}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label={t.plan.name}><input className="input" value={room.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label={t.plan.type}>
          <select className="input" value={room.type} onChange={(e) => set({ type: e.target.value as RoomType })}>
            {ROOM_TYPES.map((x) => <option key={x} value={x}>{t.roomTypes[x]}</option>)}
          </select>
        </Field>
        <Field label={t.plan.area}><div className="input num flex items-center text-soft">{(room.w * room.d).toFixed(2)} m²</div></Field>
        <Field label={t.plan.width}><NumberInput value={room.w} step={0.05} onChange={(v) => set({ w: Math.max(0.5, v) })} /></Field>
        <Field label={t.plan.depth}><NumberInput value={room.d} step={0.05} onChange={(v) => set({ d: Math.max(0.5, v) })} /></Field>
        <div className="flex items-end gap-2">
          <Btn icon="copy" onClick={() => { const r = { ...room, id: uid(), x: room.x + room.w }; updateProject((pp) => ({ ...pp, rooms: [...pp.rooms, r] })); setState({ selectedRoomId: r.id }); }}>{t.plan.duplicate}</Btn>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-muted">{t.plan.openings}</h3>
        <div className="flex gap-2">
          <Btn icon="door" onClick={() => addOpening('door')}>{t.plan.addDoor}</Btn>
          <Btn icon="window" onClick={() => addOpening('window')}>{t.plan.addWindow}</Btn>
        </div>
      </div>
      <ul className="mt-2 grid gap-2">
        {ops.map((o) => (
          <li key={o.id} className="flex flex-wrap items-end gap-2 rounded-xl bg-white/[0.04] p-2.5">
            <span className="flex h-11 items-center gap-1.5 text-sm font-semibold"><Icon name={o.kind === 'door' ? 'door' : 'window'} />{o.kind === 'door' ? t.plan.addDoor : t.plan.addWindow}</span>
            <Field label="">
              <select className="input" value={o.side} onChange={(e) => setOp(o.id, { side: e.target.value as Side })}>
                {(['n', 's', 'e', 'w'] as Side[]).map((x) => <option key={x} value={x}>{t.plan.side[x]}</option>)}
              </select>
            </Field>
            <Field label="↔"><NumberInput value={o.offset} step={0.1} onChange={(v) => setOp(o.id, { offset: v })} small /></Field>
            <Field label="W"><NumberInput value={o.width} step={0.1} onChange={(v) => setOp(o.id, { width: Math.max(0.4, v) })} small /></Field>
            <Field label="H"><NumberInput value={o.height} step={0.1} onChange={(v) => setOp(o.id, { height: Math.max(0.4, v) })} small /></Field>
            <button type="button" aria-label="delete" className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-white/5 hover:text-[#ff8a8a]"
              onClick={() => updateProject((pp) => ({ ...pp, openings: pp.openings.filter((x) => x.id !== o.id) }))}><Icon name="trash" /></button>
          </li>
        ))}
      </ul>
      <div className="mt-4">
        <Btn icon="trash" danger onClick={() => { updateProject((pp) => ({ ...pp, rooms: pp.rooms.filter((r) => r.id !== room.id), openings: pp.openings.filter((o) => o.roomId !== room.id) })); setState({ selectedRoomId: null }); }}>{t.plan.del}</Btn>
      </div>
    </Sheet>
  );
}
