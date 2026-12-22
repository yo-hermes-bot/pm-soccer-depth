
## Replying to Human

I lose my concentration quickly. So instead of paragraphs, give me bullet points and make them very concise. Avoid Verbosity.

## Long Horizon Task

- Decide whether the task can be one off or a long horizon task, unless explicitly stated otherwise
- Store the plan within a detailed spec that goes into `spec/`
- Name spec as `xxx-<what-we-doing>.md` eg: `001-polymarket-clob-stream.md`
- Execute the spec plan section by section, why asking the human to review and commit
- The spec must have:
  - The overall task
  - The adjacent tasks
  - TODO list - commit reference post human commits (todo auto updates commit hash when asked to continue with next task)
    - Every task ends in a human verifiable state: a page, a route. no blind dependancy for later
    - Function before theme - wire data, route, behaviour first, add theme next - plain page better than broken page
    - Each new integration is a new step - debug one new dependency at a time - especially when too many new parts are involved
    - Each todo has a human reviewer criterion
  - Zero Code - only psuedo code
  - Any key constants or config values (colors, endpoints)
- Do not progress past a task without explicit permission from the human (this includes spec generation and saving too) - unless overriden with @exec_spec_push
- Only the Human can commit code - unless overriden with @exec_spec_push

# PLAN.md

you will never touch [PLAN.md](PLAN.md)

## GitHub

- Git: `GH_TOKEN=$(cat /run/secrets/github_pat) git -c credential.helper='!gh auth git-credential' ...`

## SubAgents
Use subagents whenever possible to reduce context usage by making subagent do targeted sub-tasks, and only providing relevant context for the task.

## ER Diagram
Review if the (ER Diagram)[docs/er-diagram.md] needs and update

## Commiting

When I am actively involved in the commit attribute me. 
By actively involved as in, when im asking specific short fixes. 
Long Horizon tasks do not include me.
Use.
```sh
# co authoring
Co-authored-by: maybeYonas <todarvinrio@gmail.com>
```
