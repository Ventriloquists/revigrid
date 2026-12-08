import { observable } from '@legendapp/state'

import { COLORS, type ColorId, type GlyphSet, type Wallet } from './data.ts'
import type { Lock, Settlement } from './rules.ts'
import { flushMeta, loadMeta, saveMeta } from './save.ts'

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

export const meta$ = observable(await loadMeta())
meta$.onChange(({ value }) => saveMeta(value))
addEventListener('pagehide', flushMeta)
document.addEventListener('visibilitychange', () => document.hidden && flushMeta())

const gildedOverrides$ = observable<Record<string, boolean | null>>({})
export const isGilded = (set: GlyphSet) => {
    const override = gildedOverrides$[set.id]!.get()
    if (override != null) return override
    const matched = meta$.matched.get()
    return set.glyphs.every((glyph) => matched.includes(glyph))
}
export const setGilded = (set: GlyphSet, value: boolean | null) => {
    if (value !== null && typeof value !== 'boolean') throw new TypeError('Expected true, false, or null for gilded status')
    gildedOverrides$[set.id]!.set(value)
}

export const round$ = observable<Round | null>(null)
export const externalRoundEdit$ = observable(0)

/**
 * Rewards already credited to `meta$` but still travelling to the HUD. The readout is always
 * `meta − inflight`, so syncing mid-flight can't overshoot. `epoch` voids flyers from before a wipe.
 */
const inflight = { epoch: 0, amounts: { bits: 0, rose: 0, mint: 0, sky: 0, amber: 0 } as Display }

const snapshot = (): Display => {
    const meta = meta$.peek()
    const { amounts } = inflight
    return {
        bits: Math.max(0, meta.bits - amounts.bits),
        ...(Object.fromEntries(COLORS.map((color) => [color, Math.max(0, meta.colors[color] - amounts[color])])) as Wallet),
    }
}

export const ui$ = observable({
    phase: 'boot' as Phase,
    help: null as 'resume' | 'return' | null,
    shop: 0,
    resetArmed: false,
    results: null as Results | null,
    /** Lagging currency readout, advanced by reward flyers. */
    display: snapshot(),
})

export const syncDisplay = () => ui$.display.set(snapshot())

/** Marks `amount` as in flight and returns a lander that releases one chunk of it into the readout. */
export const holdDisplay = (key: ColorId | 'bits', amount: number) => {
    const { epoch } = inflight
    inflight.amounts[key] += amount
    syncDisplay()
    return (chunk: number) => {
        if (epoch !== inflight.epoch) return
        inflight.amounts[key] = Math.max(0, inflight.amounts[key] - chunk)
        syncDisplay()
    }
}

export const voidInflight = () => {
    inflight.epoch++
    for (const key of Object.keys(inflight.amounts) as (keyof Display)[]) inflight.amounts[key] = 0
    syncDisplay()
}

export const setPhase = (phase: Phase) => ui$.phase.set(phase)

export const elapsed = (round: Round, now = performance.now()) =>
    round.start === 0 ? 0 : Math.max(0, (round.pausedAt ?? now) - round.start - round.paused + round.penalty)

export const walletOf = (display: Display): Wallet => Object.fromEntries(COLORS.map((color) => [color, display[color]])) as Wallet
