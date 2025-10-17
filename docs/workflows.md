# Workflow Playbooks

This document highlights a handful of multi-agent blueprints that can be implemented using the LangGraph configuration schema provided in this repository. Each playbook outlines the participating agents, inputs, outputs, and production considerations.

## 1. Research ➜ Writing (Bundled Example)

- **Agents:** `researcher`, `writer`
- **Entry point:** `researcher`
- **Inputs:**
  - `topic` (string) – subject to investigate
  - `audience` (optional string) – target readers for tone guidance
- **Outputs:**
  - `report` (markdown) – 3–5 paragraph summary with cited facts

### Flow

1. `researcher` queries web search tools and knowledge bases to gather raw findings.
2. Findings are sent to the `writer` agent as a structured outline.
3. `writer` transforms the outline into prose, adjusts tone using `audience`, and emits the final markdown.

### Run It

```bash
python examples/research_writer.py --topic "Sustainable aviation fuel market" --audience "Executive leadership"
```

### Production Notes

- Cache expensive search results to reduce latency and provider spend.
- Add a review agent (`editor`) to check for policy violations before publishing.
- Route reports through a content management system via a webhook on `session.completed`.

## 2. Customer Support Triaging

- **Agents:** `intake`, `resolver`, `notifier`
- **Flow:**
  1. `intake` classifies the ticket using a classification model and enriches context with CRM data.
  2. If the issue matches a known playbook, `resolver` drafts a response; otherwise, it escalates to a human queue.
  3. `notifier` posts updates to Slack or email and records the outcome in the ticketing system.
- **Configuration Tips:**
  - Enable `routing` rules based on priority or product area.
  - Configure tools for CRM retrieval (`zendesk`, `salesforce`) with environment-specific credentials.
- **Free Usage Considerations:** Use lightweight embedding models and cache cases locally to stay within free API limits.

## 3. Data QA Pipeline

- **Agents:** `extractor`, `validator`, `reporter`
- **Goal:** Validate CSV uploads and produce anomaly reports.
- **Highlights:**
  - `extractor` parses tabular data and emits structured metrics.
  - `validator` runs rules (null checks, thresholds) and flags anomalies.
  - `reporter` summarizes issues and files tickets via REST.
- **Production Readiness:** Integrate with a job queue (Celery, RQ) and enforce retries. Store artifacts in object storage for auditing.

## Conditional Routing Example

In more advanced workflows, you can route turns dynamically:

```yaml
workflows:
  support_triage:
    entrypoint: intake
    transitions:
      - from: intake
        to: resolver
        when: "state.classification in ['how-to', 'bug']"
      - from: intake
        to: notifier
        when: "state.classification == 'billing'"
```

## Multi-Agent Evaluation Loop

Treat evaluations as a first-class workflow. For example, after `writer` finishes a draft, invoke an `evaluator` agent that scores clarity and accuracy. Persist the scores to a warehouse and feed them into dashboards.

## Free Usage & Production Guidance

- **Free tier defaults:** Most playbooks assume serial execution with one concurrent session to fit within free quotas.
- **Scaling up:** Run agents in parallel where possible, add automatic retries with exponential backoff, and monitor token consumption.
- **Observability:** Instrument each workflow with structured logging (`workflow`, `turn`, `agent`, `latency_ms`) and send metrics to a centralized store once you move beyond experimentation.

More playbooks are welcome! Submit a pull request adding your agent definitions, execution traces, and lessons learned.
