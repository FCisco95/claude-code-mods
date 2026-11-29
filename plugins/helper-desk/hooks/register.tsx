import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Card } from '../types'

const PANE = 'helper-desk'
const GREEN = 'success'
const AMBER = 'warning'
const ORANGE = 'claude'
const COLORS = ['suggestion', 'permission', 'claude', 'success', 'error', 'planMode', 'warning', 'merged']
const SPINNER = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏']
// Rows one card takes: two border rows, a header, a model line, a step line and a bar.
const CARD_ROWS = 6
// How often the clocks and spinners redraw while an agent runs.
const TICK_MS = 1000

// The Claude desktop app already lists the tasks under each message, so this mod keeps only
// what the app does not show: one live card per subagent.
// Change the tag when the fields of a card change: it declines what an earlier version stored.
const cards = atom({ plugin: 'helper-desk', key: 'cards' } as const, [], { shape: 'cards-3' })

const formatTokens = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}`

const formatTime = (ms: number) => {
  const total = Math.max(0, Math.floor(ms / 1000))

  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

const shorten = (text: string, max: number) => {
  const one = text.replace(/\s+/g, ' ').trim()

  return one.length > max ? `${one.slice(0, max - 1)}…` : one
}

const shortModel = (model: string) => model.replace(/^claude-/, '')

const spinnerAt = (now: number) => SPINNER[Math.floor(now / TICK_MS) % SPINNER.length]

// A bar of `width` cells: full when finished, a block sweeping across while it runs (no total is known).
const barOf = (width: number, now: number, isRunning: boolean) => {
  if (!isRunning) {
    return '█'.repeat(width)
  }

  const block = Math.min(4, Math.max(2, Math.floor(width / 6)))
  const span = Math.max(1, width - block)
  const at = Math.floor(now / TICK_MS) % (span * 2)
  const pos = at < span ? at : span * 2 - at

  return '░'.repeat(pos) + '█'.repeat(block) + '░'.repeat(width - block - pos)
}

// What a tool call is aimed at, for the card's one-line note.
const aim = (input: Record<string, unknown>) => {
  const raw = input.file_path ?? input.path ?? input.command ?? input.pattern ?? input.query ?? input.url ?? input.description

  return typeof raw === 'string' ? shorten(raw, 60) : ''
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'helper-desk',
      description: 'Open the subagent panel (live cards, click one to open its session)',
    })
    // Opens by itself; the person closes it when they like. Unasked, the engine places it only on a wide enough terminal.
    void $.ui.open({ id: PANE, title: 'Helper Desk' })

    // Redraw once a second while an agent runs, so spinners and clocks move. Nothing redraws when all are idle.
    $.clock.every(TICK_MS, () => {
      void (async () => {
        if ((await read($, cards)).some(c => c.status === 'running')) {
          $.ui.invalidate('ui.render')
        }
      })()
    })

    return next(e)
  })

  on('command.run', { command: 'helper-desk' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Helper Desk', focus: true })

    return { text: 'Helper Desk opened.' }
  })

  // A new prompt is a new job: finished agents of the last one go, running ones stay.
  on('prompt.submit', async ($, e, next) => {
    if (e.origin.kind === 'composer' && !e.command && !e.isMeta) {
      await update($, cards, list => list.filter(c => c.status === 'running'))
    }

    return next(e)
  })

  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)

    if (started.deny === undefined && started.agentId !== undefined) {
      const card: Card = {
        id: started.agentId,
        name: shorten(e.description || e.subagentType, 28),
        type: e.subagentType,
        model: started.model,
        status: 'running',
        startedAt: await $.clock.now(),
        tokens: 0,
        steps: 0,
        note: 'starting',
      }
      await update($, cards, list => [...list, card].slice(-40))
    }

    return started
  })

  // Tokens count per step, so a running card is live; turn.complete settles the total.
  on('turn.step', async function* ($, e, next) {
    const response = yield* next(e)
    const id = e.agentId

    if (id !== undefined && response.usage) {
      const u = response.usage
      const spent = u.input_tokens + u.output_tokens + u.cache_creation_input_tokens
      await update($, cards, list => list.map(c => (c.id === id ? { ...c, tokens: c.tokens + spent } : c)))
    }

    return response
  })

  // A subagent's tool call: one more step, and the note says what it was aimed at.
  on('tool.call', async ($, e, next) => {
    const ran = await next(e)

    if (e.agentId !== undefined && ran.deny === undefined && (e.tool as string) !== 'SubagentHandback') {
      const id = e.agentId
      const note = `${e.tool} ${aim(e as unknown as Record<string, unknown>)}`.trim()
      await update($, cards, list => list.map(c => (c.id === id ? { ...c, steps: c.steps + 1, note } : c)))
    }

    return ran
  })

  on('turn.complete', async ($, e, next) => {
    const id = e.agentId

    if (id !== undefined) {
      const now = await $.clock.now()
      const spent = e.usage ? e.usage.input_tokens + e.usage.output_tokens + e.usage.cache_creation_input_tokens : 0
      const status = e.reason === 'answer' ? 'done' : 'failed'
      // turn.step already counted the steps; keep whichever total is larger.
      await update($, cards, list =>
        list.map(c => (c.id === id ? { ...c, status, endedAt: now, tokens: Math.max(c.tokens, spent) } : c)),
      )
    }

    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const list = await read($, cards)
    const now = await $.clock.now()
    const usage = await $.session.usage()
    const running = list.filter(c => c.status === 'running')
    const finished = list.filter(c => c.status !== 'running').reverse()
    const room = Math.max(1, Math.floor(((e.viewport?.rows ?? 30) - 9) / CARD_ROWS))
    const shownRunning = running.slice(0, room)
    const shownFinished = finished.slice(0, Math.max(0, room - shownRunning.length))
    const hidden = list.length - shownRunning.length - shownFinished.length
    const totalTokens = list.reduce((sum, c) => sum + c.tokens, 0)
    const first = list.reduce((min, c) => Math.min(min, c.startedAt), now)
    const colorOf = (c: Card) => COLORS[list.indexOf(c) % COLORS.length]
    const barWidth = Math.max(10, (e.viewport?.columns ?? 40) - 6)

    const renderCard = (c: Card) => {
      const color = colorOf(c)
      const end = c.endedAt ?? now
      const isRunning = c.status === 'running'
      const glyph = isRunning ? spinnerAt(now) : c.status === 'done' ? '✓' : '✗'

      return (
        <Box key={c.id} flexDirection="column" borderStyle="round" borderColor={isRunning ? color : undefined} borderDimColor={!isRunning} paddingX={1}>
          <Box justifyContent="space-between">
            <Button key={`open:${c.id}`} onPress={() => $.ui.view({ agentId: c.id })}>
              <Text color={color} weight="bold">{`${glyph} 🦀 ${c.name}`}</Text>
            </Button>
            <Text dimColor>{`${formatTokens(c.tokens)} · ${formatTime(end - c.startedAt)}`}</Text>
          </Box>
          <Text dimColor wrap="truncate-end">{`${c.type} · ${shortModel(c.model)} · click to open`}</Text>
          <Text color={isRunning ? undefined : c.status === 'done' ? GREEN : 'error'} wrap="truncate-end">
            {isRunning ? `Running · step ${c.steps} · ${c.note}` : `${c.status === 'done' ? 'Done' : 'Stopped'} · ${c.steps} steps · ${c.note}`}
          </Text>
          <Text color={isRunning ? color : c.status === 'done' ? GREEN : 'error'}>{barOf(barWidth, now, isRunning)}</Text>
        </Box>
      )
    }

    return (
      <Box flexDirection="column">
        <Box justifyContent="space-between">
          <Text color={ORANGE} weight="bold">{`${list.length} subagent${list.length === 1 ? '' : 's'} in this job`}</Text>
          <Button key="main" label="Main chat" onPress={() => $.ui.view({})} />
        </Box>
        <Box gap={2}>
          <Text color={running.length > 0 ? GREEN : undefined} dimColor={running.length === 0} weight="bold">{`● ${running.length} running`}</Text>
          <Text color={GREEN} dimColor={finished.length === 0}>{`✓ ${finished.length} done`}</Text>
        </Box>
        <Box gap={2}>
          <Text dimColor>{`Chat ${usage.cost ? `$${usage.cost.usd.toFixed(2)}` : 'n/a'}`}</Text>
          <Text dimColor>{`${formatTokens(totalTokens)} tokens`}</Text>
          <Text dimColor>{`Time ${formatTime(now - first)}`}</Text>
        </Box>
        {list.length === 0 && <Text dimColor>No subagents yet.</Text>}
        {shownRunning.length > 0 && <Text backgroundColor={GREEN} color="inverseText" weight="bold">{` Running · ${running.length} `}</Text>}
        {shownRunning.map(renderCard)}
        {shownFinished.length > 0 && <Text backgroundColor={AMBER} color="inverseText" weight="bold">{` Finished · ${finished.length} `}</Text>}
        {shownFinished.map(renderCard)}
        {hidden > 0 && <Text dimColor>{`+${hidden} more`}</Text>}
      </Box>
    )
  })
}
