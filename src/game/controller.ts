import { batch } from '@legendapp/state'

import { COLORS, PURCHASE_GRANT, SCORING, SETS, TIMING, shopColumns, type Cost, type GlyphSet } from './data.ts'
import { bus } from './events.ts'
import { canAfford, extendCost, generateLock, settle, shuffle } from './rules.ts'
import { freshMeta, importSave } from './save.ts'
import { elapsed, meta$, round$, setPhase, syncDisplay, ui$, voidInflight, type Phase } from './store.ts'

export type Intent =
    'left' | 'right' | 'up' | 'down' | 'turn' | 'confirm' | 'back' | 'inventory' | 'extend' | 'mute' | 'help' | 'select' | 'any'

export type ShopItem =
    | { kind: 'extend'; from: number; cost: number | null }
    | { kind: 'set'; set: GlyphSet; owned: boolean; cost: Cost }
    | { kind: 'reset' }

export const shopItems = (): ShopItem[] => {
    const meta = meta$.get()
    return [
        { kind: 'extend', from: meta.length, cost: extendCost(meta.length) },
        ...SETS.map((set): ShopItem => ({
            kind: 'set',
            set,
            owned: meta.owned.includes(set.id),
            cost: set.cost,
        })),
        { kind: 'reset' },
    ]
}

export const pendingGlyphs = () => {
    const { owned, pool } = meta$.peek()
    return SETS.filter((set) => owned.includes(set.id)).flatMap((set) => set.glyphs.filter((glyph) => !pool.includes(glyph)))
}

export const dealDuration = (length: number) => Math.max(length * TIMING.type, (length - 1) * TIMING.dealStagger + TIMING.deal)
export const turnDuration = (length: number) => length * TIMING.turnStagger + TIMING.turnSettle

const session = {
    round: 0,
    timer: 0,
    /** Blocks results input briefly after a turn so a held or doubled Space can't skip the payout. */
    guardUntil: 0,
    /** The window lost focus during a deal; play opens paused instead of running unattended. */
    away: false,
    /** A live round to restore on shop exit; a purchase invalidates it. */
    shopReturn: null as 'play' | 'paused' | null,
}
export let autoPause = !import.meta.env.DEV
export const setAutoPause = (enabled: boolean) => {
    if (typeof enabled !== 'boolean') throw new TypeError('autoPause must be a boolean')
    autoPause = enabled
    if (!enabled) session.away = false
}

const later = (ms: number, fn: () => void) => {
    clearTimeout(session.timer)
    session.timer = setTimeout(fn, ms) as unknown as number
}

const deal = () => {
    const meta = meta$.peek()
    const lock = generateLock(meta.length, meta.pool)
    const round = {
        ...lock,
        id: ++session.round,
        offsets: lock.columns.map(() => 0),
        cursor: 0,
        start: 0,
        pausedAt: null,
        paused: 0,
        penalty: 0,
        jams: 0,
    }
    batch(() => {
        round$.set(round)
        ui$.results.set(null)
        setPhase('dealing')
    })
    bus.emit({ type: 'deal', round })
    later(dealDuration(meta.length), begin)
}

/** Starts the clock: when the deal finishes, or earlier on the first input, so acting during the deal isn't free. */
const begin = () => {
    clearTimeout(session.timer)
    batch(() => {
        round$.start.set(performance.now())
        meta$.live.set(true)
        setPhase('play')
    })
    if (session.away) pause()
}

const moveCursor = (dir: 1 | -1) => {
    const round = round$.peek()!
    const to = round.cursor + dir
    if (to < 0 || to >= round.columns.length) return bus.emit({ type: 'cursorBump', dir })
    round$.cursor.set(to)
    bus.emit({ type: 'cursor', to, dir })
}

const select = (col = 0) => {
    const round = round$.peek()!
    if (col === round.cursor || col < 0 || col >= round.columns.length) return
    const dir = col > round.cursor ? 1 : -1
    round$.cursor.set(col)
    bus.emit({ type: 'cursor', to: col, dir })
}

/** `dir` 1 moves the column up, bringing the next lower cell into the selection row. */
const shift = (dir: 1 | -1) => {
    const round = round$.peek()!
    const col = round.cursor
    const to = round.offsets[col]! + dir
    if (to < 0 || to >= round.height) return bus.emit({ type: 'bump', col, dir })
    round$.offsets[col]!.set(to)
    bus.emit({ type: 'shift', col, to, dir })
}

export const unsetColumns = (round = round$.peek()!) =>
    round.columns.flatMap((column, i) => (column[round.offsets[i]!]!.glyph === round.target[i] ? [] : [i]))

const grantGlyphs = (candidates: string[], count: number) => {
    const granted = shuffle(candidates).slice(0, count)
    if (granted.length > 0) meta$.pool.set((pool) => [...pool, ...granted])
    return granted
}

const turn = () => {
    const round = round$.peek()!
    const unset = unsetColumns(round)
    if (unset.length > 0) {
        batch(() => {
            round$.penalty.set(round.penalty + SCORING.jamPenalty)
            round$.jams.set(round.jams + 1)
            meta$.streak.set(0)
            meta$.jams.set((value) => value + 1)
        })
        return bus.emit({ type: 'jam', unset, penalty: SCORING.jamPenalty })
    }
    const meta = meta$.peek()
    const time = elapsed(round)
    const settlement = settle({
        time,
        par: round.par,
        length: round.columns.length,
        pool: meta.pool,
        streak: meta.streak,
        row: round.columns.map((column, i) => column[round.offsets[i]!]!.tint),
    })
    const previous = meta.best[meta.length]
    const record = previous === undefined || time < previous
    let glyph: string | null = null
    batch(() => {
        meta$.bits.set((value) => value + settlement.bits)
        for (const color of COLORS) meta$.colors[color].set((value) => value + settlement.colors[color])
        meta$.streak.set(settlement.streak)
        meta$.bestStreak.set((value) => Math.max(value, settlement.streak))
        meta$.solved.set((value) => value + 1)
        const newMatches = [...new Set(round.target)].filter((glyph) => !meta.matched.includes(glyph))
        if (newMatches.length > 0) meta$.matched.set([...meta.matched, ...newMatches])
        meta$.live.set(false)
        if (record) meta$.best[meta.length]!.set(time)
        if (settlement.rank.good) glyph = grantGlyphs(pendingGlyphs(), 1)[0] ?? null
    })
    const results = { ...settlement, lock: meta$.solved.peek(), glyph, record, jams: round.jams }
    batch(() => {
        round$.pausedAt.set(performance.now())
        ui$.results.set(results)
        setPhase('turning')
    })
    bus.emit({ type: 'turn', results })
    finishTurnLater(round.columns.length)
}

const finishTurnLater = (length: number) => {
    later(turnDuration(length), () => {
        const results = ui$.results.peek()
        if (!results) throw new Error('Turning requires a settlement')
        session.guardUntil = performance.now() + TIMING.resultsGuard
        setPhase('results')
        bus.emit({ type: 'reward', results })
    })
}

/** Rebind pending transitions after an external phase change without replaying purchases or rewards. */
export const restorePhase = (phase: Phase, previous: Phase) => {
    clearTimeout(session.timer)
    session.guardUntil = 0
    session.shopReturn = phase === 'shop' && (previous === 'play' || previous === 'paused') ? previous : null
    const round = round$.peek()
    if (round && (phase === 'paused' || (phase === 'shop' && previous === 'play')) && round.pausedAt === null)
        round$.pausedAt.set(performance.now())
    if (round && phase === 'play') {
        if (round.pausedAt !== null) {
            round$.paused.set(round.paused + performance.now() - round.pausedAt)
            round$.pausedAt.set(null)
        }
        if (!round.start) round$.start.set(performance.now())
        meta$.live.set(true)
    }
    if (phase === 'dealing' && round) later(dealDuration(round.columns.length), begin)
    if (phase === 'turning' && round) finishTurnLater(round.columns.length)
}

export const importGame = (state: string) => {
    const meta = importSave(state)
    restorePhase('boot', ui$.phase.peek())
    session.away = false
    batch(() => {
        meta$.set(meta)
        round$.set(null)
        ui$.assign({ phase: 'boot', help: null, shop: 0, resetArmed: false, results: null })
        voidInflight()
    })
}

const extend = () => {
    const meta = meta$.peek()
    const cost = extendCost(meta.length)
    if (cost === null || meta.bits < cost) return false
    batch(() => {
        meta$.bits.set((value) => value - cost)
        meta$.length.set((value) => value + 1)
    })
    syncDisplay()
    bus.emit({ type: 'extend', length: meta$.length.peek() })
    return true
}

const navigate = (step: number) => {
    const dir = step > 0 ? 1 : -1
    const index = ui$.shop.peek() + step
    if (index < 0 || index >= shopItems().length) return bus.emit({ type: 'navBump', dir })
    ui$.shop.set(index)
    ui$.resetArmed.set(false)
    bus.emit({ type: 'nav', index, dir })
}

const buy = (index = ui$.shop.peek()) => {
    const item = shopItems()[index]
    if (!item) return
    const current = ui$.shop.peek()
    if (index !== current) {
        ui$.shop.set(index)
        ui$.resetArmed.set(false)
        return bus.emit({ type: 'nav', index, dir: index > current ? 1 : -1 })
    }
    if (item.kind === 'extend') {
        if (extend()) session.shopReturn = null
        else bus.emit({ type: 'denied', index })
        return
    }
    if (item.kind === 'reset') {
        if (!ui$.resetArmed.peek()) {
            ui$.resetArmed.set(true)
            return bus.emit({ type: 'reset', armed: true })
        }
        meta$.set({ ...freshMeta(), muted: meta$.muted.peek() })
        session.shopReturn = null
        ui$.results.set(null)
        ui$.resetArmed.set(false)
        voidInflight()
        bus.emit({ type: 'reset', armed: false })
        return close()
    }
    const colors = meta$.colors.peek()
    if (item.owned || !canAfford(colors, item.cost)) return bus.emit({ type: 'denied', index })
    session.shopReturn = null
    let glyphs: string[] = []
    batch(() => {
        for (const color of COLORS) meta$.colors[color].set((value) => value - (item.cost[color] ?? 0))
        meta$.owned.set((owned) => [...owned, item.set.id])
        glyphs = grantGlyphs([...item.set.glyphs], PURCHASE_GRANT)
    })
    syncDisplay()
    bus.emit({ type: 'purchase', index, glyphs })
}

const open = () => {
    if (ui$.phase.peek() === 'dealing') begin()
    const phase = ui$.phase.peek()
    session.shopReturn = phase === 'play' || phase === 'paused' ? phase : null
    if (phase === 'play') round$.pausedAt.set(performance.now())
    syncDisplay()
    ui$.resetArmed.set(false)
    setPhase('shop')
    bus.emit({ type: 'shop', open: true })
}

const close = () => {
    ui$.resetArmed.set(false)
    if (session.shopReturn === 'play') resume()
    else if (session.shopReturn === 'paused') setPhase('paused')
    else if (ui$.results.peek()) setPhase('results')
    else deal()
    bus.emit({ type: 'shop', open: false })
}

const guarded = (fn: () => void) => () => {
    if (performance.now() >= session.guardUntil) fn()
}

const pause = () => {
    round$.pausedAt.set(performance.now())
    setPhase('paused')
    bus.emit({ type: 'pause' })
}

const resume = () => {
    const round = round$.peek()!
    batch(() => {
        round$.paused.set(round.paused + performance.now() - (round.pausedAt ?? performance.now()))
        round$.pausedAt.set(null)
        setPhase('play')
    })
    bus.emit({ type: 'resume' })
}

const steering = {
    left: () => moveCursor(-1),
    right: () => moveCursor(1),
    up: () => shift(1),
    down: () => shift(-1),
    select,
}

const early = Object.fromEntries(
    Object.entries(steering).map(([intent, handler]) => [
        intent,
        (arg?: number) => {
            begin()
            handler(arg)
        },
    ])
)

type Handler = (arg?: number) => void
const transitions: Record<Phase, Partial<Record<Intent, Handler>>> = {
    boot: {
        any: () => {
            bus.emit({ type: 'start' })
            deal()
        },
    },
    dealing: { ...early, inventory: open },
    play: { ...steering, turn, confirm: turn, back: pause, inventory: open },
    paused: { inventory: open, any: resume },
    turning: {},
    results: {
        turn: guarded(deal),
        confirm: guarded(deal),
        inventory: open,
        extend: () => (extend() ? deal() : bus.emit({ type: 'denied', index: 0 })),
    },
    shop: {
        left: () => navigate(-1),
        right: () => navigate(1),
        up: () => navigate(-shopColumns()),
        down: () => navigate(shopColumns()),
        confirm: buy,
        turn: buy,
        select: buy,
        back: close,
        inventory: close,
    },
}

export const dispatch = (intent: Intent, arg?: number) => {
    session.away = false
    bus.emit({ type: 'intent', intent })
    if (intent === 'mute') {
        meta$.muted.set((muted) => !muted)
        return bus.emit({ type: 'mute', muted: meta$.muted.peek() })
    }
    const phase = ui$.phase.peek()
    const help = ui$.help.peek()
    if (help) {
        return batch(() => {
            ui$.help.set(null)
            if (help === 'resume' && phase === 'paused') resume()
        })
    }
    if (intent === 'help' && phase !== 'boot') {
        return batch(() => {
            if (phase === 'dealing') begin()
            const playing = ui$.phase.peek() === 'play'
            if (playing) pause()
            ui$.help.set(playing ? 'resume' : 'return')
        })
    }
    const handlers = transitions[phase]
    ;(handlers[intent] ?? handlers.any)?.(arg)
}

export const interrupt = () => {
    if (!autoPause) return
    const phase = ui$.phase.peek()
    if (phase === 'play') pause()
    else if (phase === 'dealing') session.away = true
}

export const present = () => {
    session.away = false
}
