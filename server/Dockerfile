# Optional server fallback for browsers without WebGPU.
# Deploy as a Docker Space on Hugging Face (free CPU tier). It serves an
# OpenAI-compatible API at /v1/chat/completions using llama.cpp.
FROM ghcr.io/ggml-org/llama.cpp:server

# Hugging Face Spaces expects port 7860
ENV LLAMA_ARG_HOST=0.0.0.0 \
    LLAMA_ARG_PORT=7860 \
    LLAMA_ARG_CTX_SIZE=4096 \
    LLAMA_ARG_N_PARALLEL=2

EXPOSE 7860
# Downloads the quantized open-source model from Hugging Face on first start.
CMD ["-hf", "Qwen/Qwen2.5-1.5B-Instruct-GGUF:Q4_K_M", "--threads", "2"]
