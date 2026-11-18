import type { Intent } from './controller.ts'
import type { Results, Round } from './store.ts'

type Dir = 1 | -1

export type GameEvent =
    | { type: 'intent'; intent: Intent }
    | { type: 'start' }
    | { type: 'deal'; round: Round }
    | { type: 'shift'; col: number; to: number; dir: Dir }
    | { type: 'bump'; col: number; dir: Dir }
    | { type: 'cursor'; to: number; dir: Dir }
    | { type: 'cursorBump'; dir: Dir }
    | { type: 'jam'; unset: number[]; penalty: number }
    | { type: 'turn'; results: Results }
    | { type: 'reward'; results: Results }
    | { type: 'nav'; index: number; dir: Dir }
    | { type: 'navBump'; dir: Dir }
    | { type: 'purchase'; index: number; glyphs: string[] }
    | { type: 'denied'; index: number }
    | { type: 'extend'; length: number }
    | { type: 'shop'; open: boolean }
    | { type: 'pause' }
    | { type: 'resume' }
    | { type: 'mute'; muted: boolean }
    | { type: 'reset'; armed: boolean }

type Listener = (event: GameEvent) => void
const listeners = new Set<Listener>()

export const bus = {
    on: (listener: Listener) => {
        listeners.add(listener)
        return () => {
            listeners.delete(listener)
        }
    },
    emit: (event: GameEvent) => {
        for (const listener of listeners) listener(event)
    },
}
