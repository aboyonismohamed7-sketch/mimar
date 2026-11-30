import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';

// Procedural textures drawn on canvases: no downloads, works offline and in any preview.
// Every texture covers 1 m × 1 m at repeat (1,1); callers set repeat to the surface size in metres.

let seed = 7;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

const cache = new Map<string, Texture>();

function make(key: string, size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, metres = 1): Texture {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  seed = 7 + key.length * 31;
  draw(g, size);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  t.userData.metres = metres;
  cache.set(key, t);
  return t;
}

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function noise(g: CanvasRenderingContext2D, s: number, amount: number, dots = 6000) {
  for (let i = 0; i < dots; i++) {
    g.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${amount * rnd()})` : `rgba(0,0,0,${amount * rnd()})`;
    g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}

/** Square floor tiles: `per` tiles per metre (any value; the texture holds 2×2 tiles). */
export const tiles = (color: string, per = 2, grout = '#bdb7ad') =>
  make(`tiles${color}${per}${grout}`, 512, (g, s) => {
    const n = 2;
    const step = s / n;
    g.fillStyle = grout;
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        g.fillStyle = shade(color, 0.94 + rnd() * 0.1);
        g.fillRect(i * step + 2, j * step + 2, step - 4, step - 4);
        const gr = g.createLinearGradient(i * step, j * step, (i + 1) * step, (j + 1) * step);
        gr.addColorStop(0, 'rgba(255,255,255,0.08)');
        gr.addColorStop(1, 'rgba(0,0,0,0.06)');
        g.fillStyle = gr;
        g.fillRect(i * step + 2, j * step + 2, step - 4, step - 4);
      }
    noise(g, s, 0.05);
  }, 2 / per);

/** Wooden planks running along x. */
export const wood = (color: string) =>
  make(`wood${color}`, 512, (g, s) => {
    const rows = 6;
    const h = s / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * s * 0.5;
      while (x < s) {
        const len = s * (0.45 + rnd() * 0.4);
        g.fillStyle = shade(color, 0.85 + rnd() * 0.25);
        g.fillRect(x, r * h, len, h);
        for (let k = 0; k < 14; k++) {
          g.strokeStyle = `rgba(0,0,0,${0.04 + rnd() * 0.06})`;
          g.lineWidth = 1;
          g.beginPath();
          const y = r * h + rnd() * h;
          g.moveTo(x, y);
          g.bezierCurveTo(x + len * 0.3, y + (rnd() - 0.5) * 6, x + len * 0.6, y + (rnd() - 0.5) * 6, x + len, y);
          g.stroke();
        }
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(x, r * h, 2, h);
        x += len;
      }
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(0, r * h, s, 2);
    }
  });

/** Polished marble with soft veins. */
export const marble = (color: string) =>
  make(`marble${color}`, 512, (g, s) => {
    g.fillStyle = color;
    g.fillRect(0, 0, s, s);
    for (let v = 0; v < 9; v++) {
      g.strokeStyle = `rgba(110,105,100,${0.08 + rnd() * 0.12})`;
      g.lineWidth = 1 + rnd() * 2.5;
      g.beginPath();
      let x = rnd() * s;
      let y = 0;
      g.moveTo(x, y);
      while (y < s) {
        x += (rnd() - 0.5) * 50;
        y += 20 + rnd() * 30;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.strokeStyle = 'rgba(0,0,0,0.12)';
    g.lineWidth = 2;
    g.strokeRect(0, 0, s, s);
    noise(g, s, 0.03);
  });

/** Painted plaster: almost flat with a faint trowel texture. */
export const plaster = (color: string) =>
  make(`plaster${color}`, 256, (g, s) => {
    g.fillStyle = color;
    g.fillRect(0, 0, s, s);
    noise(g, s, 0.035, 4000);
  }, 2);

/** Cut limestone cladding in courses, the local "hajar" look. */
export const stone = (color = '#e6d8bd') =>
  make(`stone${color}`, 512, (g, s) => {
    g.fillStyle = '#cbbd9f';
    g.fillRect(0, 0, s, s);
    const rows = 4;
    const h = s / rows;
    for (let r = 0; r < rows; r++) {
      let x = r % 2 ? -s * 0.2 : 0;
      while (x < s) {
        const w = s * (0.22 + rnd() * 0.22);
        g.fillStyle = shade(color, 0.9 + rnd() * 0.14);
        g.fillRect(x + 3, r * h + 3, w - 6, h - 6);
        for (let k = 0; k < 120; k++) {
          g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '90,70,40'},${0.05 + rnd() * 0.08})`;
          g.fillRect(x + 3 + rnd() * (w - 8), r * h + 3 + rnd() * (h - 8), 2 + rnd() * 3, 2 + rnd() * 3);
        }
        x += w;
      }
    }
  }, 1.6);

export const grass = () =>
  make('grass', 512, (g, s) => {
    g.fillStyle = '#4f7d33';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 26000; i++) {
      const c = 60 + rnd() * 70;
      g.fillStyle = `rgba(${c * 0.55},${c + 30},${c * 0.35},${0.35 + rnd() * 0.4})`;
      g.fillRect(rnd() * s, rnd() * s, 1, 2 + rnd() * 3);
    }
  }, 4);

export const paving = () =>
  make('paving', 512, (g, s) => {
    g.fillStyle = '#9c968c';
    g.fillRect(0, 0, s, s);
    const n = 8;
    const step = s / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        g.fillStyle = shade('#c9c2b4', 0.85 + rnd() * 0.2);
        const off = j % 2 ? step / 2 : 0;
        g.fillRect(i * step + off + 2, j * step + 2, step - 4, step - 4);
        g.fillRect(i * step + off - s + 2, j * step + 2, step - 4, step - 4);
      }
    noise(g, s, 0.06);
  }, 2);

export const asphalt = () =>
  make('asphalt', 512, (g, s) => {
    g.fillStyle = '#34373c';
    g.fillRect(0, 0, s, s);
    noise(g, s, 0.12, 30000);
  }, 3);

/** Sets a texture's repeat so it keeps its real size on a surface of w × h metres. */
export function sized(t: Texture, w: number, h: number): Texture {
  const c = t.clone();
  const m = (t.userData.metres as number) ?? 1;
  c.repeat.set(w / m, h / m);
  c.needsUpdate = true;
  return c;
}
