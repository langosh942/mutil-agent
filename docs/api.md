# API Usage

Even before the orchestration engine is production-ready, it is useful to reason about the control plane and SDK surface area that clients will interact with. The proposed API is intentionally simple: sessions encapsulate the state of an active workflow, and messages capture exchanges between users and agents.

This document outlines the HTTP shapes, WebSocket stream, and Python SDK helpers that the platform intends to expose.

## Core Concepts

- **Session** – A state machine instance running a workflow (e.g., `research_write`). Sessions own the conversation transcript, task inputs, and final outputs.
- **Turn** – One iteration of agent invocation. Turns are emitted as events clients can observe in real time.
- **Artifact** – The data produced by agents (drafts, outlines, structured JSON). Artifacts are typed and versioned per workflow configuration.

## REST Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/v1/sessions` | Create a new workflow session for a specific task. |
| `GET` | `/v1/sessions/{session_id}` | Retrieve the latest state, including outputs and status. |
| `POST` | `/v1/sessions/{session_id}/messages` | Inject user input or control commands (pause/resume). |
| `GET` | `/v1/sessions/{session_id}/messages` | List the full conversation transcript. |
| `DELETE` | `/v1/sessions/{session_id}` | Cancel the session and release resources. |
| `GET` | `/v1/tools` | Enumerate registered tools and their capabilities. |

### Example: Start a Session

```bash
curl -X POST https://api.example.com/v1/sessions \
  -H "Authorization: Bearer $API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
        "workflow": "research_write",
        "inputs": {
          "topic": "State of the 2025 electric vehicle market"
        }
      }'
```

**Sample response**

```json
{
  "id": "sess_01HZXPNKSVF6A3A5X2M5C7BQ77",
  "workflow": "research_write",
  "status": "running",
  "created_at": "2024-10-17T08:41:12.145Z",
  "links": {
    "events": "wss://api.example.com/v1/sessions/sess_01HZXPNKSVF6A3A5X2M5C7BQ77/events"
  }
}
```

### Streaming Events Over WebSocket

Clients subscribe to turn-by-turn updates via WebSocket. Each payload is a JSON event with a `type` and `data` field.

```json
{
  "type": "turn.started",
  "data": {
    "turn": 3,
    "agent": "researcher",
    "inputs": {
      "topic": "State of the 2025 electric vehicle market"
    }
  }
}
```

Common event types:

- `session.started`
- `turn.started`
- `tool.called`
- `artifact.generated`
- `turn.completed`
- `session.completed`
- `session.failed`

## Python SDK Sketch

The repository does not yet ship a full SDK, but the example below illustrates the ergonomics we aim for. The client can be built on top of `httpx`.

```python
from typing import AsyncIterator

import json
import httpx

class MultiAgentClient:
    def __init__(self, base_url: str, api_key: str) -> None:
        self._client = httpx.AsyncClient(base_url=base_url, headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        })

    async def create_session(self, workflow: str, inputs: dict) -> dict:
        response = await self._client.post("/v1/sessions", json={
            "workflow": workflow,
            "inputs": inputs,
        })
        response.raise_for_status()
        return response.json()

    async def send_message(self, session_id: str, content: str) -> dict:
        response = await self._client.post(
            f"/v1/sessions/{session_id}/messages",
            json={"content": content},
        )
        response.raise_for_status()
        return response.json()

    async def stream_events(self, session_id: str) -> AsyncIterator[dict]:
        async with self._client.stream("GET", f"/v1/sessions/{session_id}/events") as events:
            async for line in events.aiter_lines():
                if not line:
                    continue
                yield json.loads(line)
```

The `examples/research_writer.py` script demonstrates how a LangGraph workflow can be triggered without the HTTP layer; once the backend server exists, the same orchestration logic can be wrapped by the API surface described above.

## Free Tier vs Production Concerns

- **Authentication:** On free-tier deployments, an API token generated via environment variables might suffice. Production deployments should integrate with OAuth, API key rotation, or workload identity solutions.
- **Rate limiting:** Impose per-session and per-organization quotas to avoid exhausting LLM credits. Free-tier defaults should be conservative (`1-2` concurrent sessions per user).
- **Observability:** Emit structured logs and traces for each turn. When running on managed infrastructure, hook into centralized logging stacks (Datadog, Grafana Loki) for compliance.
- **Evals & Safety:** Incorporate automated evaluation pipelines to guard against prompt injection or toxic outputs before exposing the API publicly.

## Next Steps

- Flesh out the actual FastAPI/GraphQL service leveraging the configuration contract outlined here.
- Generate client libraries (TypeScript, Go) using OpenAPI once the endpoints are finalized.
- Add webhook support so downstream systems can react to `session.completed` events without polling.
