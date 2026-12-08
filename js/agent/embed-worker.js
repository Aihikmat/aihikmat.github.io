// Runs the embedding model off the main thread (Transformers.js, WASM).
let extractor = null;

self.onmessage = async (e) => {
  const { id, type, model, cdn, texts } = e.data;
  try {
    if (type === "load") {
      const { pipeline, env } = await import(cdn);
      env.allowLocalModels = false;
      extractor = await pipeline("feature-extraction", model, {
        dtype: "q8",
        progress_callback: (p) => {
          if (p.status === "progress" && p.total) self.postMessage({ id, type: "progress", loaded: p.loaded, total: p.total, file: p.file });
        },
      });
      self.postMessage({ id, type: "ready" });
    } else if (type === "embed") {
      const out = await extractor(texts, { pooling: "mean", normalize: true });
      const dims = out.dims[1];
      const flat = out.data;
      const vecs = texts.map((_, i) => flat.slice(i * dims, (i + 1) * dims));
      self.postMessage({ id, type: "vectors", vecs }, vecs.map((v) => v.buffer));
    }
  } catch (err) {
    self.postMessage({ id, type: "error", message: String((err && err.message) || err) });
  }
};
