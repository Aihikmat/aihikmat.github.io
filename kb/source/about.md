<!-- Knowledge base for "Ask my Agent". Edit these files, then run: python3 scripts/build_kb.py -->
# About Hikmat

## Who is Hikmat
Hikmat Razaghi is an AI engineer based in Vienna, Austria. He builds LLM applications, generative AI products and AI agents, together with the infrastructure they need to be trusted: retrieval, tool integrations through the Model Context Protocol (MCP), evaluation suites, tracing and deployment.

## Background
Before focusing on agents, Hikmat served computer-vision and language models in production behind FastAPI services, with Streamlit and Gradio front ends. He grew up between cultures and is Central Asian. He enjoys translating between business and engineering.

## The name and the design of the website
حکمت (Hikmat) means wisdom. The patterns on the website come from the tilework of Samarkand and Bukhara and from Hazaragi embroidery. All patterns are generated as SVG in code, and the neural network in the header is drawn on the same girih geometry.

## How Hikmat works
Hikmat writes the evaluation set before tuning a prompt. Every project has labelled test cases, task-level metrics and a regression check in CI, so a change to a model or prompt cannot silently make results worse. He builds in five steps: define success, ground the model with retrieval, let agents act through tools, measure, then ship and observe.
