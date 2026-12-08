# Free model for "Ask my Agent" (Groq + Cloudflare Worker)

The agent's written answers come from **GPT-OSS 20B** (`openai/gpt-oss-20b`,
an open-weight model under the Apache 2.0 licence) on Groq's free API. A
Cloudflare Worker sits in between, so the API key is never in the website's
code. Both services are free and need no credit card.

## 1. Get a free Groq API key
1. Sign up at https://console.groq.com.
2. Open **API Keys** → **Create API Key** and copy it (it starts with `gsk_`).

## 2. Create the Worker (in the browser, no installation needed)
1. Sign up at https://dash.cloudflare.com.
2. Go to **Workers & Pages** → **Create** → **Create Worker**, name it
   `aihikmat-agent` and click **Deploy**.
3. Click **Edit code**, replace everything with the contents of `worker.js`,
   then click **Deploy**.
4. Go to the Worker's **Settings** → **Variables and secrets** → **Add**:
   type **Secret**, name `GROQ_API_KEY`, value: your key. Save and deploy.
5. Copy the Worker's URL, e.g. `https://aihikmat-agent.<your-name>.workers.dev`.

(With the command line instead: `npx wrangler deploy` in this folder, then
`npx wrangler secret put GROQ_API_KEY`.)

## 3. Connect the website
Put the Worker URL into `serverUrl` in `js/agent/config.js`, then push:

```js
serverUrl: "https://aihikmat-agent.<your-name>.workers.dev",
```

## Checking it works
Run `python3 -m http.server 8000` in the site folder and open
http://localhost:8000/#ask. The status chip should say "Server AI".
Ask "What is the capital of Peru?" to try a general question.

## Notes
- Only `https://aihikmat.github.io` and `localhost:8000` may use the Worker.
  To add a domain, set `ALLOWED_ORIGINS` (comma-separated) in the Worker's
  variables. This stops other websites from using your key. It doesn't stop
  someone calling the Worker from a script, so the Worker also limits each
  visitor to 15 questions a minute and caps the length of each request.
- Groq's free tier has its own daily limit per model. When it's reached,
  visitors see "The free model is busy right now".
- To change the model, set a `MODEL` variable on the Worker. Groq retires
  models now and then; see https://console.groq.com/docs/deprecations.
- If Groq rejects the request with an error about `reasoning_effort`, add a
  `REASONING_EFFORT` variable with an empty value.
