# Cache Clock

A Claude Code mod that shows when this chat's prompt cache goes cold, and can keep it warm.

![cache-clock](../../assets/cache-clock.png)

*The countdown sits above the prompt: green while the cache is warm, then amber and red as it runs out. Keep warm pings it to hold the cache.*

Returning to a chat after its cache has gone cold makes Claude reread and re-save the whole conversation at full price. On a long Opus chat that is the difference between roughly a dollar or more and a few cents. The timer is invisible, so this mod draws it above the prompt.

Inspired by Karan Binsal's "cache tax" mod. Credit and thanks to Karan Binsal for the idea.

## What it does

- **Countdown.** When Claude finishes a reply, a countdown above the prompt shows how long the cache stays warm. It restarts after every reply.
- **Lifetime from the API.** The length is read from the cache fields of Anthropic's own reply (`cache_creation.ephemeral_<n>m|h_input_tokens`), so it differs by itself between a Claude subscription (about 1 hour) and an API key (about 5 minutes). Nothing is hardcoded or configured. Until a reply shows a lifetime, no countdown is drawn.
- **Counted from the request.** The clock starts when the last request that used the cache started, not when the reply finished, so a long reply does not make the timer optimistic.
- **Keep warm.** The `Keep warm` button, or `/keep warm`, sends a small hidden message shortly before the cache runs out (the reply is not added to the chat). It reads the whole chat from cache, which refreshes the timer, and repeats each cycle. When you switch it on it asks how long to keep warm: 40 minutes (the default), 15, 60, or any number of minutes you type (at most 2 hours). It stops when you send your next message, when that time is up, or when you press `Stop` or type `/keep off`. With a 5-minute cache, 40 minutes of pings cost about as much as one cold re-cache, so going much longer usually costs more than it saves. It never pings while it is off, and never after the cache has already gone cold.

## Commands

- `/keep warm` asks how long and switches keep warm on; `/keep warm 25` or `/keep warm 1h` skips the question; `/keep off` switches it off.
- `/keep-warm` toggles it (and asks how long when switching on).
- The countdown shows whole minutes and redraws every 15 seconds until the last 2 minutes, then every second, and stops redrawing once the cache is cold.

## Notes

- Claude Code only. Written as a mod for the Claude Code interface.
- The countdown sits in the band above the prompt box.

## Install

```
/plugin install cache-clock --marketplace jenazu/claude-code-mods
```

Or copy `plugins/cache-clock` to `~/.claude/skills/cache-clock` (see the [repo README](../../README.md)).
