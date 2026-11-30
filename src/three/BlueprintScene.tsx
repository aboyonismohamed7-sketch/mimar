import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';

/**
 * The home page backdrop: a tower drawn floor by floor in light, a scan plane sweeping up,
 * floating rulers, a set square and a protractor, dimension lines and drifting dust.
 */

const GOLD = new THREE.Color('#ffc46b');
const CYAN = new THREE.Color('#6fd3ff');

// One floor plan (metres), repeated up the tower with small variations.
const PLAN_A: [number, number, number, number][] = [
  [0, 0, 6, 5], [6, 0, 5, 5], [0, 5, 11, 1.6], [0, 6.6, 4.5, 3.4], [4.5, 6.6, 2, 3.4], [6.5, 6.6, 1.5, 3.4], [8, 6.6, 3, 3.4],
];
const PLAN_B: [number, number, number, number][] = [
  [0, 0, 5.5, 5], [5.5, 0, 2, 3], [5.5, 3, 2, 2], [7.5, 0, 3.5, 5], [0, 5, 11, 1.6], [0, 6.6, 4.5, 3.4], [4.5, 6.6, 2, 3.4], [6.5, 6.6, 4.5, 3.4],
];
const FLOORS = 9;
const FH = 3.2;
const W = 11;
const D = 10;

function towerSegments() {
  const pts: number[] = [];
  const seg = (a: number[], b: number[]) => pts.push(...a, ...b);
  const ox = -W / 2;
  const oz = -D / 2;
  for (let f = 0; f <= FLOORS; f++) {
    const y = f * FH;
    // slab outline
    const c = [[0, 0], [W, 0], [W, D], [0, D]];
    for (let i = 0; i < 4; i++) seg([ox + c[i][0], y, oz + c[i][1]], [ox + c[(i + 1) % 4][0], y, oz + c[(i + 1) % 4][1]]);
    if (f === FLOORS) break;
    // rooms just above the slab
    for (const [x, z, w, d] of f % 2 ? PLAN_B : PLAN_A) {
      const yy = y + 0.02;
      seg([ox + x, yy, oz + z], [ox + x + w, yy, oz + z]);
      seg([ox + x + w, yy, oz + z], [ox + x + w, yy, oz + z + d]);
      seg([ox + x + w, yy, oz + z + d], [ox + x, yy, oz + z + d]);
      seg([ox + x, yy, oz + z + d], [ox + x, yy, oz + z]);
    }
    // columns on the grid
    for (const cx of [0, 4.5, 6.5, 11]) for (const cz of [0, 5, 10]) seg([ox + cx, y, oz + cz], [ox + cx, y + FH, oz + cz]);
    // mullions on the long facades
    for (let m = 1; m < 11; m++) {
      seg([ox + m, y + 0.9, oz - 0.02], [ox + m, y + FH - 0.3, oz - 0.02]);
      seg([ox + m, y + 0.9, oz + D + 0.02], [ox + m, y + FH - 0.3, oz + D + 0.02]);
    }
    seg([ox, y + 0.9, oz - 0.02], [ox + W, y + 0.9, oz - 0.02]);
    seg([ox, y + 0.9, oz + D + 0.02], [ox + W, y + 0.9, oz + D + 0.02]);
  }
  // roof crown
  const top = FLOORS * FH;
  for (const [a, b] of [[[1, 1], [W - 1, 1]], [[W - 1, 1], [W - 1, D - 1]], [[W - 1, D - 1], [1, D - 1]], [[1, D - 1], [1, 1]]] as number[][][]) {
    seg([ox + a[0], top + 1.4, oz + a[1]], [ox + b[0], top + 1.4, oz + b[1]]);
    seg([ox + a[0], top, oz + a[1]], [ox + a[0], top + 1.4, oz + a[1]]);
  }
  return new Float32Array(pts);
}

function Tower({ still }: { still: boolean }) {
  const data = useMemo(towerSegments, []);
  const draw = useRef<THREE.LineSegments>(null);
  const scan = useRef<THREE.Mesh>(null);
  const count = data.length / 3;
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(data, 3));
    return g;
  }, [data]);
  const drawGeo = useMemo(() => geo.clone(), [geo]);
  const height = FLOORS * FH + 1.4;

  useFrame(({ clock }) => {
    const cycle = 16;
    const t = still ? cycle * 0.6 : clock.elapsedTime % cycle;
    const p = Math.min(1, t / 9); // draw for 9 s, hold, fade, again
    const fade = t > 14 ? 1 - (t - 14) / 2 : 1;
    const eased = 1 - Math.pow(1 - p, 2);
    draw.current?.geometry.setDrawRange(0, Math.floor(count * eased) & ~1);
    if (draw.current) (draw.current.material as THREE.LineBasicMaterial).opacity = 0.95 * fade;
    if (scan.current) {
      scan.current.position.y = eased * height;
      (scan.current.material as THREE.MeshBasicMaterial).opacity = p < 1 ? 0.07 : Math.max(0, 0.07 - (t - 9) * 0.04);
    }
  });

  return (
    <group>
      {/* ghost of the whole tower */}
      <lineSegments geometry={geo}>
        <lineBasicMaterial color={CYAN} transparent opacity={0.09} depthWrite={false} blending={THREE.AdditiveBlending} />
      </lineSegments>
      {/* the part being drawn */}
      <lineSegments ref={draw} geometry={drawGeo}>
        <lineBasicMaterial color={GOLD} transparent opacity={0.95} depthWrite={false} blending={THREE.AdditiveBlending} />
      </lineSegments>
      <mesh ref={scan} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[W + 6, D + 6]} />
        <meshBasicMaterial color={CYAN} transparent opacity={0.07} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function canvasTexture(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function rulerTexture() {
  return canvasTexture(1024, 128, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,205,120,0.30)');
    g.addColorStop(1, 'rgba(255,170,60,0.12)');
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 128);
    c.strokeStyle = 'rgba(255,220,160,0.9)';
    c.lineWidth = 3;
    c.strokeRect(2, 2, 1020, 124);
    c.fillStyle = 'rgba(255,230,180,0.95)';
    c.font = '600 22px system-ui, sans-serif';
    for (let i = 0; i <= 100; i++) {
      const x = 12 + i * 10;
      const len = i % 10 === 0 ? 46 : i % 5 === 0 ? 30 : 18;
      c.fillRect(x, 4, 2, len);
      if (i % 10 === 0) c.fillText(String(i / 10), x + 4, 76);
    }
  });
}

function labelTexture(text: string) {
  return canvasTexture(256, 64, (c) => {
    c.fillStyle = 'rgba(10,16,28,0.75)';
    c.beginPath();
    c.roundRect(4, 8, 248, 48, 14);
    c.fill();
    c.strokeStyle = 'rgba(111,211,255,0.8)';
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = '#bfeaff';
    c.font = '600 28px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 128, 33);
  });
}

function Float({ children, speed = 0.3, amp = 0.6, phase = 0, spin = 0.1 }: { children: React.ReactNode; speed?: number; amp?: number; phase?: number; spin?: number }) {
  const g = useRef<THREE.Group>(null);
  const base = useRef<THREE.Vector3 | null>(null);
  useFrame(({ clock }) => {
    if (!g.current) return;
    base.current ??= g.current.position.clone();
    const t = clock.elapsedTime * speed + phase;
    g.current.position.y = base.current.y + Math.sin(t) * amp;
    g.current.rotation.y += spin * 0.01;
    g.current.rotation.z = Math.sin(t * 0.7) * 0.15;
  });
  return <group ref={g}>{children}</group>;
}

function Instruments() {
  const ruler = useMemo(rulerTexture, []);
  const square = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(5, 0);
    s.lineTo(0, 3.6);
    s.lineTo(0, 0);
    const hole = new THREE.Path();
    hole.moveTo(0.7, 0.55);
    hole.lineTo(2.9, 0.55);
    hole.lineTo(0.7, 2.15);
    hole.lineTo(0.7, 0.55);
    s.holes.push(hole);
    return s;
  }, []);
  const squareEdges = useMemo(() => new THREE.EdgesGeometry(new THREE.ShapeGeometry(square)), [square]);
  const protractor = useMemo(() => {
    const pts: number[] = [];
    const r = 2.6;
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI;
      const b = ((i + 1) / 64) * Math.PI;
      pts.push(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(b) * r, Math.sin(b) * r, 0);
    }
    for (let d = 0; d <= 180; d += 10) {
      const a = (d * Math.PI) / 180;
      const l = d % 30 === 0 ? 0.5 : 0.25;
      pts.push(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(a) * (r - l), Math.sin(a) * (r - l), 0);
    }
    pts.push(-r, 0, 0, r, 0, 0, 0, 0, 0, Math.cos(1) * r, Math.sin(1) * r, 0);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);

  return (
    <>
      <group position={[-14, 9, 4]} rotation={[0.2, 0.7, 0.3]}>
        <Float speed={0.35} amp={0.8} spin={0.12}>
          <mesh><planeGeometry args={[8, 1]} /><meshBasicMaterial map={ruler} transparent side={THREE.DoubleSide} depthWrite={false} /></mesh>
        </Float>
      </group>
      <group position={[13, 20, -3]} rotation={[-0.3, -0.5, -0.6]}>
        <Float speed={0.28} amp={0.7} phase={2} spin={-0.1}>
          <mesh><planeGeometry args={[7, 0.9]} /><meshBasicMaterial map={ruler} transparent side={THREE.DoubleSide} depthWrite={false} /></mesh>
        </Float>
      </group>
      <group position={[12, 6, 7]} rotation={[0.4, -0.8, 0.2]}>
        <Float speed={0.4} amp={0.6} phase={1} spin={0.08}>
          <mesh><shapeGeometry args={[square]} /><meshBasicMaterial color={CYAN} transparent opacity={0.08} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>
          <lineSegments geometry={squareEdges}><lineBasicMaterial color={CYAN} transparent opacity={0.85} /></lineSegments>
        </Float>
      </group>
      <group position={[-12, 22, -6]} rotation={[0.1, 0.9, 0]}>
        <Float speed={0.3} amp={0.9} phase={3} spin={0.06}>
          <lineSegments geometry={protractor}><lineBasicMaterial color={GOLD} transparent opacity={0.8} /></lineSegments>
        </Float>
      </group>
    </>
  );
}

function Dimension({ from, to, label, offset }: { from: [number, number, number]; to: [number, number, number]; label: string; offset: [number, number, number] }) {
  const tex = useMemo(() => labelTexture(label), [label]);
  const mat = useRef<THREE.LineBasicMaterial>(null);
  const spr = useRef<THREE.SpriteMaterial>(null);
  const geo = useMemo(() => {
    const a = new THREE.Vector3(...from).add(new THREE.Vector3(...offset));
    const b = new THREE.Vector3(...to).add(new THREE.Vector3(...offset));
    const dir = b.clone().sub(a).normalize();
    const side = new THREE.Vector3(...offset).normalize().multiplyScalar(0.5);
    const tick = (p: THREE.Vector3) => [p.clone().sub(side), p.clone().add(side)];
    const arrow = (p: THREE.Vector3, s: number) => {
      const back = dir.clone().multiplyScalar(0.6 * s);
      return [p, p.clone().add(back).add(side.clone().multiplyScalar(0.5)), p, p.clone().add(back).sub(side.clone().multiplyScalar(0.5))];
    };
    const pts = [a, b, ...tick(a), ...tick(b), ...arrow(a, 1), ...arrow(b, -1), new THREE.Vector3(...from), a, new THREE.Vector3(...to), b];
    return { g: new THREE.BufferGeometry().setFromPoints(pts), mid: a.clone().lerp(b, 0.5) };
  }, [from, to, offset]);
  useFrame(({ clock }) => {
    const o = 0.55 + Math.sin(clock.elapsedTime * 1.4) * 0.3;
    if (mat.current) mat.current.opacity = o;
    if (spr.current) spr.current.opacity = 0.6 + o * 0.4;
  });
  return (
    <>
      <lineSegments geometry={geo.g}><lineBasicMaterial ref={mat} color={CYAN} transparent opacity={0.7} /></lineSegments>
      <sprite position={geo.mid} scale={[3.2, 0.8, 1]}><spriteMaterial ref={spr} map={tex} transparent depthWrite={false} /></sprite>
    </>
  );
}

function Dust() {
  const ref = useRef<THREE.Points>(null);
  const geo = useMemo(() => {
    const n = 500;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      a[i * 3] = (Math.random() - 0.5) * 70;
      a[i * 3 + 1] = Math.random() * 45;
      a[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    return g;
  }, []);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.015;
  });
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial color="#ffd9a0" size={0.09} transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

function Rig({ still }: { still: boolean }) {
  const { camera, pointer, size } = useThree();
  const portrait = size.height > size.width;
  useFrame(({ clock }) => {
    const t = still ? 0.8 : clock.elapsedTime * 0.07;
    const r = portrait ? 52 : 40;
    const px = still ? 0 : pointer.x * 3;
    const py = still ? 0 : pointer.y * 2;
    camera.position.set(Math.sin(t) * r + px, 16 + Math.sin(t * 0.8) * 4 + py, Math.cos(t) * r);
    camera.lookAt(0, portrait ? 19 : 13, 0);
  });
  return null;
}

export default function BlueprintScene({ className = '' }: { className?: string }) {
  const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (
    <div className={className} aria-hidden="true">
      <Canvas dpr={[1, 1.6]} gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }} camera={{ fov: 42, near: 0.5, far: 220, position: [30, 16, 30] }}
        frameloop={still ? 'demand' : 'always'}>
        <color attach="background" args={['#070a12']} />
        <fog attach="fog" args={['#070a12', 38, 110]} />
        <gridHelper args={[140, 70, '#1f4a66', '#11263a']} position={[0, -0.01, 0]} />
        <gridHelper args={[140, 14, '#2c6c93', '#2c6c93']} position={[0, 0, 0]} />
        <Tower still={still} />
        <Dimension from={[-W / 2, 0, D / 2]} to={[W / 2, 0, D / 2]} label="11.00 m" offset={[0, 0, 2.2]} />
        <Dimension from={[W / 2, 0, D / 2]} to={[W / 2, FLOORS * FH, D / 2]} label={`${(FLOORS * FH).toFixed(2)} m`} offset={[2.2, 0, 0]} />
        <Dimension from={[-W / 2, 0, -D / 2]} to={[-W / 2, 0, D / 2]} label="10.00 m" offset={[-2.2, 0, 0]} />
        <Instruments />
        <Dust />
        <Rig still={still} />
      </Canvas>
    </div>
  );
}
