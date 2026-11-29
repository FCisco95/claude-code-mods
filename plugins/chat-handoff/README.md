# Chat Handoff

A Claude Code mod that moves a long chat into a fresh one without losing context.

![chat-handoff](../../assets/chat-handoff.png)

*The handoff band appears when the handoff is written. Copy it or dismiss it. (The screenshot is from the original mod, which also had a `Start fresh chat` button.)*

Long chats rot: the fuller the context window, the more details Claude misses. Compacting loses detail through summarizing, and a cold prompt cache makes every new message cost more. Handoff writes a detailed handoff prompt for a fresh chat. You copy it and paste it into a new session yourself.

## Triggers

- **250,000 tokens.** Offers a `Write handoff` button; nothing is written or spent until you press it. The size is the one Cache Clock already tracks: the prompt tokens the next request re-sends (input + cache read + cache write + output of the last main-thread reply). If Cache Clock has no figure yet, it falls back to the status line's context figure (`$.session.usage()`). It checks every 3 seconds while no turn is running.
- **Cold cache.** Reads Cache Clock's own state (`lastRequestAt` and `ttlMs`, shared through `$.state`): the cache is cold when the last request is older than the lifetime Cache Clock read from the API. It needs Cache Clock loaded, and only fires above 50,000 tokens, since a cold cache on a small chat costs next to nothing. One cold spell offers once: a `Write handoff` button appears and nothing is spent until you press it, because writing the handoff re-caches the whole chat. Sending a new message dismisses the offer.
- **`/handover`.** Writes it now. `/handover copy` and `/handover show` do the rest from the keyboard. The mod also tries to register `/handoff`; if another plugin already owns that name, only `/handover` answers.

## What it writes

One plain-text markdown prompt with:

- how to use it, then Goal, Context, Decisions and rules, Progress (done / in progress / not started), What was tried and failed, Current state, Next steps, Open questions: written by Claude over the whole chat (a fork of the chat, so the cached prefix is reused where it is still warm).
- the working tree: branch, uncommitted changes, recent commits.
- appendices read straight from the transcript, not from memory: files created or changed, files read, skills and slash commands, tools and subagents, links and searches. Shell commands are left out on purpose, since they are where tokens and passwords get typed.
- a `Secrets needed` section that names each credential the work needs (never its value), and tells the new session to ask you to set it as an environment variable or in a git-ignored `.env` file, not to paste it into the chat.

It is also saved to `~/.claude/handoffs/<date>-<session>.md`, so you can send the file to a teammate, or paste the text from `/handoff show`.

## Secrets

Three layers keep tokens and passwords out of the handoff: shell commands are not listed, Claude is told never to write a secret value, and a last pass (`hooks/redact.ts`) replaces anything that looks like a secret with `<REDACTED>`: Authorization headers, `password=`/`token=`/`api_key:` values, `--password` flags, credentials in URLs, private key blocks, JWTs and well-known key shapes (`sk-`, `ghp_`, `github_pat_`, `AKIA`, `AIza`, `xox?-`, ...). Pattern matching cannot catch every secret: read the handoff before you send it to anyone.

## The button

A band above the prompt shows `Copy` and `×`. This copy has no `Start fresh chat`: it never runs `/clear` or sends a prompt for you, so nothing in the current chat is closed by a click. Copy the handoff, open a new session, and paste it.

## Assumptions

- The 250k figure is unreachable on a model whose window is smaller than that, because auto-compact comes first.
- Writing the prompt costs one request over the chat: cheap while the cache is warm, one full re-cache when the cache is cold. That is why every trigger only offers it.
- Claude Code only. Depends on the `cache-clock` mod for the cold-cache trigger.

## Install

```
/plugin install chat-handoff --marketplace jenazu/claude-code-mods
```

Or copy `plugins/chat-handoff` to `~/.claude/skills/chat-handoff` (see the [repo README](../../README.md)).

Needs `cache-clock` for the cold-cache trigger.
