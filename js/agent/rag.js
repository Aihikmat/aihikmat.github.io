// Chunking, BM25 keyword search, optional embeddings and hybrid retrieval.
import { CONFIG } from "./config.js";

const STOP = new Set(
  ("a an and are as at be but by can could did do does for from has have he her him his how i if in into is it its me my of on or our she so tell that the their them then there these they this to was we were what when where which who why will with would you your about " +
    "der die das und ist ein eine einer eines zu den dem des im in mit von für auf als auch an bei wie was wer wo nicht sich es ich du sie wir ihr")
    .split(" ")
);

export function tokenize(text) {
  return (text.toLowerCase().normalize("NFKC").match(/[\p{L}\p{N}]+/gu) || [])
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map(stem);
}

const SUFFIXES = ["ations", "ation", "ating", "ated", "ates", "ate", "ings", "ing", "ions", "ion", "ers", "er", "ed", "es", "s"];
function stem(t) {
  if (t.length <= 5 || /\d/.test(t)) return t;
  for (const suf of SUFFIXES) if (t.endsWith(suf) && t.length - suf.length >= 4) return t.slice(0, -suf.length);
  return t;
}

/* Split pages into overlapping chunks, keeping file and page for citations. */
export function chunkPages(pages, meta) {
  const out = [];
  const size = CONFIG.chunkChars, overlap = CONFIG.chunkOverlap;
  for (const { text, page } of pages) {
    const clean = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    if (!clean) continue;
    const paras = clean.split(/\n\s*\n/);
    let buf = "";
    const flush = () => {
      if (buf.trim()) out.push({ ...meta, page, text: buf.trim() });
      buf = buf.length > overlap ? buf.slice(-overlap).replace(/^\S*\s/, "") : "";
    };
    for (const p of paras) {
      if (p.length > size) {
        // very long paragraph: split by sentences
        for (const s of p.split(/(?<=[.!?])\s+/)) {
          if ((buf + " " + s).length > size) flush();
          buf += (buf ? " " : "") + s;
        }
      } else {
        if ((buf + "\n\n" + p).length > size) flush();
        buf += (buf ? "\n\n" : "") + p;
      }
    }
    if (buf.trim() && (!out.length || !out[out.length - 1].text.endsWith(buf.trim()))) out.push({ ...meta, page, text: buf.trim() });
  }
  return out;
}

/* A searchable collection of chunks: BM25 always, embeddings when available. */
export class Index {
  constructor(name) {
    this.name = name;
    this.chunks = [];
    this.vectors = []; // Float32Array per chunk, or null
    this.df = new Map();
    this.tf = [];
    this.len = [];
    this.avgLen = 1;
  }
  get size() { return this.chunks.length; }

  add(chunks) {
    for (const c of chunks) {
      const toks = tokenize((c.title ? c.title + " " : "") + c.text);
      const tf = new Map();
      toks.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1));
      tf.forEach((_, t) => this.df.set(t, (this.df.get(t) || 0) + 1));
      this.chunks.push({ ...c, uid: this.chunks.length });
      this.tf.push(tf);
      this.len.push(toks.length);
      this.vectors.push(null);
    }
    this.avgLen = this.len.reduce((a, b) => a + b, 0) / Math.max(1, this.len.length);
  }

  removeWhere(pred) {
    const keep = this.chunks.filter((c) => !pred(c));
    const keptVecs = this.chunks.map((c, i) => [c, this.vectors[i]]).filter(([c]) => !pred(c)).map(([, v]) => v);
    this.chunks = []; this.vectors = []; this.df = new Map(); this.tf = []; this.len = [];
    this.add(keep.map(({ uid, ...c }) => c));
    this.vectors = keptVecs;
  }

  clear() { this.removeWhere(() => true); }

  bm25(query) {
    const q = [...new Set(tokenize(query))];
    const N = this.chunks.length, k1 = 1.4, b = 0.75;
    const scores = new Array(N).fill(0);
    for (const t of q) {
      const df = this.df.get(t);
      if (!df) continue;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      for (let i = 0; i < N; i++) {
        const f = this.tf[i].get(t);
        if (f) scores[i] += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * this.len[i]) / this.avgLen)));
      }
    }
    return scores;
  }

  missingVectors() {
    return this.chunks.map((c, i) => (this.vectors[i] ? null : i)).filter((i) => i !== null);
  }
  hasVectors() { return this.vectors.some(Boolean); }

  /* Hybrid retrieval: reciprocal rank fusion of BM25 and cosine similarity, then MMR. */
  search(query, qVec, k = CONFIG.topK) {
    const N = this.chunks.length;
    if (!N) return { hits: [], confident: false };
    const bm = this.bm25(query);
    const rank = (arr) => arr.map((s, i) => [s, i]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
    const bmRank = rank(bm);
    let cos = null, cosRank = [];
    if (qVec && this.hasVectors()) {
      cos = this.vectors.map((v) => (v ? dot(v, qVec) : 0));
      cosRank = rank(cos).slice(0, 50);
    }
    const fused = new Map();
    const addRank = (list, w) => list.forEach((i, r) => fused.set(i, (fused.get(i) || 0) + w / (60 + r)));
    addRank(bmRank.slice(0, 50), 1);
    addRank(cosRank, 1);
    let cand = [...fused.entries()].sort((a, b) => b[1] - a[1]).map(([i]) => i);

    // MMR with vectors; otherwise drop near-duplicate chunks from the same page
    const picked = [];
    if (cos) {
      const lambda = 0.7;
      while (picked.length < k && cand.length) {
        let best = -1, bestScore = -Infinity;
        for (const i of cand.slice(0, 25)) {
          const rel = fused.get(i);
          const red = picked.length ? Math.max(...picked.map((j) => (this.vectors[i] && this.vectors[j] ? dot(this.vectors[i], this.vectors[j]) : 0))) : 0;
          const s = lambda * rel * 60 - (1 - lambda) * red;
          if (s > bestScore) { bestScore = s; best = i; }
        }
        picked.push(best);
        cand = cand.filter((i) => i !== best);
      }
    } else {
      for (const i of cand) {
        const c = this.chunks[i];
        if (picked.some((j) => this.chunks[j].doc === c.doc && this.chunks[j].page === c.page && overlap(this.chunks[j].text, c.text) > 0.6)) continue;
        picked.push(i);
        if (picked.length >= k) break;
      }
    }
    const bestBm = bmRank.length ? bm[bmRank[0]] : 0;
    const bestCos = cos && cosRank.length ? cos[cosRank[0]] : 0;
    const confident = bestBm >= CONFIG.minBm25 || bestCos >= CONFIG.minCosine;
    return {
      confident,
      hits: picked.map((i) => ({ ...this.chunks[i], score: fused.get(i), bm25: bm[i], cosine: cos ? cos[i] : null })),
    };
  }
}

function dot(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }
function overlap(a, b) {
  const A = new Set(tokenize(a)), B = new Set(tokenize(b));
  let n = 0; A.forEach((t) => B.has(t) && n++);
  return n / Math.max(1, Math.min(A.size, B.size));
}
