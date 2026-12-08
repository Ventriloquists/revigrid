import { sfx } from './audio.ts'
import { lockView } from './lock-view.ts'
import { schedule } from './motion.ts'
import { centerOf, particles } from './particles.ts'

import { COLORS, PALETTE, RANKS, TIMING, UI_COLORS, type ColorId } from '@/game/data.ts'
import { bus, type GameEvent } from '@/game/events.ts'
import { rankFor } from '@/game/rules.ts'
import { elapsed, externalRoundEdit$, holdDisplay, meta$, round$, ui$, type Results } from '@/game/store.ts'
import { language$ } from '@/ui/locale.ts'

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)
const after = (ms: number, fn: () => void) => {
    if (ms <= 0) fn()
    else setTimeout(fn, ms)
}
const ink = [UI_COLORS.ink, UI_COLORS.dim, UI_COLORS.faint]
const tintColors = (tint: keyof typeof PALETTE) => [PALETTE[tint].mid, PALETTE[tint].fg, PALETTE[tint].bg]

const pulse = (el: Element | null, scale = 1.18) =>
    el?.animate([{ transform: 'scale(1)' }, { transform: `scale(${scale})`, offset: 0.25 }, { transform: 'scale(1)' }], {
        duration: 220,
        easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)',
    })

const floatText = (at: { x: number; y: number }, text: string, color: string) => {
    const el = document.createElement('div')
    el.className = 'floater'
    el.textContent = text
    el.style.cssText = `left:${at.x}px;top:${at.y}px;color:${color}`
    document.body.append(el)
    el.animate(
        [
            { transform: 'translate(-50%, -50%) scale(0.6)', opacity: 0 },
            { transform: 'translate(-50%, -110%) scale(1.1)', opacity: 1, offset: 0.2 },
            { transform: 'translate(-50%, -260%) scale(1)', opacity: 0 },
        ],
        { duration: 900, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }
    ).onfinish = () => el.remove()
}

const panOf = (col: number) => {
    const count = lockView.count
    return count > 1 ? ((col / (count - 1)) * 2 - 1) * 0.45 : 0
}

lockView.hooks = {
    dealt: (round) => {
        for (const i of round.target.keys()) sfx.type(i * TIMING.type)
        for (const i of round.columns.keys()) sfx.deal(i * TIMING.dealStagger + TIMING.deal * 0.35, i, round.columns.length)
    },
    pin: (col, tint) => {
        const cell = lockView.column(col)?.selected
        sfx.pin(col, lockView.count, tint !== 'ink')
        const at = centerOf(cell)
        particles.burst(at, {
            colors: [UI_COLORS.ok, PALETTE.mint.mid, ...tintColors(tint)],
            count: 10,
            speed: 200,
            size: 3,
            life: 0.45,
        })
        particles.ring(at, UI_COLORS.ok, { size: (cell?.offsetWidth ?? 50) * 1.6 })
        pulse($(`[data-target-cell="${col}"]`), 1.12)
    },
    unpin: (col) => sfx.unpin(col, lockView.count),
    armed: (on) => {
        sfx.armed(on)
        if (!on) return
        const lock = $('[data-lock-window]')
        const rect = lock?.getBoundingClientRect()
        if (rect) particles.ring(centerOf(lock), UI_COLORS.ok, { size: rect.width + 40, life: 0.5 })
    },
}

const dust = (at: { x: number; y: number }, angle: number, count = 5) =>
    particles.burst(at, { colors: ink, count, speed: 160, angle, spread: 1.4, size: 2.2, life: 0.35, gravity: 300 })

type Lander = (chunk: number) => void
const WALLET = ['bits', ...COLORS] as const
/** Rewards are held out of the readout from the moment they're credited (turn) until their flyers land (reward). */
const held: { landers: Record<(typeof WALLET)[number], Lander> | null } = { landers: null }
const hold = (results: Results) =>
    Object.fromEntries(WALLET.map((key) => [key, holdDisplay(key, key === 'bits' ? results.bits : results.colors[key])])) as Record<
        (typeof WALLET)[number],
        Lander
    >

const reward = (results: Results) => {
    const round = round$.peek()
    const landers = held.landers ?? hold(results)
    held.landers = null
    if (!round) {
        for (const key of WALLET) landers[key](Infinity)
        return
    }
    const cells = Array.from({ length: lockView.count }, (_, i) => lockView.column(i)?.selected)
    const quality = RANKS.findIndex((rank) => rank.id === results.rank.id)
    sfx.print(420)
    after(430, () => sfx.stamp(quality))
    let coin = 0
    const launch = (key: ColorId | 'bits', amount: number, sources: number[], color: string, delay: number) => {
        if (amount <= 0) return
        const land = landers[key]
        const hud = () => centerOf($(`[data-hud="${key}"]`))
        const n = Math.max(1, Math.min(key === 'bits' ? 18 : 10, Math.ceil(amount / (key === 'bits' ? 3 : 1))))
        let given = 0
        for (let k = 0; k < n; k++) {
            const chunk = k === n - 1 ? amount - given : Math.floor(amount / n)
            given += chunk
            const source = centerOf(cells[sources[k % sources.length]!])
            particles.fly(source, hud, color, {
                delay: delay + k * 45,
                dur: TIMING.flyer + Math.random() * 160,
                arrive: () => {
                    land(chunk)
                    sfx.coin(coin++, 0.35)
                    pulse($(`[data-hud="${key}"]`), 1.25)
                    particles.burst(hud(), { colors: key === 'bits' ? ink : tintColors(key), count: 3, speed: 90, size: 2, life: 0.3 })
                },
            })
        }
    }
    const all = cells.map((_, i) => i)
    launch('bits', results.bits, all, UI_COLORS.ink, 120)
    let delay = 320
    for (const color of COLORS) {
        const sources = results.hands.filter((hit) => hit.colors[color]).flatMap((hit) => hit.cells)
        if (results.colors[color] > 0) {
            launch(color, results.colors[color], sources.length > 0 ? sources : all, PALETTE[color].mid, delay)
            delay += 140
        }
    }
    if (results.glyph) {
        after(700, () => {
            sfx.glyph()
            const slot = $(`[data-pool-glyph="${results.glyph}"]`)
            const at = centerOf(slot)
            particles.ring(at, PALETTE.amber.fg, { size: 46 })
            particles.burst(at, { colors: tintColors('amber'), count: 14, speed: 180 })
            pulse(slot, 1.6)
        })
    }
}

const handlers: { [K in GameEvent['type']]?: (event: Extract<GameEvent, { type: K }>) => void } = {
    intent: ({ intent }) => {
        $(`[data-hint~="${intent}"]`)?.animate(
            [
                { background: UI_COLORS.ink, color: '#fff' },
                { background: 'transparent', color: 'inherit' },
            ],
            { duration: 260, easing: 'ease-out' }
        )
    },
    start: () => {
        sfx.unlock()
        sfx.setMuted(meta$.muted.peek())
    },
    shift: ({ col, to, dir }) => {
        const at = lockView.shift(col, to, dir)
        sfx.ratchet(at, col, lockView.count, dir)
        after(at, () => {
            const cell = lockView.column(col)?.selected
            if (!cell) return
            const rect = cell.getBoundingClientRect()
            dust({ x: rect.left, y: rect.top + rect.height / 2 }, Math.PI, 2)
            dust({ x: rect.right, y: rect.top + rect.height / 2 }, 0, 2)
        })
    },
    bump: ({ col, dir }) => {
        const at = lockView.bump(col, dir)
        sfx.bump(at, panOf(col))
        after(at, () => {
            const cell = lockView.column(col)?.selected
            if (!cell) return
            const rect = cell.getBoundingClientRect()
            const y = dir > 0 ? rect.bottom : rect.top
            dust({ x: rect.left + rect.width / 2, y }, (dir * Math.PI) / 2, 9)
        })
    },
    cursor: ({ to, dir }) => sfx.cursor(lockView.cursor(to), dir),
    cursorBump: ({ dir }) => {
        const at = lockView.cursorBump(dir)
        sfx.bump(at, dir * 0.5)
        after(at, () => {
            const rect = $('[data-cursor]')?.getBoundingClientRect()
            if (rect) dust({ x: dir > 0 ? rect.right : rect.left, y: rect.top + rect.height / 2 }, dir > 0 ? 0 : Math.PI, 9)
        })
    },
    jam: ({ unset, penalty }) => {
        sfx.jam()
        lockView.shake(1)
        lockView.flash(unset, 'jam')
        for (const col of unset)
            particles.burst(centerOf(lockView.column(col)?.selected), {
                colors: [UI_COLORS.bad, PALETTE.rose.mid],
                count: 8,
                speed: 170,
                size: 3,
            })
        const seconds = (penalty / 1000).toFixed(1)
        floatText(
            centerOf($('[data-clock]')),
            language$.peek() === 'de' ? `+${seconds.replace('.', ',')} s` : `+${seconds}s`,
            UI_COLORS.bad
        )
    },
    turn: ({ results }) => {
        held.landers = hold(results)
        const round = round$.peek()
        if (!round) return
        const count = round.columns.length
        sfx.turn(count, TIMING.turnStagger)
        lockView.open(TIMING.turnStagger)
        for (let i = 0; i < count; i++) {
            after((i + 1) * TIMING.turnStagger, () => {
                const cell = lockView.column(i)?.selected
                const tint = round.columns[i]![round.offsets[i]!]!.tint
                const at = centerOf(cell)
                particles.burst(at, { colors: tintColors(tint), count: 16, speed: 260, size: 3.5, box: { x: 30, y: 30 } })
                particles.ring(at, PALETTE[tint].fg, { size: (cell?.offsetWidth ?? 50) * 1.8 })
                particles.shard(at, round.target[i]!, PALETTE[tint].fg, { size: (cell?.offsetWidth ?? 50) * 0.5 })
            })
        }
        after((count + 1) * TIMING.turnStagger, () => {
            const lock = $('[data-lock-window]')
            const rect = lock?.getBoundingClientRect()
            if (rect) particles.ring(centerOf(lock), PALETTE[results.rank.tint].fg, { size: rect.width + 80, life: 0.7 })
        })
    },
    reward: ({ results }) => reward(results),
    nav: ({ index }) => sfx.tick(1 + index * 0.025),
    navBump: () => sfx.bump(0),
    shop: ({ open }) => sfx.tick(open ? 1.2 : 0.9),
    purchase: ({ index, glyphs }) => {
        sfx.purchase()
        const row = $(`[data-shop-row="${index}"]`)
        const at = centerOf(row)
        particles.burst(at, { colors: COLORS.map((color) => PALETTE[color].mid), count: 24, speed: 300, box: { x: 200, y: 10 } })
        for (const [k, glyph] of glyphs.entries()) particles.shard(at, glyph, UI_COLORS.ink, { delay: k * 90, size: 30 })
        pulse(row, 1.03)
    },
    denied: ({ index }) => {
        sfx.deny()
        $(`[data-shop-row="${index}"], [data-extend-hint]`)?.animate(
            [-6, 5, -3, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
            { duration: 260 }
        )
    },
    extend: ({ length }) => {
        sfx.purchase()
        sfx.glyph()
        const at = centerOf($('[data-hud="bits"]'))
        floatText(at, `${language$.peek() === 'de' ? 'Länge' : 'len'} ${length}`, UI_COLORS.ink)
        particles.burst(at, { colors: ink, count: 18, speed: 220 })
    },
    pause: () => sfx.pause(true),
    resume: () => sfx.pause(false),
    mute: ({ muted }) => {
        sfx.unlock()
        if (!muted) sfx.tick()
    },
    reset: ({ armed }) => (armed ? sfx.deny() : sfx.bump(0)),
}

bus.on((event) => (handlers[event.type] as ((event: GameEvent) => void) | undefined)?.(event))

/** Clock readout and par meter, written directly to the DOM only while a round is live. */
const readout = { running: false, digits: '00.00', rank: '', element: null as HTMLElement | null }
const renderClock = () => {
    if (readout.element) readout.element.textContent = language$.peek() === 'de' ? readout.digits.replace('.', ',') : readout.digits
}
export const attachClock = (el: HTMLElement | null) => {
    readout.element = el
    renderClock()
}
language$.onChange(renderClock)
meta$.muted.onChange(({ value }) => sfx.setMuted(value))

const clock = () => {
    const round = round$.peek()
    if (!round) return (readout.running = false)
    const phase = ui$.phase.peek()
    const time = elapsed(round)
    const digits = (time / 1000).toFixed(2).padStart(5, '0')
    if (digits !== readout.digits) {
        readout.digits = digits
        renderClock()
    }
    const spent = Math.min(1, time / (round.par * 2))
    const fill = $('[data-par-fill]')
    if (fill) fill.style.transform = `scaleX(${spent})`
    const marker = $('[data-par-marker]')
    if (marker) marker.style.transform = `translateX(${spent * 100}%)`
    const rank = rankFor(time, round.par)
    if (rank.id !== readout.rank) {
        const bar = $('[data-par]')
        if (bar) bar.dataset.rank = rank.id
        if (phase === 'play' && readout.rank) sfx.tick(0.6)
        readout.rank = rank.id
    }
    readout.running = phase === 'play' || phase === 'dealing'
    return readout.running
}

ui$.phase.onChange(({ value }) => {
    if (value === 'dealing') readout.rank = ''
    if (!readout.running) {
        readout.running = true
        schedule(clock)
    }
})

externalRoundEdit$.onChange(() => {
    if (!round$.peek()) {
        readout.digits = '00.00'
        readout.rank = ''
        renderClock()
        $('[data-par]')?.removeAttribute('data-rank')
        $('[data-par-fill]')?.style.removeProperty('transform')
        $('[data-par-marker]')?.style.removeProperty('transform')
        return
    }
    if (!readout.running && clock()) schedule(clock)
})

addEventListener('resize', () => particles.resize())
