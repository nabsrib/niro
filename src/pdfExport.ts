import { useBoard } from './store';
import { commitActiveEdit } from './editing';
import { presentationSlides } from './frames';
import { collectExport, contentToSvg, type ExportArea } from './exportImage';
import { downloadBlob, fitScale, measureText } from './exportActions';
import { assetDataUrls } from './assets';
import { useShared } from './collab/sharedState';

/**
 * Export the board as a PDF: one page per frame, in presentation order
 * (hidden slides left out), or the whole board on one page when there are no
 * frames. Each page is a picture of the frame (drawn like a PNG export, saved
 * as JPEG) on a page of the same shape. The PDF file is written here by hand
 * (a handful of objects), so no library is needed.
 */

/** Longest side of a page picture, in pixels (sharp enough to print, small enough to send). */
const PAGE_PX = 2000;
/** Longest side of a PDF page, in points (A4's long side). */
const PAGE_PT = 842;

interface PagePicture {
  jpeg: Uint8Array;
  px: { w: number; h: number };
  pt: { w: number; h: number };
}

/** Draw an SVG on a canvas over `background` and return it as JPEG bytes. */
async function svgToJpeg(svg: string, w: number, h: number, scale: number, background: string): Promise<{ bytes: Uint8Array; w: number; h: number }> {
  const k = fitScale(w, h, scale);
  const width = Math.max(1, Math.round(w * k));
  const height = Math.max(1, Math.round(h * k));
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas is not available');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!blob) throw new Error('the page is too large for this browser');
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w: width, h: height };
}

/** A PDF made of one full-page JPEG picture per page. */
function buildPdf(pages: PagePicture[]): Blob {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? enc.encode(part) : part;
    chunks.push(bytes);
    size += bytes.length;
  };
  const object = (n: number, body: () => void) => {
    offsets[n] = size;
    push(`${n} 0 obj\n`);
    body();
    push('\nendobj\n');
  };
  // Objects: 1 catalog, 2 page list, then per page: page, contents, picture.
  const pageObj = (i: number) => 3 + i * 3;
  push('%PDF-1.4\n%âãÏÓ\n');
  object(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  object(2, () => push(`<< /Type /Pages /Kids [${pages.map((_, i) => `${pageObj(i)} 0 R`).join(' ')}] /Count ${pages.length} >>`));
  pages.forEach((p, i) => {
    const n = pageObj(i);
    const W = p.pt.w.toFixed(2);
    const H = p.pt.h.toFixed(2);
    object(n, () =>
      push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`),
    );
    const content = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    object(n + 1, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    object(n + 2, () => {
      push(
        `<< /Type /XObject /Subtype /Image /Width ${p.px.w} /Height ${p.px.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`,
      );
      push(p.jpeg);
      push('\nendstream');
    });
  });
  const count = 3 + pages.length * 3;
  const xref = size;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n++) push(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

export async function exportPdf() {
  commitActiveEdit();
  const s = useBoard.getState();
  const slides = presentationSlides(s.items, s.order);
  const areas: Exclude<ExportArea, { kind: 'view' }>[] = slides.length
    ? slides.map((f) => ({ kind: 'frame' as const, frameId: f.id }))
    : [{ kind: 'board' as const }];
  const background = useShared.getState().bg ?? '#ffffff';
  s.showNotice(`Making the PDF (${areas.length} ${areas.length === 1 ? 'page' : 'pages'})…`);
  try {
    const pages: PagePicture[] = [];
    for (const area of areas) {
      const first = collectExport(area, s.items, s.order, s.connectors, []);
      if (!first) continue;
      const k = Math.min(PAGE_PX / Math.max(first.bounds.w, first.bounds.h), 3);
      const content = collectExport(area, s.items, s.order, s.connectors, [], k) ?? first;
      const images = await assetDataUrls(content.items.flatMap((it) => (it.type === 'image' && it.src ? [it.src] : [])));
      const svg = contentToSvg(content, s.items, { textMode: 'html', measure: measureText, background, pxPerUnit: k, images });
      const pic = await svgToJpeg(svg, content.bounds.w, content.bounds.h, k, background);
      const ratio = content.bounds.w / content.bounds.h;
      const pt = ratio >= 1 ? { w: PAGE_PT, h: PAGE_PT / ratio } : { w: PAGE_PT * ratio, h: PAGE_PT };
      pages.push({ jpeg: pic.bytes, px: { w: pic.w, h: pic.h }, pt });
    }
    if (!pages.length) {
      s.showNotice('The board is empty, so there is nothing to put in a PDF.', 'error');
      return;
    }
    const name = (s.boards.find((b) => b.id === s.boardId)?.name ?? 'niro').trim().replace(/[\/:*?"<>|]+/g, '').replace(/\s+/g, '-') || 'niro';
    downloadBlob(buildPdf(pages), `${name}.pdf`);
    s.showNotice(`Exported a PDF with ${pages.length} ${pages.length === 1 ? 'page' : 'pages'}.`);
  } catch (err) {
    s.showNotice(`Could not make the PDF: ${(err as Error).message}`, 'error');
  }
}
