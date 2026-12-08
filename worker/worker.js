// Cloudflare Worker: a small proxy between the website and Groq's free API.
// The Groq API key stays here as a secret, so it never appears in the site's code.
//
// Settings (Cloudflare dashboard → Worker → Settings → Variables and secrets):
//   GROQ_API_KEY      secret, required. Free key from https://console.groq.com/keys
//   ALLOWED_ORIGINS   optional, comma-separated. Defaults to the list below.
//   MODEL             optional. Defaults to openai/gpt-oss-20b.
//   REASONING_EFFORT  optional: low, medium or high. Defaults to low (faster).

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_MODEL = "openai/gpt-oss-20b";
const DEFAULT_ORIGINS = [
  "https://aihikmat.github.io",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
];

// Abuse limits
const MAX_MESSAGES = 12;
const MAX_CHARS = 24000; // all message text together
const MAX_TOKENS = 1024;
const PER_IP_PER_MINUTE = 15;

// Best-effort per-IP limit. Each Cloudflare instance keeps its own counts,
// so this slows down one busy visitor but isn't an exact global limit.
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > PER_IP_PER_MINUTE;
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function reply(status, message, origin) {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { "Content-Type": "application/json", ...(origin ? corsHeaders(origin) : {}) },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS.join(","))
      .split(",").map((s) => s.trim()).filter(Boolean);
    const okOrigin = allowed.includes(origin);

    if (request.method === "OPTIONS") {
      return okOrigin ? new Response(null, { status: 204, headers: corsHeaders(origin) }) : new Response(null, { status: 403 });
    }
    if (url.pathname !== "/v1/chat/completions") return reply(404, "Not found.", okOrigin && origin);
    if (request.method !== "POST") return reply(405, "Use POST.", okOrigin && origin);
    if (!okOrigin) return reply(403, "This origin isn't allowed.", null);
    if (!env.GROQ_API_KEY) return reply(500, "The server has no GROQ_API_KEY set.", origin);

    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (rateLimited(ip)) return reply(429, "Too many questions in a minute. Please wait a moment.", origin);

    let body;
    try { body = await request.json(); } catch { return reply(400, "Invalid JSON.", origin); }
    const messages = Array.isArray(body.messages) ? body.messages : null;
    if (!messages || !messages.length || messages.length > MAX_MESSAGES) return reply(400, "Invalid messages.", origin);
    let chars = 0;
    for (const m of messages) {
      if (!m || !["system", "user", "assistant"].includes(m.role) || typeof m.content !== "string") {
        return reply(400, "Invalid messages.", origin);
      }
      chars += m.content.length;
    }
    if (chars > MAX_CHARS) return reply(413, "The question and sources are too long.", origin);

    // Only these fields are sent on; the model and limits are fixed here.
    const upstream = {
      model: env.MODEL || DEFAULT_MODEL,
      messages: messages.map(({ role, content }) => ({ role, content })),
      stream: true,
      temperature: Math.min(Math.max(Number(body.temperature) || 0.2, 0), 1),
      max_tokens: Math.min(Number(body.max_tokens) || MAX_TOKENS, MAX_TOKENS),
    };
    const effort = env.REASONING_EFFORT === undefined ? "low" : env.REASONING_EFFORT;
    if (effort) upstream.reasoning_effort = effort;

    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.GROQ_API_KEY}` },
      body: JSON.stringify(upstream),
    });

    if (!res.ok) {
      let msg = `Model provider error ${res.status}.`;
      try { const j = await res.json(); if (j.error && j.error.message) msg = j.error.message; } catch {}
      if (res.status === 429) msg = "The free model is busy right now. Please try again in a minute.";
      return reply(res.status === 429 ? 429 : 502, msg, origin);
    }

    return new Response(res.body, {
      status: 200,
      headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", ...corsHeaders(origin) },
    });
  },
};
