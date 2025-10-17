# Getting Started

This guide walks through the steps required to bootstrap a local development environment, connect to language model providers, and execute the example workflows bundled with this repository.

## Prerequisites

- **Python 3.10+** – LangGraph currently targets modern versions of Python with full typing support.
- **An LLM provider account** – OpenAI is used in the examples, but any LangChain-compatible API will work.
- **Optional tooling accounts** – If you intend to activate web search or retrieval tools, sign up for providers such as Tavily, SerpAPI, or a vector database vendor.
- **Git** – for cloning and keeping your configuration in sync with upstream changes.

## Setting Up the Environment

1. **Clone the repository and create an isolated virtual environment**
   ```bash
   git clone https://github.com/your-org/langgraph-multi-agent-template.git
   cd langgraph-multi-agent-template
   python -m venv .venv
   source .venv/bin/activate
   ```

2. **Install Python dependencies** used by the example clients and scripts
   ```bash
   pip install -r requirements.txt
   ```

3. **Copy and edit environment variables**
   ```bash
   cp .env.example .env
   ```
   Populate the `.env` file with the API keys for your chosen providers. Only populate the keys you plan to use; unused providers can remain blank.

4. **Provision an agent configuration file**
   ```bash
   cp config/agents.example.yaml config/agents.yaml
   ```
   The `config/agents.yaml` file controls the agents, tools, and workflows that the platform loads. See [Configuration Guide](./configuration.md) for details on each field.

5. **Run the demo client** to validate that everything is wired together
   ```bash
   python examples/research_writer.py
   ```
   The script prints progress logs and a final report produced by the collaborating researcher and writer agents.

## Optional Enhancements

- **VS Code / PyCharm configuration:** add the `.venv` interpreter to your IDE to get type completion and linting tuned to the installed dependencies.
- **Tracing with LangSmith:** set `LANGSMITH_API_KEY` and `LANGSMITH_PROJECT` in `.env` to collect traces for debugging or evaluation.
- **Local models:** swap `provider: openai` for a local server (e.g., `ollama`, `lmstudio`). Update `llm.base_url` accordingly in `agents.yaml`.

## Free Usage Assumptions

The default settings assume you are experimenting on free or low-cost tiers of provider APIs. Expect limited concurrency and rate caps. For longer workloads, raise the throttling parameters in your configuration or upgrade to a paid plan.

## What to Do Next

- Tweak the prompts, tools, or workflow transitions in `config/agents.yaml` and rerun the demo.
- Explore the [API Usage](./api.md) reference to integrate the orchestration layer into another service.
- Review the [Workflow Playbooks](./workflows.md) for inspiration on domain-specific automations.
