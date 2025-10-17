"""Example workflow that wires three LangGraph agents together.

The script reads configuration from ``config/agents.yaml`` (or the bundled
``config/agents.example.yaml`` fallback), spins up a mini state machine with
``researcher`` → ``writer`` → ``editor`` agents, and prints the resulting
artifacts. It is designed purely for illustration and mirrors the configuration
schema documented under ``/docs``.

Usage
------

.. code-block:: bash

   python examples/research_writer.py --topic "AI-driven supply chain trends" --audience "Operations leadership"

Set ``OPENAI_API_KEY`` (and other provider keys) to let the agents call real
models. Without keys the script emits deterministic stub outputs so that the
end-to-end orchestration can still be inspected locally.
"""

from __future__ import annotations

import argparse
import os
from pathlib import Path
from typing import Dict, Optional, TypedDict

from dotenv import load_dotenv
import yaml

try:
    from langchain_core.messages import HumanMessage, SystemMessage
    from langchain_openai import ChatOpenAI
    from langgraph.graph import END, START, StateGraph
except ImportError as exc:  # pragma: no cover - import hints for docs-only repo
    raise SystemExit(
        "LangGraph and LangChain dependencies are required for the examples. "
        "Install them with `pip install -r requirements.txt`."
    ) from exc


class AgentState(TypedDict, total=False):
    """State shared between agents in the research → writing workflow."""

    topic: str
    audience: Optional[str]
    outline: str
    draft: str
    review_notes: str


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run the research → writing workflow")
    parser.add_argument("--topic", required=True, help="Topic the agents should cover")
    parser.add_argument(
        "--audience",
        required=False,
        help="Optional audience persona to steer tone and recommendations",
    )
    parser.add_argument(
        "--config",
        default="config/agents.yaml",
        help="Path to the agents configuration file",
    )
    return parser.parse_args()


def load_configuration(path: str) -> Dict:
    config_path = Path(path)
    if not config_path.exists():
        fallback = Path("config/agents.yaml")
        if config_path != fallback and fallback.exists():
            config_path = fallback
        else:
            config_path = Path("config/agents.example.yaml")
            print(
                "[setup] Using config/agents.example.yaml because no custom configuration was found."
            )
    with config_path.open("r", encoding="utf-8") as handle:
        data = yaml.safe_load(handle)
    if not data:
        raise ValueError(f"Configuration file {config_path} is empty or invalid")
    return data


def resolve_agent_configs(config: Dict) -> Dict[str, Dict]:
    agents = config.get("agents", [])
    lookup = {agent["id"]: agent for agent in agents}
    required = {"researcher", "writer", "editor"}
    missing = required - lookup.keys()
    if missing:
        raise KeyError(
            "Configuration missing required agent definitions: " + ", ".join(sorted(missing))
        )
    return lookup


def build_llm(base_llm_config: Dict, agent_config: Dict) -> Optional[ChatOpenAI]:
    """Create a ChatOpenAI client for the agent or return None if no key is set."""

    if not os.getenv("OPENAI_API_KEY"):
        return None

    agent_llm = agent_config.get("llm", {})
    model = agent_llm.get("model") or base_llm_config.get("model", "gpt-4o-mini")
    temperature = agent_llm.get("temperature", base_llm_config.get("temperature", 0.2))
    max_tokens = agent_llm.get("max_tokens", base_llm_config.get("max_tokens", 1024))
    request_timeout = agent_llm.get("request_timeout", base_llm_config.get("request_timeout", 60))
    api_base = agent_llm.get("base_url", base_llm_config.get("base_url"))

    client = ChatOpenAI(
        model=model,
        temperature=temperature,
        max_tokens=max_tokens,
        timeout=request_timeout,
    )
    if api_base:
        client = client.bind(openai_api_base=api_base)
    return client


def make_agent_node(agent_id: str, agent_config: Dict, llm: Optional[ChatOpenAI], output_key: str):
    instructions = agent_config.get("instructions", "You are a helpful assistant.")

    def node(state: AgentState) -> AgentState:
        topic = state.get("topic", "")
        audience = state.get("audience") or "General business reader"
        outline = state.get("outline")
        draft = state.get("draft")

        user_lines = [f"Topic: {topic}"]
        if audience:
            user_lines.append(f"Audience: {audience}")
        if outline and agent_id != "researcher":
            user_lines.append("Outline so far:\n" + outline)
        if draft and agent_id == "editor":
            user_lines.append("Draft under review:\n" + draft)

        user_prompt = "\n\n".join(user_lines)

        if llm is None:
            content = generate_stub_output(agent_id, topic, audience, outline, draft)
        else:
            messages = [SystemMessage(content=instructions), HumanMessage(content=user_prompt)]
            response = llm.invoke(messages)
            content = response.content if hasattr(response, "content") else str(response)

        print(f"[{agent_id}] completed.\n{content}\n")
        return {output_key: content}

    return node


def generate_stub_output(
    agent_id: str,
    topic: str,
    audience: str,
    outline: Optional[str],
    draft: Optional[str],
) -> str:
    if agent_id == "researcher":
        return (
            f"## Outline for {topic}\n\n"
            f"- Market overview tailored for {audience}.\n"
            "- Key statistics pulled from public reports.\n"
            "- Opportunities, risks, and next steps."
        )
    if agent_id == "writer":
        outline_summary = outline or "the researcher's findings"
        return (
            f"### Draft Report on {topic}\n\n"
            f"This draft synthesizes {outline_summary.lower()} for {audience}.\n"
            "It highlights major trends, actionable recommendations, and cites data inline."
        )
    if agent_id == "editor":
        return (
            "### Review Notes\n\n"
            "- ✅ Structure is clear and actionable.\n"
            "- 🔍 Verify statistics before publishing.\n"
            "- ✅ Tone aligns with the requested audience."
        )
    return "Agent completed without additional output."


def build_graph(config: Dict) -> StateGraph:
    agent_lookup = resolve_agent_configs(config)
    base_llm_config = config.get("llm", {})

    researcher_llm = build_llm(base_llm_config, agent_lookup["researcher"])
    writer_llm = build_llm(base_llm_config, agent_lookup["writer"])
    editor_llm = build_llm(base_llm_config, agent_lookup["editor"])

    graph = StateGraph(AgentState)
    graph.add_node("researcher", make_agent_node("researcher", agent_lookup["researcher"], researcher_llm, "outline"))
    graph.add_node("writer", make_agent_node("writer", agent_lookup["writer"], writer_llm, "draft"))
    graph.add_node("editor", make_agent_node("editor", agent_lookup["editor"], editor_llm, "review_notes"))

    graph.add_edge(START, "researcher")
    graph.add_edge("researcher", "writer")
    graph.add_edge("writer", "editor")
    graph.add_edge("editor", END)

    return graph


def main() -> None:
    load_dotenv()
    args = parse_args()
    config = load_configuration(args.config)

    workflow = config.get("workflows", {}).get("research_write")
    if not workflow:
        raise KeyError(
            "Workflow 'research_write' is missing. Ensure your configuration extends the sample schema."
        )

    state: AgentState = {
        "topic": args.topic,
        "audience": args.audience,
    }

    if os.getenv("FREE_TIER", "true").lower() == "true":
        print(
            "[info] Running in FREE_TIER mode. Outputs may be truncated and certain tools disabled."
        )

    graph = build_graph(config)
    compiled = graph.compile()
    result = compiled.invoke(state)

    print("=== Final Artifacts ===")
    for key, value in result.items():
        print(f"\n## {key}\n{value}\n")


if __name__ == "__main__":
    main()
