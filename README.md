# Aihikmat.github.io

Personal portfolio of Hikmat Razaghi (AI engineer).
Plain HTML, CSS and JavaScript with no build step, so GitHub Pages serves it as is.

All ornament is generated as SVG in `js/patterns.js`:

| Pattern | Source tradition | Used for |
|---|---|---|
| Star-and-cross tilework | Samarkand / Bukhara | Hero background, project tiles, contact panel |
| Self-drawing rosette | Registan tile medallions | Hero |
| Counted-thread bands | Hazaragi embroidery | Section bands, carpet border, footer |
| Ikat (abr) lozenges | Bukharan textiles | Section dividers, project tile |
| Suzani medallion | Bukharan suzani | Icons, timeline nodes, favicon |

Colours are CSS variables in `css/style.css` (`[data-theme="day"]` and `[data-theme="night"]`).

## Deploy to GitHub Pages

1. Create a public repository named exactly **`Aihikmat.github.io`**.
2. Upload the contents of this folder to the repository root (`index.html` must be at the top level).
   ```bash
   git init
   git add .
   git commit -m "Portfolio site"
   git branch -M main
   git remote add origin https://github.com/Aihikmat/Aihikmat.github.io.git
   git push -u origin main
   ```
3. In the repository, go to **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`.
4. After a minute or two the site is live at **https://aihikmat.github.io/**.

## Replace the placeholders

Search for `TODO` in the HTML files.

- [ ] `assets/photo-placeholder.svg` → your photo (e.g. `assets/photo.jpg`, portrait, about 800×1000) and update the `<img src>` in `index.html`
- [ ] `assets/cv-placeholder.pdf` → your CV (update both links in `index.html`)
- [ ] Projects in the `#work` section, and remove the "Sample" tags
- [ ] `projects/code-review-bot.html` → copy it once per project and link each card to its own page
- [ ] Hero tagline, About text and facts, Skills, Experience
- [ ] Email address (`you@example.com`) and LinkedIn URL

## Local preview

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Ask my Agent (RAG chatbot)

Retrieval and file reading run in the visitor's browser. Written answers come from a free hosted model (GPT-OSS 20B on Groq) when `serverUrl` is set, otherwise from an optional in-browser model.

| Part | Library | Where |
|---|---|---|
| Chat model | GPT-OSS 20B via Groq's free API, through a Cloudflare Worker; or WebLLM (Qwen2.5 1.5B, WebGPU) | `js/agent/llm.js`, `worker/`, `llm-worker.js` |
| Embeddings | Transformers.js, `multilingual-e5-small`, in a Web Worker | `js/agent/embedder.js`, `embed-worker.js` |
| Search | BM25 + embeddings, reciprocal rank fusion, MMR | `js/agent/rag.js` |
| Files | pdf.js (bundled in `vendor/pdfjs`), Tesseract.js OCR, mammoth.js | `js/agent/ingest.js` |
| Prompts and citations | numbered sources, injection-safe rules | `js/agent/prompt.js` |
| UI | modes, uploads, model loading, evaluation | `js/agent/agent-ui.js` |
| Settings | models, limits, thresholds, optional server | `js/agent/config.js` |

**Free hosted model (recommended):** follow `worker/README.md` to get a free Groq API key, deploy the Cloudflare Worker, and put its URL in `serverUrl` in `js/agent/config.js`. Every visitor then gets written answers with nothing to download. Questions the profile doesn't cover (e.g. "What is the capital of Peru?") get a general answer from the model, marked as such; set `generalAnswers: false` to refuse them instead.

Without `serverUrl`, three levels are chosen automatically:
1. **Search only** (default, no download): answers quote the best passages with citations.
2. **Smart search** (about 120 MB): adds multilingual semantic search.
3. **Local AI** (about 1 GB, needs WebGPU): the open-source model writes the answer from the sources.

**Knowledge base:** edit `kb/source/*.md`, then run `python3 scripts/build_kb.py` (the GitHub Action in `.github/workflows/build-kb.yml` does this on push). Add test questions to `kb/eval.json` and use "Retrieval evaluation" on the page to check the results.

**Testing locally:** the agent uses JavaScript modules and workers, which don't work from `file://`. Run `python3 -m http.server 8000` in this folder and open http://localhost:8000. Use desktop Chrome or Edge to try the local model.

**Alternative server:** instead of Groq, you can self-host the model on a free Hugging Face Space (slower, no API key): see `server/README.md`.
