// Main-thread wrapper around embed-worker.js
import { CONFIG } from "./config.js";

let worker = null, ready = false, seq = 0;
const pending = new Map();

function call(msg, onProgress) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject, onProgress });
    worker.postMessage({ ...msg, id });
  });
}

export const embedder = {
  get ready() { return ready; },
  async load(onProgress) {
    if (ready) return;
    worker = new Worker(new URL("./embed-worker.js", import.meta.url), { type: "module" });
    worker.onmessage = (e) => {
      const { id, type } = e.data;
      const p = pending.get(id);
      if (!p) return;
      if (type === "progress") return p.onProgress && p.onProgress(e.data.loaded / e.data.total);
      pending.delete(id);
      if (type === "error") p.reject(new Error(e.data.message));
      else p.resolve(e.data);
    };
    worker.onerror = (e) => pending.forEach((p) => p.reject(new Error(e.message || "Embedding worker failed")));
    await call({ type: "load", model: CONFIG.embedModel, cdn: CONFIG.cdn.transformers }, onProgress);
    ready = true;
  },
  // e5 models expect "query: " / "passage: " prefixes
  async embed(texts, kind = "passage") {
    const { vecs } = await call({ type: "embed", texts: texts.map((t) => `${kind}: ${t.slice(0, 2000)}`) });
    return vecs;
  },
  async embedIndex(index, onProgress) {
    const todo = index.missingVectors();
    for (let i = 0; i < todo.length; i += 16) {
      const batch = todo.slice(i, i + 16);
      const vecs = await this.embed(batch.map((j) => (index.chunks[j].title ? index.chunks[j].title + ". " : "") + index.chunks[j].text));
      batch.forEach((j, k) => (index.vectors[j] = vecs[k]));
      onProgress && onProgress(Math.min(1, (i + batch.length) / todo.length));
    }
  },
};
