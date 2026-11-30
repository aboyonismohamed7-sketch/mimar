import * as pdfjs from 'pdfjs-dist';
import workerCode from 'pdfjs-dist/build/pdf.worker.min.mjs?raw';

// Run the PDF worker from a blob so it also works in the single-file build and offline.
pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' }));

export type LoadedPlan = {
  /** PNG/JPEG data URL shown under the plan */
  src: string;
  aspect: number;
  /** What the AI reads: the original PDF, or the image */
  ai: { kind: 'image' | 'pdf'; data: string; mime: string; name: string; pages?: string[]; textLayer?: string };
  pages: number;
};

const readAsDataURL = (f: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(f);
  });

const imageSize = (src: string) =>
  new Promise<{ w: number; h: number }>((res, rej) => {
    const i = new Image();
    i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight });
    i.onerror = rej;
    i.src = src;
  });

/** Shrinks big photos so they fit the AI's limits and the browser's memory. */
export async function downscale(src: string, max = 1800): Promise<string> {
  const { w, h } = await imageSize(src);
  const k = Math.min(1, max / Math.max(w, h));
  if (k === 1 && src.startsWith('data:image/jpeg')) return src;
  const c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const img = new Image();
  img.src = src;
  await img.decode();
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}

export async function loadPlanFile(file: File, page = 1): Promise<LoadedPlan> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) {
    const src = await downscale(await readAsDataURL(file));
    const { w, h } = await imageSize(src);
    return { src, aspect: w / h, ai: { kind: 'image', data: src.split(',')[1], mime: 'image/jpeg', name: file.name }, pages: 1 };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdfData = (await readAsDataURL(file)).split(',')[1];
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const first = Math.min(page, doc.numPages);
  // The underlay: the chosen page at high resolution.
  const src = (await renderPage(doc, first, 2400, 'image/png')).url;
  const { w, h } = await imageSize(src);
  // What every AI can read: up to 3 pages as JPEG, plus the text layer (dimensions, room names) with positions.
  const pages: string[] = [];
  const texts: string[] = [];
  for (let n = 1; n <= Math.min(3, doc.numPages); n++) {
    pages.push((await renderPage(doc, n, 2000, 'image/jpeg')).url.split(',')[1]);
    texts.push(await pageText(doc, n));
  }
  const textLayer = texts.filter(Boolean).join('\n');
  return { src, aspect: w / h, ai: { kind: 'pdf', data: pdfData, mime: 'application/pdf', name: file.name, pages, textLayer: textLayer || undefined }, pages: doc.numPages };
}

type Doc = Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;

async function renderPage(doc: Doc, n: number, max: number, mime: 'image/png' | 'image/jpeg') {
  const p = await doc.getPage(n);
  const base = p.getViewport({ scale: 1 });
  const scale = Math.min(4, max / Math.max(base.width, base.height));
  const vp = p.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await p.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
  const url = canvas.toDataURL(mime, 0.86);
  canvas.width = canvas.height = 0; // free memory on phones
  return { url };
}

/** Text items with positions on a 0–1000 grid (x right, y down), so the AI can tie dimension labels to walls. */
async function pageText(doc: Doc, n: number): Promise<string> {
  try {
    const p = await doc.getPage(n);
    const vp = p.getViewport({ scale: 1 });
    const k = 1000 / Math.max(vp.width, vp.height);
    const tc = await p.getTextContent();
    const items: string[] = [];
    for (const it of tc.items as { str?: string; transform?: number[] }[]) {
      const str = (it.str ?? '').trim();
      if (!str || !it.transform) continue;
      const [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]);
      items.push(`[${Math.round(x * k)},${Math.round(y * k)}] ${str.slice(0, 40)}`);
      if (items.length >= 500) break;
    }
    if (!items.length) return '';
    return `PAGE ${n} TEXT (grid ${Math.round(vp.width * k)}x${Math.round(vp.height * k)}, origin top-left):\n${items.join('\n')}`;
  } catch {
    return '';
  }
}

export { readAsDataURL };
