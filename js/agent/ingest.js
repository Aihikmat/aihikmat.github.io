// Turn uploaded files into pages of text: PDF (pdf.js, bundled), images (OCR with
// Tesseract.js), DOCX (mammoth.js) and plain text / Markdown.
import { CONFIG } from "./config.js";

const ACCEPT = {
  pdf: ["application/pdf", ".pdf"],
  image: ["image/png", "image/jpeg", "image/webp", ".png", ".jpg", ".jpeg", ".webp"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx"],
  text: ["text/plain", "text/markdown", ".txt", ".md", ".markdown", ".csv"],
};
export const ACCEPT_ATTR = Object.values(ACCEPT).flat().filter((s) => s.startsWith(".")).join(",");

export function kindOf(file) {
  const name = file.name.toLowerCase();
  for (const [kind, list] of Object.entries(ACCEPT)) {
    if (list.some((s) => (s.startsWith(".") ? name.endsWith(s) : file.type === s))) return kind;
  }
  return null;
}

export function validate(file, existingCount) {
  const kind = kindOf(file);
  if (!kind) return `${file.name}: this file type isn't supported. Use PDF, PNG, JPG, WEBP, DOCX, TXT or MD.`;
  if (file.size > CONFIG.maxFileMB * 1024 * 1024) return `${file.name} is larger than ${CONFIG.maxFileMB} MB.`;
  if (existingCount >= CONFIG.maxFiles) return `You can add up to ${CONFIG.maxFiles} files.`;
  return null;
}

/* ---------- PDF ---------- */
let pdfjsPromise;
function pdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import(new URL("../../vendor/pdfjs/pdf.min.mjs", import.meta.url).href).then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL("../../vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
      return m;
    });
  }
  return pdfjsPromise;
}

async function parsePdf(file, onProgress) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const n = Math.min(doc.numPages, CONFIG.maxPdfPages);
  const pages = [];
  const scanned = [];
  for (let p = 1; p <= n; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    let text = "", lastY = null;
    for (const it of content.items) {
      if (!("str" in it)) continue;
      const y = it.transform ? it.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > (it.height || 10) * 1.8) text += "\n\n";
      else if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) text += "\n";
      text += it.str + (it.hasEOL ? "\n" : "");
      lastY = y;
    }
    text = text.replace(/[ \t]+\n/g, "\n").trim();
    if (text.replace(/\s/g, "").length < 20) scanned.push(p);
    pages.push({ page: p, text });
    onProgress && onProgress(`Reading page ${p} of ${n}`);
  }
  // Scanned PDF: render pages and run OCR (first 10 pages)
  if (scanned.length && scanned.length >= n / 2) {
    for (const p of scanned.slice(0, 10)) {
      onProgress && onProgress(`Recognising text on scanned page ${p}`);
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = vp.width; canvas.height = vp.height;
      await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp, canvas }).promise;
      pages[p - 1].text = await ocr(canvas);
    }
  }
  const note = doc.numPages > n ? `Only the first ${n} of ${doc.numPages} pages were indexed.` : null;
  return { pages, note };
}

/* ---------- Images (OCR) ---------- */
let ocrWorker;
async function ocr(source, onProgress) {
  if (!ocrWorker) {
    let mod;
    try { mod = await import(CONFIG.cdn.tesseract); }
    catch (e) { throw new Error("Text recognition for images needs an internet connection to load Tesseract.js."); }
    const createWorker = mod.createWorker || (mod.default && mod.default.createWorker);
    ocrWorker = await createWorker(CONFIG.ocrLanguages, 1, {
      logger: (m) => onProgress && m.status === "recognizing text" && onProgress(`Recognising text ${Math.round(m.progress * 100)}%`),
    });
  }
  const { data } = await ocrWorker.recognize(source);
  return data.text || "";
}

async function parseImage(file, onProgress) {
  onProgress && onProgress("Loading text recognition");
  const text = await ocr(file, onProgress);
  return { pages: [{ page: 1, text }], note: text.trim() ? null : "No readable text was found in this image." };
}

/* ---------- DOCX ---------- */
function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = src; s.onload = res; s.onerror = () => rej(new Error("Couldn't load " + src));
    document.head.appendChild(s);
  });
}
async function parseDocx(file) {
  if (!window.mammoth) {
    try { await loadScript(CONFIG.cdn.mammoth); }
    catch (e) { throw new Error("Word documents need an internet connection to load mammoth.js."); }
  }
  const { value } = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return { pages: [{ page: 1, text: value }], note: null };
}

/* ---------- Text ---------- */
async function parseText(file) {
  return { pages: [{ page: 1, text: await file.text() }], note: null };
}

export async function parseFile(file, onProgress) {
  const kind = kindOf(file);
  if (kind === "pdf") return parsePdf(file, onProgress);
  if (kind === "image") return parseImage(file, onProgress);
  if (kind === "docx") return parseDocx(file);
  return parseText(file);
}
