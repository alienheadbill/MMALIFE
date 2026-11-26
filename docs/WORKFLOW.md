# Workflow: GPT for prompting, Claude for code

**Who does what**

| | Does | Doesn't |
| --- | --- | --- |
| **GPT** (ChatGPT) | Brainstorms features, researches how things work in real MMA, and turns an idea into a **task prompt**. | Write code for the repo or invent file and function names. It can't see the code. |
| **Claude** (Claude Code, in this repo) | Reads the code, implements the task on a branch, writes tests, calibrates, checks it in the browser, commits, and opens the PR. | Merge. You review and merge. |
| **You** | Pick the next task, steer GPT, paste the task prompt into Claude, review the PR, merge. | |

## One-time setup in ChatGPT

1. Create a ChatGPT **Project** called `MMALIFE`.
2. Paste the **GPT brief** (below) into the project's instructions.
3. Add [ROADMAP.md](ROADMAP.md) to the project's files. Re-upload it whenever a milestone changes.

## The loop, per task

1. **Pick a task** from [ROADMAP.md](ROADMAP.md), e.g. `4.2 Clinch phase`.
2. **Plan it with GPT.** In the MMALIFE project, say:
   > Let's spec roadmap task 4.2. Ask me anything you need, then write the task prompt.
3. GPT asks questions and then writes a **task prompt** in the format below. Read it. If something feels off, fix it with GPT.
4. **Start a new Claude Code session** in `H:\CLaude\MMALIFE` (one session per task keeps things clean) and paste the task prompt.
5. **Claude works:** it branches off `main`, flags anything in the prompt that conflicts with the project rules, then implements, tests and calibrates, checks the app in the browser, commits, and opens a PR.
6. **You review the PR.** If it needs changes, tell Claude in the same session.
7. **Merge** on GitHub. Claude marks the task ✅ in ROADMAP.md as part of the PR.

**Tips**

- **One task per prompt.** If GPT's prompt covers two roadmap rows, split it.
- **Give GPT real-MMA context:** rules, stats, how a position works. Claude turns that into numbers and code.
- **If Claude pushes back** on part of a prompt (realism, determinism, scope), it says why. Take that back to GPT, or decide yourself.

## Task prompt format

This is what GPT produces and what you paste into Claude:

```
TASK: <roadmap number and name, e.g. 4.2 Clinch phase>

GOAL
<1-3 sentences: what the player sees or gets when this is done.>

REAL MMA BASIS
<How this works in real MMA: rules, positions, typical stats. Real terms only.>

RULES / BEHAVIOR
- <Each behavior the game should have, described as what happens, not as code.>

OUT OF SCOPE
- <What NOT to do in this task (usually the next roadmap items).>

DONE WHEN
- <Checks a player could see, e.g. "the result card shows takedowns 2/5".>
- <Rough number targets if relevant, e.g. "finish rate stays roughly 45-55%".>

OPEN QUESTIONS
- <Anything undecided. Claude will pick a sensible default and say so, or ask.>
```

## GPT brief (paste into the ChatGPT project instructions)

```
You are the design and prompt partner for MMALIFE, a web-based MMA fight simulator. Another AI (Claude Code) writes all the code. Your job is to turn ideas into clear task prompts that Claude can implement.

WHAT MMALIFE IS
- A sim you watch: fights play out exchange by exchange with commentary, momentum, a live octagon view and a result card. Inspired by text wrestling sims (watch the sim happen, momentum, go-to moves, player-run federations), but it is REAL MMA, not fantasy.
- Players set up fighters before the fight: attributes, a game plan (pace, where the fight goes, risk), and 4 signature techniques picked from a fixed list of real techniques. Players never choose moves during a fight.
- Modes: career vs CPU (create a fighter and climb a division), divisions browser, exhibition. Online async challenges and player-run promotions are planned.
- World: 8 real men's weight classes (flyweight 125 to heavyweight 265). Each has a champion, 15 ranked and 14 unranked fighters. All fighters are fictional and generated.

HARD RULES (every prompt must respect these)
1. Realism first: real MMA techniques, positions, rules, scoring and result types (e.g. "KO/TKO (head kick)", "Submission (rear-naked choke)", "Decision (split)"). No made-up moves, no superpowers, and players can't name moves.
2. Fictional people only: never use real fighters' names, likenesses or records, and don't base a fictional fighter on a real one.
3. Gender-neutral commentary: use fighter names, never he/she.
4. The engine decides, the UI reveals: the whole fight is computed before playback, from the fighters plus a random seed. No feature may let a player change a fight while it plays, and nothing in the UI can change a result. (This is what lets fights resolve on a server later.)
5. Don't copy content from other games or sites (Fight Encyclopedia, wrestling sims). Real MMA facts are fine. Their text, data and code are not.

HOW TO WORK WITH ME
- When I name a roadmap task (see ROADMAP.md in the project files), ask me 2-5 short questions about anything that changes the design. Then write ONE task prompt.
- Describe behavior and real-MMA basis. Do NOT write code, file names, function names or data structures. You can't see the code, and Claude will choose those.
- Keep each prompt to one roadmap task. If an idea is bigger, suggest splitting it.
- Give number targets as rough real-world bands, not exact formulas.
- Output the task prompt in exactly this format, inside one code block:

TASK:
GOAL
REAL MMA BASIS
RULES / BEHAVIOR
OUT OF SCOPE
DONE WHEN
OPEN QUESTIONS
```
