# Optional local-only AI

`--modules ai` adds a real Ollama-compatible local chat adapter, scoped UI and durable resource quota receipts. It is off by default. Generation, status reads, and default use do not install any model, sign in, pull model weights, call a cloud service, or incur API charges.

## Explicit local setup

You control the local model server and must disable cloud features before enabling this integration. Follow Ollama's [local FAQ](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features): run the local service with `OLLAMA_NO_CLOUD=1` (or its local-only server configuration), restart it and verify its cloud-disabled log. Keep the server bound to loopback; do not expose it to the network. Choose a local GGUF model that you have already installed and that fits your hardware. Obtain its exact name and 64-character digest from the local [tags API](https://docs.ollama.com/api/tags). No model pull or remote alias is performed by the starter.

Configure the local Worker bindings:

- `FULL_SAAS_AI_MODE=ollama-local`
- `FULL_SAAS_AI_LOCAL_ONLY_CONFIRMED=1` (only after verifying the actual local service cloud setting)
- `FULL_SAAS_AI_MODEL` (exact installed tag, no cloud names or remote host aliases)
- `FULL_SAAS_AI_MODEL_DIGEST` (exact lowercase hex digest)

Only `http://127.0.0.1:11434` is contacted, with redirects prohibited. Before each explicit inference the adapter checks the installed model tag, pinned digest, positive size and local GGUF format; it cannot independently attest the host's cloud configuration, which is why local-only operation is an explicit prerequisite. Do not connect a proxy to a hosted API or use a cloud model.

## Behavior

The user explicitly submits one plain-text prompt from the verified local workspace. Only that prompt is sent; no automatic retrieval, history, memory, workspace data, tools, or external function calls. The request is nonstreaming with 1024 input characters, 2048 context tokens and at most 256 generated tokens requested. The API validates reported token counts and bounds response size and timeout. Answers render as plain text, not executed instructions. The model itself is not guaranteed to be accurate.

D1 reserves an attempt atomically under the exact verified active session before any inference/provider preflight; limits are one attempt/account/minute, five/account/day, twenty/day globally, one current global inference, conservative 120-second lease/cooldown for failed or interrupted runs, and 1000 retained metadata receipts. A request may consume quota even when a provider fails. The app rechecks the exact session before returning output. It stores only run ID, owner, timestamps, state and successful token counts, never actual prompts or responses. There is no automatic retry or cloud fallback.

Primary refs: [chat API](https://docs.ollama.com/api/chat), [runtime options](https://docs.ollama.com/modelfile), [local-only operation](https://docs.ollama.com/faq), [model tags](https://docs.ollama.com/api/tags). Tests use isolated synthetic D1 and a deterministic HTTP transport; no real model or external account was invoked.
