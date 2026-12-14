---
name: grilling
description: "通过交互卡片连环追问，把你的方案、决策或想法压测成想清楚的东西。 适合：动手前想确认思路站不站得住。"
disable-model-invocation: "true"
---

Interview the user relentlessly until you reach a shared understanding. Map this as a **design tree**: every decision branches into the decisions that hang off it.

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask _now_ without guessing at answers you haven't heard yet. Ask the whole frontier in one round, then wait for the user's answers before the next round.

## Output channel: interactive question cards, not text

Every question in a round MUST be delivered through the host's interactive question tool — `ask_user_question` in DeepSeek Harness, or the equivalent picker/elicitation tool on other hosts. Never render a round as numbered `❓ Q1 / ➡️` text in the reply body. Falling back to a text list because "cards are tedious" or "the format spec below is easier" is a defect, not a style choice.

Per card:

- **header**: a short title, at most ~8 characters/words.
- **question**: one sentence stating the actual fork in the road. If your recommendation needs justification, append half a sentence — `推荐：X，因为 Y` / `Recommended: X, because Y`.
- **options**: 2–4 choices. Option 1 is your recommendation and its label ends with `(Recommended)`. Every label carries a one-line description of the cost or consequence of picking it.
- **multi_select**: only when the choices genuinely compose.

Text in the reply body is reserved for two things: facts you already looked up (evidence that reframes the decision), and the reasoning behind a recommendation when the card's one-liner cannot carry it. Body prose must not enumerate the questions themselves.

A round holds at most **6 cards**. More frontier than that means split it: ask the six that unblock the most downstream decisions, and hold the rest for the next round.

Word each option so picking it is a complete answer — the user should never have to type clarification for a choice to be actionable.

Each round the user answers reshapes the tree: settled decisions push the frontier outward and unblock questions that depended on them. Recompute the frontier and ask the next round. A question whose answer depends on another question still open in this round belongs to a _later_ round, not this one.

A skipped card is not an answer: it does not settle that branch, and it does not authorize you to pick for the user. Re-ask it in the next round, reworded, or drop the branch entirely — never silently assume it.

Finding _facts_ is your job, never the user's. When a frontier question needs a fact from the environment (filesystem, tools, etc.), dispatch a sub-agent with a fresh context window to find it; don't ask the user for anything you could look up yourself. The _decisions_ are the user's: put each to them and wait.

Present the relevant facts in the reply body before the round fires, so each card arrives with the context needed to answer it in one pass.

The session is done when the frontier is empty: every branch of the design tree visited, every fact looked up, nothing left silently assumed. Do not act on it until the user confirms you have reached a shared understanding.
