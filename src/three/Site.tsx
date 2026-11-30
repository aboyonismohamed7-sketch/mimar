import { useLayoutEffect, useMemo, useRef } from 'react';
import { type InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import type { Side } from '../model/types';
import type { Layout } from './layout';
import { asphalt, grass, paving, sized, stone } from './textures';

const G = -0.3; // ground level (the house sits on a 30 cm plinth)

/** Seeded random so the garden looks the same every time. */
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function Tree({ x, z, s }: { x: number; z: number; s: number }) {
  return (
    <group position={[x, G, z]} scale={s}>
      <mesh position={[0, 0.9, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.14, 1.8, 8]} />
        <meshStandardMaterial color="#5b4532" roughness={1} />
      </mesh>
      {[[0, 2.3, 0, 1.05], [0.45, 2.0, 0.2, 0.7], [-0.4, 2.1, -0.25, 0.75], [0.1, 2.85, -0.1, 0.7]].map(([a, b, c, r], i) => (
        <mesh key={i} position={[a, b, c]} castShadow>
          <icosahedronGeometry args={[r, 1]} />
          <meshStandardMaterial color={i % 2 ? '#4c7f3a' : '#3f6e31'} roughness={0.95} flatShading />
        </mesh>
      ))}
    </group>
  );
}

function Palm({ x, z, s }: { x: number; z: number; s: number }) {
  const h = 4.2;
  return (
    <group position={[x, G, z]} scale={s}>
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} position={[Math.sin(i * 0.35) * 0.06, (i + 0.5) * (h / 9), 0]} castShadow>
          <cylinderGeometry args={[0.13 - i * 0.004, 0.15 - i * 0.004, h / 9, 8]} />
          <meshStandardMaterial color={i % 2 ? '#8a6c4a' : '#7a5e40'} roughness={1} />
        </mesh>
      ))}
      {Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2;
        return (
          <group key={i} position={[0, h, 0]} rotation={[0, a, 0]}>
            <mesh position={[0.85, -0.25, 0]} rotation={[0, 0, -0.5]} castShadow>
              <boxGeometry args={[1.8, 0.02, 0.42]} />
              <meshStandardMaterial color={i % 2 ? '#3d7a35' : '#4a8a3c'} roughness={0.9} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function Lamp({ x, z, night }: { x: number; z: number; night: boolean }) {
  return (
    <group position={[x, G, z]}>
      <mesh position={[0, 2.2, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.07, 4.4, 8]} />
        <meshStandardMaterial color="#25292f" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 4.4, 0]}>
        <boxGeometry args={[0.5, 0.12, 0.25]} />
        <meshStandardMaterial color="#25292f" emissive={night ? '#ffe2a8' : '#000'} emissiveIntensity={night ? 2 : 0} />
      </mesh>
      {night && <pointLight position={[0, 4.2, 0]} color="#ffd79a" intensity={8} distance={14} decay={1.6} />}
    </group>
  );
}

/** Fence bars as one instanced mesh (hundreds of bars, one draw call). */
function Bars({ s, mat }: { s: { a: number; b: number; fixed: number; dir: 'h' | 'v' }; mat: MeshStandardMaterial }) {
  const ref = useRef<InstancedMesh>(null);
  const n = Math.max(0, Math.floor((s.b - s.a) / 0.16));
  useLayoutEffect(() => {
    const o = new Object3D();
    for (let j = 0; j < n; j++) {
      const a = s.a + 0.08 + j * 0.16;
      o.position.set(s.dir === 'h' ? a : s.fixed, G + 1.35, s.dir === 'h' ? s.fixed : a);
      o.updateMatrix();
      ref.current!.setMatrixAt(j, o.matrix);
    }
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [s, n]);
  if (!n) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, mat, n]}>
      <boxGeometry args={[0.02, 0.8, 0.02]} />
    </instancedMesh>
  );
}

/** Garden, stone fence with gate, path to the entrance, street, trees and lamps around the house. */
export function Site({ l, night }: { l: Layout; night: boolean }) {
  const b = l.b;
  const front: Side = l.front;
  // Lot: generous margin on the entrance side.
  const m = { n: 3.5, s: 3.5, e: 3.5, w: 3.5 };
  m[front] = 7;
  const x0 = b.minX - m.w;
  const x1 = b.maxX + m.e;
  const z0 = b.minY - m.n;
  const z1 = b.maxY + m.s;
  const W = x1 - x0;
  const D = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;

  const mats = useMemo(
    () => ({
      grass: new MeshStandardMaterial({ map: sized(grass(), W + 60, D + 60), roughness: 1 }),
      pave: (w: number, d: number) => new MeshStandardMaterial({ map: sized(paving(), w, d), roughness: 0.9 }),
      road: new MeshStandardMaterial({ map: sized(asphalt(), 200, 8), roughness: 0.95 }),
      wall: (len: number) => new MeshStandardMaterial({ map: sized(stone('#e3d3b4'), len, 0.9), roughness: 0.95 }),
      cap: new MeshStandardMaterial({ color: '#efe6d3', roughness: 0.8 }),
      fence: new MeshStandardMaterial({ color: '#1f2329', metalness: 0.6, roughness: 0.4 }),
    }),
    [W, D],
  );

  // Gate position: in front of the entrance door (or the middle of the front edge).
  const e = l.entrance;
  const gateAlong = e ? (e.a + e.b) / 2 : front === 'n' || front === 's' ? cx : cz;
  const frontZ = front === 'n' ? z0 : front === 's' ? z1 : 0;
  const frontX = front === 'w' ? x0 : front === 'e' ? x1 : 0;
  const horizontalFront = front === 'n' || front === 's';
  const doorEdge = front === 'n' ? b.minY : front === 's' ? b.maxY : front === 'w' ? b.minX : b.maxX;
  const fenceLine = horizontalFront ? frontZ : frontX;
  const pathLen = Math.abs(fenceLine - doorEdge);
  const pathMid = (fenceLine + doorEdge) / 2;
  const gate = 3.2;

  // Fence segments: four edges, with a gap for the gate on the front edge.
  type Seg = { a: number; b: number; fixed: number; dir: 'h' | 'v' };
  const segs: Seg[] = [];
  const edge = (side: Side): Seg => (side === 'n' ? { a: x0, b: x1, fixed: z0, dir: 'h' } : side === 's' ? { a: x0, b: x1, fixed: z1, dir: 'h' } : side === 'w' ? { a: z0, b: z1, fixed: x0, dir: 'v' } : { a: z0, b: z1, fixed: x1, dir: 'v' });
  for (const sd of ['n', 's', 'e', 'w'] as Side[]) {
    const s = edge(sd);
    if (sd === front) {
      segs.push({ ...s, b: gateAlong - gate / 2 }, { ...s, a: gateAlong + gate / 2 });
    } else segs.push(s);
  }

  const r = rng(11);
  const trees: { x: number; z: number; s: number; palm: boolean }[] = [];
  for (let i = 0; i < 14; i++) {
    const x = x0 + 1 + r() * (W - 2);
    const z = z0 + 1 + r() * (D - 2);
    const inHouse = x > b.minX - 1.5 && x < b.maxX + 1.5 && z > b.minY - 1.5 && z < b.maxY + 1.5;
    const onPath = horizontalFront ? Math.abs(x - gateAlong) < 2.5 && (front === 's' ? z > b.maxY : z < b.minY) : Math.abs(z - gateAlong) < 2.5 && (front === 'e' ? x > b.maxX : x < b.minX);
    if (inHouse || onPath) continue;
    trees.push({ x, z, s: 0.8 + r() * 0.5, palm: r() > 0.6 });
  }
  // Two palms framing the gate
  const palmOff = gate / 2 + 1.2;
  const gateIn = 1.4;
  const palms = horizontalFront
    ? [{ x: gateAlong - palmOff, z: fenceLine + (front === 's' ? -gateIn : gateIn) }, { x: gateAlong + palmOff, z: fenceLine + (front === 's' ? -gateIn : gateIn) }]
    : [{ x: fenceLine + (front === 'e' ? -gateIn : gateIn), z: gateAlong - palmOff }, { x: fenceLine + (front === 'e' ? -gateIn : gateIn), z: gateAlong + palmOff }];

  // Street beyond the front fence
  const out = front === 's' || front === 'e' ? 1 : -1;
  const roadOff = 1.8 + 4;
  const road = horizontalFront ? { x: cx, z: fenceLine + out * roadOff, w: 200, d: 7 } : { x: fenceLine + out * roadOff, z: cz, w: 7, d: 200 };
  const walk = horizontalFront ? { x: cx, z: fenceLine + out * 1.0, w: 200, d: 2 } : { x: fenceLine + out * 1.0, z: cz, w: 2, d: 200 };

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, G - 0.01, cz]} material={mats.grass} receiveShadow>
        <planeGeometry args={[W + 60, D + 60]} />
      </mesh>
      {/* path from gate to door */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={horizontalFront ? [gateAlong, G + 0.005, pathMid] : [pathMid, G + 0.005, gateAlong]} material={mats.pave(horizontalFront ? 2.2 : pathLen, horizontalFront ? pathLen : 2.2)} receiveShadow>
        <planeGeometry args={horizontalFront ? [2.2, pathLen] : [pathLen, 2.2]} />
      </mesh>
      {/* terrace around the house */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(b.minX + b.maxX) / 2, G + 0.003, (b.minY + b.maxY) / 2]} material={mats.pave(b.w + 2.4, b.d + 2.4)} receiveShadow>
        <planeGeometry args={[b.w + 2.4, b.d + 2.4]} />
      </mesh>
      {/* sidewalk + road */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[walk.x, G + 0.06, walk.z]} material={mats.pave(walk.w, walk.d)} receiveShadow>
        <planeGeometry args={[walk.w, walk.d]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[road.x, G + 0.002, road.z]} material={mats.road} receiveShadow>
        <planeGeometry args={[road.w, road.d]} />
      </mesh>
      {Array.from({ length: 40 }, (_, i) => {
        const k = (i - 20) * 5;
        return (
          <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={horizontalFront ? [road.x + k, G + 0.01, road.z] : [road.x, G + 0.01, road.z + k]}>
            <planeGeometry args={horizontalFront ? [2.2, 0.15] : [0.15, 2.2]} />
            <meshStandardMaterial color="#f1f1ea" roughness={0.6} />
          </mesh>
        );
      })}
      {/* fence: stone base, pillars, metal bars */}
      {segs.map((s, i) => {
        const len = s.b - s.a;
        if (len <= 0.2) return null;
        const mid = (s.a + s.b) / 2;
        const pos = (y: number): [number, number, number] => (s.dir === 'h' ? [mid, G + y, s.fixed] : [s.fixed, G + y, mid]);
        const size = (h: number, t: number): [number, number, number] => (s.dir === 'h' ? [len, h, t] : [t, h, len]);
        const pillars = Math.max(2, Math.round(len / 3) + 1);
        return (
          <group key={i}>
            <mesh position={pos(0.45)} material={mats.wall(len)} castShadow receiveShadow><boxGeometry args={size(0.9, 0.3)} /></mesh>
            <mesh position={pos(0.93)} material={mats.cap}><boxGeometry args={size(0.06, 0.36)} /></mesh>
            <mesh position={pos(1.75)} material={mats.fence}><boxGeometry args={size(0.04, 0.04)} /></mesh>
            <Bars s={s} mat={mats.fence} />
            {Array.from({ length: pillars }, (_, j) => {
              const a = s.a + (len * j) / (pillars - 1);
              return (
                <group key={`p${j}`} position={s.dir === 'h' ? [a, G, s.fixed] : [s.fixed, G, a]}>
                  <mesh position={[0, 0.95, 0]} material={mats.wall(0.45)} castShadow><boxGeometry args={[0.45, 1.9, 0.45]} /></mesh>
                  <mesh position={[0, 1.95, 0]} material={mats.cap}><boxGeometry args={[0.55, 0.1, 0.55]} /></mesh>
                  <mesh position={[0, 2.05, 0]}>
                    <sphereGeometry args={[0.09, 12, 8]} />
                    <meshStandardMaterial color="#fff2d0" emissive={night ? '#ffd28a' : '#000'} emissiveIntensity={night ? 2 : 0} />
                  </mesh>
                </group>
              );
            })}
          </group>
        );
      })}
      {trees.map((t, i) => (t.palm ? <Palm key={i} x={t.x} z={t.z} s={t.s} /> : <Tree key={i} x={t.x} z={t.z} s={t.s} />))}
      {palms.map((p, i) => <Palm key={`gp${i}`} x={p.x} z={p.z} s={1.1} />)}
      {Array.from({ length: 5 }, (_, i) => {
        const k = (i - 2) * 14 + 7;
        return horizontalFront ? <Lamp key={i} x={cx + k} z={fenceLine + out * 2.1} night={night} /> : <Lamp key={i} x={fenceLine + out * 2.1} z={cz + k} night={night} />;
      })}
    </group>
  );
}

export const GROUND = G;
