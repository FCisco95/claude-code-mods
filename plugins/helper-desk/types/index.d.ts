export type Card = {
  id: string
  name: string
  type: string
  model: string
  status: 'running' | 'done' | 'failed'
  startedAt: number
  endedAt?: number
  tokens: number
  steps: number
  note: string
}

declare module 'claude-code' {
  interface PluginState {
    'helper-desk': {
      cards: Shaped<Card[]>
    }
  }
}
