// Chat model: WebLLM in a Web Worker (WebGPU), an optional OpenAI-compatible
// server, or a test hook (window.AGENT_MOCK_LLM).
import { CONFIG } from "./config.js";

let engine = null, mode = null, modelId = null, abort = null;

export async function hasWebGPU() {
  try { return !!(navigator.gpu && (await navigator.gpu.requestAdapter())); }
  catch { return false; }
}

export const llm = {
  get ready() { return !!mode; },
  get mode() { return mode; },
  get modelId() { return modelId; },

  async loadLocal(onProgress) {
    const webllm = await import(CONFIG.cdn.webllm);
    const list = webllm.prebuiltAppConfig.model_list.map((m) => m.model_id);
    modelId = CONFIG.modelCandidates.find((m) => list.includes(m));
    if (!modelId) throw new Error("None of the configured models is available in this WebLLM version.");
    engine = await webllm.CreateWebWorkerMLCEngine(
      new Worker(new URL("./llm-worker.js", import.meta.url), { type: "module" }),
      modelId,
      { initProgressCallback: (r) => onProgress && onProgress(r.progress || 0, r.text || "") }
    );
    mode = "local";
  },

  useServer() {
    if (!CONFIG.serverUrl) throw new Error("No server configured.");
    mode = "server"; modelId = "server";
  },

  useMock() { mode = "mock"; modelId = "test model"; },

  /* Streams tokens to onToken; returns the full text. */
  async generate(messages, onToken) {
    let full = "";
    const emit = (t) => { full += t; onToken(t, full); };
    if (mode === "mock" && window.AGENT_MOCK_LLM) {
      for await (const t of window.AGENT_MOCK_LLM(messages)) emit(t);
    } else if (mode === "local") {
      const stream = await engine.chat.completions.create({
        messages, stream: true, temperature: CONFIG.temperature, max_tokens: CONFIG.maxTokens,
      });
      for await (const chunk of stream) {
        const t = chunk.choices[0]?.delta?.content || "";
        if (t) emit(t);
      }
    } else if (mode === "server") {
      abort = new AbortController();
      let res;
      try {
        res = await fetch(CONFIG.serverUrl.replace(/\/$/, "") + "/v1/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages, stream: true, temperature: CONFIG.temperature, max_tokens: CONFIG.serverMaxTokens || CONFIG.maxTokens }),
          signal: abort.signal,
        });
      } catch (e) {
        if (e.name === "AbortError") return full;
        throw new Error("The AI server couldn't be reached. Check your connection and try again.");
      }
      if (!res.ok || !res.body) {
        let msg = `Server error ${res.status}`;
        try { const j = await res.json(); if (j.error && j.error.message) msg = j.error.message; } catch {}
        throw new Error(msg);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        let chunk;
        try { chunk = await reader.read(); } catch (e) { if (e.name === "AbortError") break; throw e; }
        const { done, value } = chunk;
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop();
        for (const line of lines) {
          const data = line.replace(/^data:\s*/, "").trim();
          if (!data || data === "[DONE]") continue;
          try { const t = JSON.parse(data).choices[0]?.delta?.content; if (t) emit(t); } catch {}
        }
      }
    } else {
      throw new Error("No model loaded.");
    }
    return full;
  },

  interrupt() {
    try { engine && engine.interruptGenerate(); } catch {}
    try { abort && abort.abort(); } catch {}
  },
};

/* Some models (e.g. Qwen3) think out loud in <think> tags; hide that part. */
export function stripThinking(text) {
  return text.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trimStart();
}
