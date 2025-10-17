# Configuration Guide

All runtime behavior for the sample platform is driven by two artifacts:

1. **Environment variables** loaded from `.env`.
2. **Structured agent configuration** stored in `config/agents.yaml`.

This document explains how to customize each of them so you can model your own multi-agent workflows.

## Environment Variables (`.env`)

The `.env.example` file enumerates the keys expected by the sample scripts and future backend services. Copy it to `.env` and fill in the values that apply to your environment.

| Variable | Description | Required? |
| --- | --- | --- |
| `OPENAI_API_KEY` | API key for OpenAI models (e.g., `gpt-4o-mini`). | Optional – only needed when using OpenAI. |
| `LANGSMITH_API_KEY` | Enables tracing, debugging, and evaluations with LangSmith. | Optional. |
| `LANGSMITH_PROJECT` | Name of the project under which traces are grouped. | Optional. |
| `TAVILY_API_KEY` | Unlocks the Tavily web-search tool. | Optional. |
| `REDIS_URL` | Sample cache/broker URL if you experiment with background tasks. | Optional. |

Additional provider-specific variables can be introduced as you add new tool integrations. When migrating to production, move these secrets into a secure store (AWS Secrets Manager, GCP Secret Manager, Vault, etc.).

## Agents Configuration (`config/agents.yaml`)

The YAML structure defines the agents, tools, workflows, and platform-level defaults. The sample file ships as `config/agents.example.yaml`; copy it to `config/agents.yaml` before running any scripts.

### Top-Level Keys

- `platform`: metadata about the deployment (name, environment, feature toggles).
- `llm`: shared model configuration used as defaults by every agent.
- `tools`: declarative description of callable tools and their credentials.
- `agents`: individual agent definitions (prompts, routing, tool access, handoffs).
- `workflows`: orchestrated sequences composed of agents.

### Sample Annotated Configuration

```yaml
platform:
  name: langgraph-multi-agent-template
  environment: development
  free_usage: true
  tracing: false

llm:
  provider: openai
  model: gpt-4o-mini
  temperature: 0.2
  max_tokens: 1024
  base_url: https://api.openai.com/v1
  fallback_model: gpt-4o-mini

tools:
  web_search:
    provider: tavily
    api_key: ${TAVILY_API_KEY}
  knowledge_base:
    provider: chroma
    collection: industry-reports
    persist_directory: ./data/chroma

agents:
  - id: researcher
    role: Market Research Specialist
    instructions: |
      Investigate the given topic using reputable web sources.
      Summarize key findings and note relevant statistics.
    tools:
      - web_search
      - knowledge_base
    output_schema:
      type: report_outline
      format: markdown
    handoff: writer

  - id: writer
    role: Content Strategist
    instructions: |
      Transform the research outline into a polished narrative.
      Cite data points and highlight strategic recommendations.
    tools: []
    output_schema:
      type: report
      format: markdown

workflows:
  research_write:
    summary: "Research and draft a two-page report."
    entrypoint: researcher
    completion_agent: writer
    inputs:
      - name: topic
        type: string
        description: Subject to investigate and write about.
    outputs:
      - name: report
        type: markdown
        description: Final draft ready for stakeholder review.
```

### Customization Tips

- **Model overrides:** Any agent can override the shared `llm` block by adding a nested `llm` section with its own `provider`, `model`, or sampling parameters.
- **Tool permissions:** Restrict which agents can call a tool by omitting it from their `tools` list.
- **Handoff routing:** Use the `handoff` field to specify which agent should receive control next. In more complex workflows, define `transitions` with conditional routing rules (see [Workflow Playbooks](./workflows.md)).
- **Secrets interpolation:** Values in `${VAR_NAME}` syntax are resolved against environment variables. Keep sensitive tokens out of version control.
- **Production toggles:** Flip `platform.environment` to `staging` or `production` and enable `tracing`, audit logging, or rate limiting flags as you harden the deployment.

## Validation Strategies

- **Static validation:** Add a CI step to load `agents.yaml` with `pyyaml` and validate against a Pydantic schema before deploying changes.
- **Runtime validation:** Incorporate a startup check that ensures every tool referenced by an agent is defined and all `${...}` placeholders resolve to real environment variables.

## Free Usage & Production Notes

- The default `free_usage: true` flag documents that sample settings are tuned for hobby tiers—lower concurrency limits, minimal tracing, and no persistence.
- For production, set `free_usage: false`, increase rate limits, swap to paid model tiers, and enable observability endpoints.
- Maintain separate configuration files per environment (e.g., `config/agents.production.yaml`) and promote them through GitOps or an artifacts registry.
