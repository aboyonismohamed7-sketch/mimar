import * as pdfjs from 'pdfjs-dist';
import workerCode from 'pdfjs-dist/build/pdf.worker.min.mjs?raw';

// Run the PDF worker from a blob so it also works in the single-file build and offline.
pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' }));

export type LoadedPlan = {
  /** PNG/JPEG data URL shown under the plan */
  src: string;
  aspect: number;
  /** What the AI reads: the original PDF, or the image */
  ai: { kind: 'image' | 'pdf'; data: string; mime: string; name: string };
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
  const p = await doc.getPage(Math.min(page, doc.numPages));
  const base = p.getViewport({ scale: 1 });
  const scale = Math.min(3, 2400 / Math.max(base.width, base.height));
  const vp = p.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await p.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
  const src = canvas.toDataURL('image/png');
  return { src, aspect: canvas.width / canvas.height, ai: { kind: 'pdf', data: pdfData, mime: 'application/pdf', name: file.name }, pages: doc.numPages };
}

export { readAsDataURL };
