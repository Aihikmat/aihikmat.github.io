// Settings for the "Ask my Agent" RAG chatbot.
// Everything runs in the visitor's browser unless serverUrl is set.
export const CONFIG = {
  // Open-source chat models served by WebLLM (WebGPU). The first one that
  // exists in WebLLM's prebuilt model list is used.
  modelCandidates: [
    "Qwen2.5-1.5B-Instruct-q4f16_1-MLC", // Apache 2.0
    "Qwen3-1.7B-q4f16_1-MLC", // Apache 2.0
    "Phi-3.5-mini-instruct-q4f16_1-MLC", // MIT
    "Llama-3.2-1B-Instruct-q4f16_1-MLC", // Llama community licence
  ],
  modelLabel: "Qwen2.5 1.5B",
  modelSizeHint: "about 1 GB, cached after the first load",

  // Multilingual embedding model for semantic search (Transformers.js, WASM).
  embedModel: "Xenova/multilingual-e5-small",
  embedSizeHint: "about 120 MB",

  // Libraries loaded on demand from public CDNs.
  cdn: {
    webllm: "https://esm.run/@mlc-ai/web-llm",
    transformers: "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3",
    tesseract: "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.esm.min.js",
    mammoth: "https://cdn.jsdelivr.net/npm/mammoth@1/mammoth.browser.min.js",
  },
  ocrLanguages: "eng+deu",

  // Free hosted model: the URL of your Cloudflare Worker (see worker/README.md),
  // which forwards to Groq's free API. When set, every visitor gets written
  // answers without downloading anything. Leave empty to disable.
  serverUrl: "https://hikmat-ai-agent.donhiki10.workers.dev",
  serverLabel: "GPT-OSS 20B",
  serverMaxTokens: 1024, // includes the model's hidden reasoning

  // Answer questions that aren't covered by the profile or the uploaded files
  // from the model's general knowledge (needs a model). false = refuse them.
  generalAnswers: true,

  // Upload limits
  maxFiles: 10,
  maxFileMB: 20,
  maxPdfPages: 100,

  // Retrieval
  chunkChars: 1400,
  chunkOverlap: 200,
  topK: 5,
  // Below both thresholds the agent answers "I couldn't find that".
  minBm25: 1.5, // best keyword score
  minCosine: 0.82, // best embedding similarity (e5 scores sit high)

  // Generation
  temperature: 0.2,
  maxTokens: 450,
};
