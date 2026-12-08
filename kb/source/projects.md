# Projects

## AI Inbox Triage and Drafting
Hikmat builds AI automation workflows in n8n and Zapier that read incoming email, classify and prioritise it, route it to the right place and draft replies. The workflows run in production for business customers, alongside an order-intake automation and a personal AI assistant.

## AI Code Review Bot (sample project)
A GitHub App that reviews pull requests, ranks findings by severity and learns from developer feedback. It uses FastAPI, a Redis queue and an LLM reviewer. On an evaluation set of seeded bugs it caught 78% of bugs at 1.2 false positives per 100 lines.

## Incident Response Copilot (sample project)
An AI agent that investigates injected production failures through Prometheus, Loki and Kubernetes MCP servers. It found the correct root cause in 31 of 40 chaos scenarios, with a median time of 74 seconds.

## Text-to-SQL Analyst (sample project)
An agent that turns plain-language questions into SQL, runs the query in a sandbox, charts the result and explains it. It reached 71% execution accuracy on a BIRD-style benchmark subset.

## This chatbot
The "Ask my Agent" chatbot on the website is itself a project: retrieval-augmented generation that runs entirely in the visitor's browser. It uses an open-source model through WebLLM and WebGPU, multilingual embeddings with Transformers.js, hybrid keyword and semantic search, and citations. Visitors can upload PDFs, images, Word documents and text files and ask questions about them; the files never leave their browser.
