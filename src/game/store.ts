import { observable } from '@legendapp/state'

import { COLORS, type ColorId, type Wallet } from './data.ts'
import type { Lock, Settlement } from './rules.ts'
import { loadMeta, saveMeta } from './save.ts'

export type Phase = 'boot' | 'dealing' | 'play' | 'paused' | 'turning' | 'results' | 'shop'

export type Round = Lock & {
    id: number
    offsets: number[]
    cursor: number
    start: number
    pausedAt: number | null
    paused: number
    penalty: number
    jams: number
}

export type Results = Settlement & { lock: number; glyph: string | null; record: boolean; jams: number }

export type Display = Wallet & { bits: number }

export const meta$ = observable(loadMeta())
meta$.onChange(({ value }) => saveMeta(value))

export const round$ = observable<Round | null>(null)

const snapshot = (): Display => {
    const meta = meta$.peek()
    return { bits: meta.bits, ...meta.colors }
}

export const ui$ = observable({
    phase: 'boot' as Phase,
    shop: 0,
    resetArmed: false,
    results: null as Results | null,
    /** Lagging currency readout, advanced by reward flyers. */
    display: snapshot(),
})

export const syncDisplay = () => ui$.display.set(snapshot())
export const addDisplay = (key: ColorId | 'bits', amount: number) => ui$.display[key].set((value) => value + amount)

export const setPhase = (phase: Phase) => ui$.phase.set(phase)

export const elapsed = (round: Round, now = performance.now()) =>
    round.start === 0 ? 0 : Math.max(0, (round.pausedAt ?? now) - round.start - round.paused + round.penalty)

export const walletOf = (display: Display): Wallet => Object.fromEntries(COLORS.map((color) => [color, display[color]])) as Wallet
