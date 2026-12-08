# Optional server model (Hugging Face Space)

Use this only if you want written answers for visitors whose browser has no
WebGPU. Retrieval still happens in the browser; only the question and the
retrieved passages are sent to this server.

1. Create a new Space on huggingface.co → **Docker** → blank, free CPU hardware.
2. Upload `Dockerfile` from this folder.
3. Wait for the build; the model downloads on first start (about 1 GB).
4. Copy the Space URL (e.g. `https://aihikmat-agent.hf.space`) into
   `serverUrl` in `js/agent/config.js`.

Notes
- Free CPU Spaces are slow (a few tokens per second) and sleep when idle.
- Before announcing it publicly, put a small proxy in front of it with rate
  limits and an origin check for `https://aihikmat.github.io`, and set an
  API key with `LLAMA_ARG_API_KEY`.
- This folder isn't deployed by GitHub Pages; it's only for the Space.
