import { ContactShadows, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import type { OrbitControls as OrbitImpl } from 'three-stdlib';
import { bounds, deriveWalls, openingPosition, wallForOpening } from '../model/geometry';
import { STYLES } from '../model/styles';
import type { Opening, Project, Room, Wall } from '../model/types';

type Opts = { roof: boolean; labels: boolean; furniture: boolean; autoRotate?: boolean; interactive?: boolean };

const EXT_T = 0.25;
const INT_T = 0.14;

type Piece = { cx: number; cz: number; cy: number; lx: number; lz: number; h: number; glass?: boolean };

/** Splits a wall into solid boxes around its doors and windows. */
function wallPieces(w: Wall, ops: { a: number; b: number; o: Opening }[], H: number): Piece[] {
  const t = w.external ? EXT_T : INT_T;
  const along = w.dir === 'h';
  const start = along ? w.x1 : w.y1;
  const end = along ? w.x2 : w.y2;
  const fixed = along ? w.y1 : w.x1;
  const mk = (a: number, b: number, y0: number, y1: number, glass = false): Piece => {
    const mid = (a + b) / 2;
    const len = b - a + (glass ? 0 : 0.001);
    return along
      ? { cx: mid, cz: fixed, cy: (y0 + y1) / 2, lx: len, lz: glass ? 0.04 : t, h: y1 - y0, glass }
      : { cx: fixed, cz: mid, cy: (y0 + y1) / 2, lx: glass ? 0.04 : t, lz: len, h: y1 - y0, glass };
  };
  const out: Piece[] = [];
  let cur = start;
  for (const { a, b, o } of ops.sort((p, q) => p.a - q.a)) {
    const aa = Math.max(start, a);
    const bb = Math.min(end, b);
    if (bb <= aa) continue;
    if (aa > cur) out.push(mk(cur, aa, 0, H));
    const top = Math.min(H, o.sill + o.height);
    if (o.sill > 0) out.push(mk(aa, bb, 0, o.sill));
    if (top < H) out.push(mk(aa, bb, top, H));
    if (o.kind === 'window') out.push(mk(aa, bb, o.sill, top, true));
    cur = Math.max(cur, bb);
  }
  if (cur < end) out.push(mk(cur, end, 0, H));
  return out;
}

function Furniture({ r, color }: { r: Room; color: ReturnType<typeof styleOf> }) {
  const cx = r.x + r.w / 2;
  const cz = r.y + r.d / 2;
  const box = (x: number, z: number, w: number, d: number, h: number, c: string, y = 0) => (
    <mesh position={[x, y + h / 2, z]} castShadow receiveShadow>
      <boxGeometry args={[w, h, d]} />
      <meshStandardMaterial color={c} roughness={0.8} />
    </mesh>
  );
  const long = r.w >= r.d;
  switch (r.type) {
    case 'bedroom': {
      const bw = Math.min(1.6, r.w - 0.8);
      const bz = r.y + 0.25 + 1;
      return (
        <group>
          {box(cx, bz, bw, 2, 0.45, color.fabric)}
          {box(cx, r.y + 0.2, bw + 0.1, 0.12, 1, color.wood)}
          {box(cx, bz - 0.6, bw - 0.1, 0.5, 0.12, '#f4f1ec', 0.45)}
          {box(cx - bw / 2 - 0.3, r.y + 0.4, 0.45, 0.4, 0.5, color.wood)}
          {box(cx + bw / 2 + 0.3, r.y + 0.4, 0.45, 0.4, 0.5, color.wood)}
          {r.d > 3.4 && box(cx, r.y + r.d - 0.35, Math.min(2.4, r.w - 0.6), 0.6, 2.1, color.wood)}
        </group>
      );
    }
    case 'living':
      if (r.d < 2.2 || r.w < 2.2)
        return <group>{box(cx, cz, Math.min(1.8, r.w - 0.6), Math.min(0.9, r.d - 0.4), 0.75, color.wood)}</group>;
      return (
        <group>
          {box(cx, cz, Math.min(2.4, r.w - 1.6), 1.6, 0.01, color.accent, 0.005)}
          {box(cx, r.y + r.d - 0.6, Math.min(2.6, r.w - 1), 0.9, 0.45, color.fabric)}
          {box(cx, r.y + r.d - 0.2, Math.min(2.6, r.w - 1), 0.25, 0.8, color.fabric)}
          {box(cx, cz, 1, 0.55, 0.38, color.wood)}
          {box(cx, r.y + 0.3, Math.min(2, r.w - 1.2), 0.4, 0.5, color.wood)}
          {box(cx, r.y + 0.16, 1.3, 0.05, 0.75, '#111318', 0.65)}
        </group>
      );
    case 'kitchen':
      return (
        <group>
          {long ? box(cx, r.y + 0.32, r.w - 0.3, 0.6, 0.9, '#e9e5de') : box(r.x + 0.32, cz, 0.6, r.d - 0.3, 0.9, '#e9e5de')}
          {long ? box(cx, r.y + 0.32, r.w - 0.3, 0.64, 0.04, color.accent, 0.9) : box(r.x + 0.32, cz, 0.64, r.d - 0.3, 0.04, color.accent, 0.9)}
          {box(r.x + r.w - 0.45, r.y + r.d - 0.45, 0.7, 0.7, 1.9, '#cfd3d8')}
          {r.w > 3 && r.d > 3 && box(cx, cz + 0.4, 1.6, 0.8, 0.9, color.wood)}
        </group>
      );
    case 'bath':
      return (
        <group>
          {box(r.x + 0.5, r.y + 0.5, 0.9, 0.9, 0.05, '#dfe7ea')}
          <mesh position={[r.x + 0.95, 1.0, r.y + 0.5]}>
            <boxGeometry args={[0.02, 2, 0.9]} />
            <meshStandardMaterial color="#bfe3ff" transparent opacity={0.3} />
          </mesh>
          {box(r.x + r.w - 0.3, r.y + r.d - 0.45, 0.4, 0.6, 0.42, '#f6f6f4')}
          {box(cx, r.y + r.d - 0.25, 0.8, 0.45, 0.85, color.wood)}
        </group>
      );
    case 'balcony':
      return (
        <group>
          {box(cx, cz, 0.6, 0.6, 0.7, color.wood)}
          {box(cx - 0.6, cz, 0.45, 0.45, 0.45, color.fabric)}
          {box(cx + 0.6, cz, 0.45, 0.45, 0.45, color.fabric)}
        </group>
      );
    case 'office':
      return (
        <group>
          {box(cx, r.y + 0.4, Math.min(1.6, r.w - 0.6), 0.7, 0.75, color.wood)}
          {box(cx, r.y + 1.1, 0.5, 0.5, 0.5, color.fabric)}
        </group>
      );
    default:
      return null;
  }
}

/** Room name drawn on a canvas sprite (works for Arabic/Hebrew and unmounts cleanly). */
function Label({ text, position }: { text: string; position: [number, number, number] }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d')!;
    const font = '600 44px Rubik, system-ui, sans-serif';
    ctx.font = font;
    const w = Math.ceil(ctx.measureText(text).width) + 48;
    c.width = w;
    c.height = 76;
    ctx.font = font;
    ctx.fillStyle = 'rgba(8,10,14,0.72)';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, 76, 22);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = /[\u0590-\u06FF]/.test(text) ? 'rtl' : 'ltr';
    ctx.fillText(text, w / 2, 40);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return { t, aspect: w / 76 };
  }, [text]);
  useEffect(() => () => tex.t.dispose(), [tex]);
  const h = 0.42;
  return (
    <sprite position={position} scale={[h * tex.aspect, h, 1]} renderOrder={10}>
      <spriteMaterial map={tex.t} depthTest={false} transparent />
    </sprite>
  );
}

const styleOf = (r: Room, p: Project) => STYLES[r.style ?? p.style];

function House({ p, o }: { p: Project; o: Opts }) {
  const walls = useMemo(() => deriveWalls(p.rooms), [p.rooms]);
  const b = bounds(p.rooms);
  const ox = -(b.minX + b.w / 2);
  const oz = -(b.minY + b.d / 2);
  const H = p.floorHeight;
  const wallH = H - 0.2;
  const F = Math.max(1, p.floors);

  const pieces = useMemo(() => {
    const byWall = new Map<Wall, { a: number; b: number; o: Opening }[]>();
    for (const op of p.openings) {
      const w = wallForOpening(op, p.rooms, walls);
      const pos = openingPosition(op, p.rooms);
      if (!w || !pos) continue;
      const c = w.dir === 'h' ? pos.x : pos.y;
      if (!byWall.has(w)) byWall.set(w, []);
      byWall.get(w)!.push({ a: c - op.width / 2, b: c + op.width / 2, o: op });
    }
    return walls.flatMap((w) => wallPieces(w, byWall.get(w) ?? [], wallH).map((pc) => ({ ...pc, ext: w.external })));
  }, [walls, p.openings, p.rooms, wallH]);

  const wallColor = STYLES[p.style].wall;

  return (
    <group position={[ox, 0, oz]}>
      {Array.from({ length: F }, (_, f) => {
        const y = f * H;
        const top = f === F - 1;
        return (
          <group key={f} position={[0, y, 0]}>
            {p.rooms.map((r) => (
              <mesh key={r.id} position={[r.x + r.w / 2, 0.005, r.y + r.d / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
                <planeGeometry args={[r.w, r.d]} />
                <meshStandardMaterial color={r.type === 'balcony' ? '#9a958c' : styleOf(r, p).floor} roughness={0.9} />
              </mesh>
            ))}
            {pieces.map((pc, i) => (
              <mesh key={i} position={[pc.cx, pc.cy, pc.cz]} castShadow={!pc.glass} receiveShadow>
                <boxGeometry args={[pc.lx, pc.h, pc.lz]} />
                {pc.glass ? (
                  <meshStandardMaterial color="#9ccfff" transparent opacity={0.28} roughness={0.05} metalness={0.2} />
                ) : (
                  <meshStandardMaterial color={pc.ext ? '#e9e4da' : wallColor} roughness={0.95} />
                )}
              </mesh>
            ))}
            {top && o.furniture && p.rooms.map((r) => <Furniture key={r.id} r={r} color={styleOf(r, p)} />)}
            {(!top || o.roof) && (
              <group position={[0, wallH, 0]}>
                {p.rooms.map((r) => (
                  <mesh key={r.id} position={[r.x + r.w / 2, 0.1, r.y + r.d / 2]} castShadow receiveShadow>
                    <boxGeometry args={[r.w + 0.25, 0.2, r.d + 0.25]} />
                    <meshStandardMaterial color="#d6d1c8" roughness={0.95} />
                  </mesh>
                ))}
              </group>
            )}
            {top && o.labels &&
              p.rooms.map((r) => (
                <Label key={r.id} text={`${r.name}  ${(r.w * r.d).toFixed(1)} m²`} position={[r.x + r.w / 2, o.roof ? wallH + 0.6 : 1.3, r.y + r.d / 2]} />
              ))}
          </group>
        );
      })}
    </group>
  );
}

export default function House3D({ p, opts, className = '' }: { p: Project; opts: Opts; className?: string }) {
  const b = bounds(p.rooms);
  const size = Math.max(b.w, b.d, 6);
  const ctl = useRef<OrbitImpl>(null);
  return (
    <div className={`relative ${className}`}>
      <Canvas shadows dpr={[1, 2]} camera={{ position: [size * 1.15, size * 1.35 + p.floors * 1.5, size * 1.45], fov: 40 }} gl={{ antialias: true, preserveDrawingBuffer: true }}>
        <color attach="background" args={['#0b0f16']} />
        <fog attach="fog" args={['#0b0f16', size * 2.5, size * 6]} />
        <hemisphereLight args={['#fff6e8', '#2a3140', 0.9]} />
        <directionalLight position={[size, size * 1.6, size * 0.6]} intensity={1.6} castShadow shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-size} shadow-camera-right={size} shadow-camera-top={size} shadow-camera-bottom={-size} />
        <Suspense fallback={null}>
          <House p={p} o={opts} />
          <ContactShadows position={[0, -0.01, 0]} scale={size * 3} blur={2.4} opacity={0.55} far={6} />
        </Suspense>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
          <circleGeometry args={[size * 3, 64]} />
          <meshStandardMaterial color="#141a24" roughness={1} />
        </mesh>
        <OrbitControls ref={ctl as never} makeDefault enableDamping autoRotate={opts.autoRotate} autoRotateSpeed={0.8} enabled={opts.interactive !== false}
          maxPolarAngle={Math.PI / 2.1} minDistance={3} maxDistance={size * 4} target={[0, 0.8, 0]} />
      </Canvas>
    </div>
  );
}
