// "Ask my Agent" — UI wiring for the in-browser RAG chatbot.
import { CONFIG } from "./config.js";
import { Index, chunkPages } from "./rag.js";
import { parseFile, validate, ACCEPT_ATTR, kindOf } from "./ingest.js";
import { embedder } from "./embedder.js";
import { llm, hasWebGPU, stripThinking } from "./llm.js";
import { buildMessages, buildGeneralMessages, extractiveAnswer, label } from "./prompt.js";

const $ = (s, r = document) => r.querySelector(s);
const root = $("#agent");
if (root) init();

function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function init() {
  const ui = {
    log: $("#ag-log"), form: $("#ag-form"), input: $("#ag-form input"), send: $("#ag-form button"),
    err: $("#ag-err"), sugg: $("#ag-sugg"), status: $("#ag-status"), tabs: root.querySelectorAll("[data-mode]"),
    files: $("#ag-files"), fileInput: $("#ag-files input[type=file]"), drop: $("#ag-drop"), list: $("#ag-list"),
    count: $("#ag-count"), load: $("#ag-load"), modelTitle: $("#ag-model-title"), modelSub: $("#ag-model-sub"),
    progress: $("#ag-progress"), clear: $("#ag-clear"),
  };
  const idx = { about: new Index("about"), files: new Index("files") };
  const history = { about: [], files: [] };
  const files = []; // {id, name, kind, status, chunks, note, el}
  let mode = "about", busy = false, gpu = false;

  const SUGG = {
    about: ["What does Hikmat build?", "Has he used n8n or Zapier?", "How does he evaluate LLM systems?", "Is he open to new roles?", "What does حکمت mean?"],
    files: ["Summarise this document", "What are the key dates or deadlines?", "List the main points with page numbers"],
  };

  /* ---------- knowledge base ---------- */
  try {
    const kb = await (await fetch(new URL("../../kb/about.json", import.meta.url))).json();
    idx.about.add(kb.chunks.map((c) => ({ ...c, kind: "kb" })));
  } catch (e) {
    showError("The knowledge base couldn't be loaded. Open the site through a web server (see README).");
  }

  /* ---------- status and model ---------- */
  function setStatus() {
    const s = llm.ready
      ? llm.mode === "local" ? `Local AI · ${CONFIG.modelLabel}` : llm.mode === "server" ? `Server AI · ${CONFIG.serverLabel}` : "Test model"
      : embedder.ready ? "Smart search" : "Search only";
    ui.status.textContent = s;
    ui.status.dataset.state = llm.ready ? "ai" : embedder.ready ? "smart" : "basic";
  }
  function progress(p, text) {
    ui.progress.hidden = p === null;
    if (p !== null) {
      ui.progress.firstElementChild.style.width = Math.round(p * 100) + "%";
      ui.status.textContent = `Loading ${Math.round(p * 100)}%`;
      ui.status.dataset.state = "loading";
      if (text) ui.modelSub.textContent = text;
    }
  }

  gpu = await hasWebGPU();
  if (CONFIG.serverUrl && !window.AGENT_MOCK_LLM) {
    // Free hosted model: on for everyone, nothing to download.
    llm.useServer();
    ui.modelTitle.textContent = `Answers by ${CONFIG.serverLabel} (open-source, via Groq)`;
    ui.modelSub.textContent = `Your question and the matching passages are sent to the model. Optional: load smart search (${CONFIG.embedSizeHint}) for better matching.`;
    ui.load.textContent = "Load smart search";
  } else if (gpu) {
    ui.modelTitle.textContent = "Search-only mode";
    ui.modelSub.textContent = `Load the open-source model (${CONFIG.modelLabel}, ${CONFIG.modelSizeHint}) for written answers. It runs on your device.`;
    ui.load.textContent = "Load local AI";
  } else if (CONFIG.serverUrl) {
    ui.modelTitle.textContent = "Your browser doesn't support WebGPU";
    ui.modelSub.textContent = "Written answers can come from my server model instead. Retrieval still runs in your browser.";
    ui.load.textContent = "Use server model";
  } else {
    ui.modelTitle.textContent = "Your browser doesn't support WebGPU";
    ui.modelSub.textContent = `Written answers need WebGPU (recent Chrome or Edge on desktop). You can still load smart search (${CONFIG.embedSizeHint}) for better results.`;
    ui.load.textContent = "Load smart search";
  }
  if (window.AGENT_MOCK_LLM) { ui.load.textContent = "Load test model"; }
  setStatus();

  ui.load.addEventListener("click", async () => {
    ui.load.disabled = true;
    clearError();
    try {
      if (window.AGENT_MOCK_LLM) { llm.useMock(); }
      else {
        // 1) embeddings (semantic search)
        try {
          await embedder.load((p) => progress(gpu ? p * 0.15 : p, "Loading the embedding model"));
          progress(gpu ? 0.15 : 0.95, "Indexing for semantic search");
          await embedder.embedIndex(idx.about);
          await embedder.embedIndex(idx.files);
        } catch (e) {
          console.warn("Embeddings unavailable:", e);
          if (llm.ready || (!gpu && !CONFIG.serverUrl)) throw new Error("Smart search couldn't be loaded. Check your internet connection and try again.");
        }
        // 2) chat model
        if (llm.ready) { /* server model already connected */ }
        else if (gpu) await llm.loadLocal((p, text) => progress(0.15 + p * 0.85, text));
        else if (CONFIG.serverUrl) llm.useServer();
      }
      progress(null);
      ui.modelTitle.textContent = llm.ready ? (llm.mode === "local" ? `${CONFIG.modelLabel} is running on your device` : llm.mode === "server" ? `Smart search is on · answers by ${CONFIG.serverLabel}` : "Test model loaded") : "Smart search is on";
      ui.modelSub.textContent = llm.ready ? "Answers are written by the model from the retrieved sources, with citations." : "Answers quote the best-matching passages. Written answers need WebGPU.";
      ui.load.hidden = true;
    } catch (e) {
      progress(null);
      showError(`${e.message || e}`);
      ui.load.disabled = false;
    }
    setStatus();
  });

  /* ---------- modes ---------- */
  function setMode(m) {
    mode = m;
    ui.tabs.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.mode === m)));
    ui.files.hidden = m !== "files";
    ui.input.placeholder = m === "about" ? "Ask about projects, skills or availability" : "Ask a question about your files";
    renderSugg();
    clearError();
  }
  ui.tabs.forEach((t) => t.addEventListener("click", () => setMode(t.dataset.mode)));
  function renderSugg() {
    ui.sugg.innerHTML = "";
    SUGG[mode].forEach((q) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = q;
      b.addEventListener("click", () => ask(q));
      ui.sugg.appendChild(b);
    });
  }

  /* ---------- files ---------- */
  ui.fileInput.accept = ACCEPT_ATTR;
  ui.fileInput.addEventListener("change", () => { addFiles([...ui.fileInput.files]); ui.fileInput.value = ""; });
  ["dragenter", "dragover"].forEach((ev) => ui.drop.addEventListener(ev, (e) => { e.preventDefault(); ui.drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((ev) => ui.drop.addEventListener(ev, (e) => { e.preventDefault(); ui.drop.classList.remove("over"); }));
  ui.drop.addEventListener("drop", (e) => addFiles([...e.dataTransfer.files]));

  function renderCount() {
    const n = files.filter((f) => f.status === "ready").length;
    ui.count.textContent = n ? `(${n})` : "";
  }
  async function addFiles(list) {
    clearError();
    for (const file of list) {
      const problem = validate(file, files.length);
      if (problem) { showError(problem); continue; }
      const id = Math.random().toString(36).slice(2);
      const entry = { id, name: file.name, kind: kindOf(file), status: "reading" };
      const li = document.createElement("li");
      li.innerHTML = `<span class="fname"></span><span class="fstat">Reading…</span><button type="button" class="fdel" aria-label="Remove ${esc(file.name)}">×</button>`;
      li.querySelector(".fname").textContent = file.name;
      li.querySelector(".fdel").addEventListener("click", () => {
        idx.files.removeWhere((c) => c.fileId === id);
        files.splice(files.indexOf(entry), 1);
        li.remove(); renderCount();
      });
      ui.list.appendChild(li);
      entry.el = li; files.push(entry);
      const stat = (t) => (li.querySelector(".fstat").textContent = t);
      try {
        const { pages, note } = await parseFile(file, stat);
        const chunks = chunkPages(pages, { doc: file.name, kind: entry.kind, fileId: id });
        if (!chunks.length) throw new Error("No text found in this file.");
        idx.files.add(chunks);
        if (embedder.ready) { stat("Embedding…"); await embedder.embedIndex(idx.files); }
        entry.status = "ready";
        const pagesTxt = entry.kind === "pdf" ? `${pages.length} pages · ` : "";
        stat(`${pagesTxt}${chunks.length} chunks${note ? " · " + note : ""}`);
        li.dataset.state = "ready";
      } catch (e) {
        entry.status = "error";
        idx.files.removeWhere((c) => c.fileId === id);
        stat(e.message || "Couldn't read this file.");
        li.dataset.state = "error";
      }
      renderCount();
    }
  }

  /* ---------- chat ---------- */
  function bubble(who, html) {
    const b = document.createElement("div");
    b.className = "msg " + who;
    if (html !== undefined) b.innerHTML = html;
    ui.log.appendChild(b);
    ui.log.scrollTop = ui.log.scrollHeight;
    return b;
  }
  function renderAnswer(text) {
    return text.trim().split(/\n{2,}/).map((p) =>
      `<p>${esc(p).replace(/\n/g, "<br>").replace(/\[(\d{1,2})\]/g, '<button type="button" class="cite" data-n="$1">$1</button>')}</p>`
    ).join("");
  }
  function renderSources(container, hits) {
    if (!hits.length) return;
    const box = document.createElement("div");
    box.className = "sources";
    box.innerHTML = `<span class="mono">Sources</span>`;
    const detail = document.createElement("div");
    detail.className = "source-detail";
    detail.hidden = true;
    hits.forEach((h, i) => {
      const chip = document.createElement("button");
      chip.type = "button"; chip.className = "src-chip"; chip.dataset.n = i + 1;
      chip.innerHTML = `<b>${i + 1}</b> ${esc(label(h))}`;
      chip.addEventListener("click", () => open(i));
      box.appendChild(chip);
    });
    box.appendChild(detail);
    container.appendChild(box);
    function open(i) {
      const h = hits[i];
      const same = !detail.hidden && detail.dataset.n == i + 1;
      box.querySelectorAll(".src-chip").forEach((c) => c.classList.toggle("on", !same && c.dataset.n == i + 1));
      detail.hidden = same;
      detail.dataset.n = i + 1;
      const snippet = h.text.length > 600 ? h.text.slice(0, 600) + "…" : h.text;
      detail.innerHTML = `<div class="mono">${esc(label(h))}${h.url ? ` · <a href="${h.url}">view on page</a>` : ""}</div><p>${esc(snippet)}</p>`;
    }
    container.querySelectorAll(".cite").forEach((c) => c.addEventListener("click", () => open(+c.dataset.n - 1)));
  }

  async function ask(question) {
    if (busy) return;
    clearError();
    const index = idx[mode];
    if (mode === "files" && !index.size) { showError("Add a file first, then ask about it."); return; }
    busy = true;
    ui.send.textContent = llm.ready ? "Stop" : "…";
    bubble("you").textContent = question;
    const b = bubble("bot");
    b.classList.add("typing");
    try {
      const qVec = embedder.ready ? (await embedder.embed([question], "query"))[0] : null;
      let { hits, confident } = index.search(question, qVec);
      if (!confident && mode === "files" && /summar|overview|zusammenfass|main points|key points|key dates|deadline/i.test(question)) {
        const firsts = []; const seen = new Set();
        index.chunks.forEach((c) => { if (!seen.has(c.fileId + c.page) && firsts.length < CONFIG.topK) { seen.add(c.fileId + c.page); firsts.push(c); } });
        hits = firsts; confident = true;
      }
      b.classList.remove("typing");
      if ((!confident || !hits.length) && llm.ready && CONFIG.generalAnswers) {
        // Not covered by the profile or files: answer from general knowledge.
        const messages = buildGeneralMessages({ question, mode, modelId: llm.modelId, history: history[mode] });
        const full = await llm.generate(messages, (_, all) => {
          b.innerHTML = renderAnswer(stripThinking(all) || "…");
          ui.log.scrollTop = ui.log.scrollHeight;
        });
        const answer = stripThinking(full);
        b.innerHTML = renderAnswer(answer || "I couldn't write an answer this time.") +
          `<p class="hint">General answer from the model, not from ${mode === "about" ? "Hikmat's profile" : "your files"}.</p>`;
        if (answer) history[mode].push({ role: "user", content: question }, { role: "assistant", content: answer });
      } else if (!confident || !hits.length) {
        b.innerHTML = `<p>I couldn't find that in ${mode === "about" ? "Hikmat's profile" : "your files"}. Try rephrasing, or ask about something else.</p>`;
      } else if (llm.ready) {
        const messages = buildMessages({ question, hits, mode, modelId: llm.modelId, history: history[mode] });
        const full = await llm.generate(messages, (_, all) => {
          b.innerHTML = renderAnswer(stripThinking(all) || "…");
          ui.log.scrollTop = ui.log.scrollHeight;
        });
        const answer = stripThinking(full);
        b.innerHTML = renderAnswer(answer || "I couldn't write an answer this time.");
        renderSources(b, hits);
        history[mode].push({ role: "user", content: question }, { role: "assistant", content: answer });
      } else {
        b.innerHTML = renderAnswer(extractiveAnswer(question, hits)) +
          `<p class="hint">Search-only answer: these are the best-matching passages. ${gpu || CONFIG.serverUrl ? "Load the local AI below for a written reply." : ""}</p>`;
        renderSources(b, hits);
      }
    } catch (e) {
      b.classList.remove("typing");
      b.innerHTML = `<p>Something went wrong: ${esc(e.message || String(e))}</p>`;
    }
    ui.log.scrollTop = ui.log.scrollHeight;
    busy = false;
    ui.send.textContent = "Send";
  }

  ui.form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (busy) { llm.interrupt(); return; }
    const q = ui.input.value.trim();
    if (!q) { showError("Type a question first."); return; }
    ui.input.value = "";
    ask(q);
  });
  ui.input.addEventListener("input", clearError);
  ui.clear.addEventListener("click", () => {
    ui.log.innerHTML = ""; history.about = []; history.files = [];
    welcome();
  });

  function showError(t) { ui.err.textContent = t; }
  function clearError() { ui.err.textContent = ""; }
  function welcome() {
    const where = llm.mode === "server"
      ? "Files are read in your browser; only your question and the matching passages go to the AI model."
      : "Everything runs in your browser.";
    bubble("bot", `<p>Salam! Ask me about Hikmat's work${llm.ready && CONFIG.generalAnswers ? " or anything else" : ""}, or switch to <b>Your files</b> to upload a PDF, image or document and ask questions about it. ${where}</p>`);
  }

  welcome();
  setMode("about");

  /* ---------- retrieval evaluation ---------- */
  const evalBtn = $("#run-eval"), evalOut = $("#eval-out");
  if (evalBtn) evalBtn.addEventListener("click", async () => {
    evalBtn.disabled = true;
    try {
      const set = (await (await fetch(new URL("../../kb/eval.json", import.meta.url))).json()).about;
      const rows = [];
      let h1 = 0, h3 = 0, h5 = 0, mrr = 0;
      for (const { q, expect } of set) {
        const qVec = embedder.ready ? (await embedder.embed([q], "query"))[0] : null;
        const ids = idx.about.search(q, qVec, 5).hits.map((h) => h.id);
        const r = ids.findIndex((id) => expect.includes(id)) + 1;
        if (r === 1) h1++; if (r && r <= 3) h3++; if (r) { h5++; mrr += 1 / r; }
        rows.push(`<tr><td>${esc(q)}</td><td class="num">${r || "–"}</td></tr>`);
      }
      const n = set.length, pct = (x) => Math.round((x / n) * 100) + "%";
      evalOut.innerHTML = `
        <p class="mono">${embedder.ready ? "hybrid (BM25 + embeddings)" : "keyword (BM25)"} · ${n} questions</p>
        <div class="eval-stats"><div><b>${pct(h1)}</b><span>hit@1</span></div><div><b>${pct(h3)}</b><span>hit@3</span></div><div><b>${pct(h5)}</b><span>hit@5</span></div><div><b>${(mrr / n).toFixed(2)}</b><span>MRR</span></div></div>
        <table class="metrics"><thead><tr><th>Question</th><th>Rank of correct source</th></tr></thead><tbody>${rows.join("")}</tbody></table>`;
    } catch (e) {
      evalOut.textContent = "Evaluation failed: " + (e.message || e);
    }
    evalBtn.disabled = false;
  });

  window.__agent = { idx, ask, setMode, addFiles };
}
