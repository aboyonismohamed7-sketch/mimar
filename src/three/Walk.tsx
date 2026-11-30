import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Project, Room } from '../model/types';
import { collide, colliders, roomAt, type Layout } from './layout';

/** Shared between the on-screen controls (DOM) and the camera rig (inside the canvas). */
export type WalkInput = { mx: number; mz: number; look: { dx: number; dy: number }; keys: Set<string> };
export const newWalkInput = (): WalkInput => ({ mx: 0, mz: 0, look: { dx: 0, dy: 0 }, keys: new Set() });

const EYE = 1.6;
const SPEED = 2.2;

function windowPoint(l: Layout): { x: number; z: number; yaw: number } | null {
  const wins = l.holes.filter((h) => h.o.kind === 'window' && h.wall.external).sort((a, b) => b.b - b.a - (a.b - a.a));
  const h = wins[0];
  if (!h) return null;
  const mid = (h.a + h.b) / 2;
  // Inside is the side with a room; stand 1.1 m in, facing out.
  if (h.along === 'h') {
    const inside = h.plus ? 1 : -1;
    return { x: mid, z: h.fixed + inside * 1.1, yaw: inside > 0 ? 0 : Math.PI };
  }
  const inside = h.plus ? 1 : -1;
  return { x: h.fixed + inside * 1.1, z: mid, yaw: inside > 0 ? Math.PI / 2 : -Math.PI / 2 };
}

function startPoint(l: Layout, windowView?: boolean): { x: number; z: number; yaw: number } {
  if (windowView) {
    const w = windowPoint(l);
    if (w) return w;
  }
  // Start in the largest living room, near one end, looking along its longest side.
  const rooms = l.rooms;
  const living = rooms.filter((x) => x.type === 'living').sort((a, b) => b.w * b.d - a.w * a.d)[0];
  const e = l.entrance;
  const r: Room | undefined = living || (e && rooms.find((x) => x.id === e.o.roomId)) || rooms.find((x) => x.type === 'bedroom') || rooms[0];
  if (!r) return { x: 0, z: 0, yaw: 0 };
  // Stand at the back of the room looking across it (toward the north wall: yaw 0 looks toward −z).
  return { x: r.x + r.w / 2, z: r.y + r.d - 1.4, yaw: 0 };
}

export function WalkRig({ p, l, input, floor, onRoom, windowView }: { p: Project; l: Layout; input: WalkInput; floor: number; onRoom?: (r: Room | null) => void; windowView?: boolean }) {
  const { camera } = useThree();
  const boxes = useMemo(() => colliders(l), [l]);
  const st = useRef<{ x: number; z: number; yaw: number; pitch: number; room: string | null } | null>(null);
  if (!st.current) {
    const s = startPoint(l, windowView);
    st.current = { ...s, pitch: -0.05, room: null };
  }

  useEffect(() => {
    const cam = camera as import('three').PerspectiveCamera;
    const prev = cam.fov;
    cam.fov = 70;
    cam.updateProjectionMatrix();
    return () => {
      cam.fov = prev;
      cam.updateProjectionMatrix();
    };
  }, [camera]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => input.keys.add(e.key.toLowerCase());
    const up = (e: KeyboardEvent) => input.keys.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      input.keys.clear();
    };
  }, [input]);

  useFrame((_, dt) => {
    const s = st.current!;
    const k = input.keys;
    s.yaw -= input.look.dx * 0.005;
    s.pitch = Math.max(-1.1, Math.min(1.1, s.pitch - input.look.dy * 0.004));
    input.look.dx = 0;
    input.look.dy = 0;
    if (k.has('arrowleft') || k.has('q')) s.yaw += dt * 1.8;
    if (k.has('arrowright') || k.has('e')) s.yaw -= dt * 1.8;
    let fwd = -input.mz;
    let side = input.mx;
    if (k.has('w') || k.has('arrowup')) fwd = 1;
    if (k.has('s') || k.has('arrowdown')) fwd = -1;
    if (k.has('a')) side = -1;
    if (k.has('d')) side = 1;
    const step = Math.min(dt, 0.05) * SPEED;
    const sin = Math.sin(s.yaw);
    const cos = Math.cos(s.yaw);
    const dx = (-sin * fwd + cos * side) * step;
    const dz = (-cos * fwd - sin * side) * step;
    if (dx || dz) {
      const n = collide(boxes, s.x, s.z, dx, dz);
      s.x = n.x;
      s.z = n.z;
    }
    camera.position.set(s.x, floor * p.floorHeight + EYE, s.z);
    camera.rotation.set(s.pitch, s.yaw, 0, 'YXZ');
    const r = roomAt(l.rooms, s.x, s.z);
    if ((r?.id ?? null) !== s.room) {
      s.room = r?.id ?? null;
      onRoom?.(r);
    }
  });
  return null;
}

/** On-screen joystick (move) + drag anywhere else to look around. */
export function WalkPad({ input, children }: { input: WalkInput; children?: React.ReactNode }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pad = useRef<HTMLDivElement>(null);
  const active = useRef<number | null>(null);
  const last = useRef(new Map<number, { x: number; y: number }>());
  const R = 46;
  const move = (e: React.PointerEvent) => {
    const r = pad.current!.getBoundingClientRect();
    let x = e.clientX - (r.left + r.width / 2);
    let y = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(x, y);
    if (d > R) {
      x = (x / d) * R;
      y = (y / d) * R;
    }
    setKnob({ x, y });
    input.mx = x / R;
    input.mz = y / R;
  };
  const end = () => {
    active.current = null;
    setKnob({ x: 0, y: 0 });
    input.mx = 0;
    input.mz = 0;
  };
  return (
    <div
      className="absolute inset-0 touch-none"
      onPointerDown={(e) => {
        try {
          (e.target as Element).setPointerCapture?.(e.pointerId);
        } catch {
          /* ignore */
        }
        last.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }}
      onPointerMove={(e) => {
        const prev = last.current.get(e.pointerId);
        if (!prev || active.current === e.pointerId) return;
        input.look.dx += e.clientX - prev.x;
        input.look.dy += e.clientY - prev.y;
        last.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }}
      onPointerUp={(e) => last.current.delete(e.pointerId)}
      onPointerCancel={(e) => last.current.delete(e.pointerId)}
    >
      {children}
      <div
        ref={pad}
        dir="ltr"
        className="absolute bottom-[118px] left-5 flex size-[132px] items-center justify-center rounded-full border border-white/25 bg-black/25 backdrop-blur-sm"
        onPointerDown={(e) => {
          e.stopPropagation();
          active.current = e.pointerId;
          try {
            (e.target as Element).setPointerCapture?.(e.pointerId);
          } catch {
            /* ignore */
          }
          move(e);
        }}
        onPointerMove={(e) => {
          e.stopPropagation();
          if (active.current === e.pointerId) move(e);
        }}
        onPointerUp={end}
        onPointerCancel={end}
        aria-label="joystick"
        role="slider"
        aria-valuenow={0}
      >
        <div className="size-14 rounded-full bg-white/85 shadow-lg" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
    </div>
  );
}
