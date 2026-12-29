# Workflow: weekly newsletter (MCP + OpenAI)

**Trigger:** a weekly schedule.

**Goal:** email faculty a short, readable summary of every new resource added to the Teaching Hub that week, written by AI from the actual submissions.

```mermaid
flowchart LR
  T["Schedule trigger<br/>weekly"] --> AG["AI agent<br/>(OpenAI node)"]
  MCP["MCP tool:<br/>new resources since last run"] -. "tool call" .-> AG
  DB[("Reporting database")] --> MCP
  AG --> H["Format newsletter<br/>HTML email"]
  H --> M["Send email<br/>to faculty list"]
```

## Steps

1. **Schedule trigger** fires once a week.
2. **OpenAI node** receives a prompt along the lines of *"Summarise the new tools and user notes added to the AI Teaching Hub this week for busy faculty. Group by category and credit each contributor."*
3. **MCP** gives the model a tool to retrieve the week's new resources from the aggregated data, so the summary is grounded in real submissions instead of the model's general knowledge.
4. **Format.** The summary is turned into the newsletter email: highlights, then each new resource with its contributor credited and a link back to the Hub.
5. **Send** to the faculty distribution list.

Why MCP instead of pasting the data into the prompt: the model asks for exactly the records it needs, through a defined tool interface. The same tool can be reused by other AI workflows without rewriting queries.

> Reconstructed from the project owner's description of the production workflow ("weekly, through an MCP, into OpenAI as a node in n8n, a summary of all of the new data that created the email"). Prompt wording and formatting steps are illustrative.
