import { observable } from '@legendapp/state'

import { ease, Track } from './motion.ts'

import { BUMP, COLUMN, TIMING, type Tint } from '@/game/data.ts'
import type { Round } from '@/game/store.ts'

/** Each column's pinned tint as last seen at rest (`null` = unset); view-only, so readouts land with the ratchet. */
export const restRow$ = observable<(Tint | null)[]>([])

type Hooks = {
    dealt: (round: Round) => void
    pin: (col: number, tint: Tint) => void
    unpin: (col: number) => void
    armed: (on: boolean) => void
}

/** Index snaps only once a strip is this close to rest, so recoil and bumps never flicker the selection. */
const SNAP = 0.14

class ColumnView {
    sel = -1
    /** Tint of the pinned cell, `null` while the column is unset. */
    tint: Tint | null = null
    lastShift = 0
    readonly track: Track

    constructor(
        readonly i: number,
        readonly view: LockView,
        readonly el: HTMLElement,
        readonly strip: HTMLElement,
        readonly cells: HTMLElement[],
        readonly target: HTMLElement | undefined,
        readonly height: number,
        offset: number
    ) {
        this.select(offset, true)
        this.track = new Track(offset, this.apply)
    }

    private readonly apply = (pos: number) => {
        this.strip.style.transform = `translate3d(0, ${((COLUMN.reach - pos) / this.height) * 100}%, 0)`
        const index = Math.round(pos)
        if (index >= 0 && index < this.height && index !== this.sel && Math.abs(pos - index) < SNAP) this.select(index)
    }

    select(index: number, silent = false) {
        this.cells[this.sel]?.removeAttribute('data-sel')
        this.cells[index]?.setAttribute('data-sel', '')
        this.sel = index
        this.el.style.setProperty('--offset', String(index))
        const cell = this.view.round!.columns[this.i]![index]!
        const set = cell.glyph === this.view.round!.target[this.i]
        const tint = set ? cell.tint : null
        // Adjacent instances of the target glyph stay set but swap tint, which still re-pins.
        if (!silent && tint === this.tint) return
        this.tint = tint
        this.el.toggleAttribute('data-set', set)
        this.target?.toggleAttribute('data-set', set)
        this.target?.style.setProperty('--tint', `var(--${cell.tint}-bg)`)
        this.el.style.setProperty('--pin', `var(--${cell.tint === 'ink' ? 'mint' : cell.tint}-mid)`)
        if (silent) return
        if (set) this.view.hooks?.pin(this.i, cell.tint)
        else this.view.hooks?.unpin(this.i)
        this.view.refresh()
    }

    get set() {
        return this.tint !== null
    }

    get selected() {
        return this.cells[this.sel]
    }
}

class LockView {
    round: Round | null = null
    hooks: Hooks | null = null
    private root: HTMLElement | null = null
    private columns: ColumnView[] = []
    private cursorEl: HTMLElement | null = null
    private cursorTrack: Track | null = null
    private active = -1
    private lastCursor = 0
    private armed = false

    mount(root: HTMLElement, round: Round, edited = false) {
        if (!edited && this.round?.id === round.id && this.root === root) return
        for (const column of this.columns) column.track.stop()
        this.cursorTrack?.stop()
        this.root = root
        this.round = round
        this.armed = false
        delete root.dataset.armed
        delete root.dataset.open
        document.querySelector('[data-keyhole]')?.removeAttribute('data-turned')
        const targets = [...document.querySelectorAll<HTMLElement>('[data-target-cell]')]
        this.columns = [...root.querySelectorAll<HTMLElement>('[data-col]')].map((el, i) => {
            const strip = el.querySelector<HTMLElement>('[data-strip]')!
            const cells = [...strip.querySelectorAll<HTMLElement>('[data-cell]')]
            if (edited) strip.querySelector('[data-sel]')?.removeAttribute('data-sel')
            targets[i]?.removeAttribute('data-set')
            return new ColumnView(i, this, el, strip, cells, targets[i], round.height, round.offsets[i] ?? 0)
        })
        restRow$.set(this.columns.map((view) => view.tint))
        this.cursorEl = root.querySelector<HTMLElement>('[data-cursor]')
        for (const column of this.columns) delete column.el.dataset.active
        this.active = -1
        this.cursorTrack = new Track(round.cursor, this.applyCursor)
        if (edited) {
            this.armed = this.columns.length > 0 && this.columns.every((column) => column.set)
            root.toggleAttribute('data-armed', this.armed)
        } else {
            this.deal(targets)
            this.hooks?.dealt(round)
        }
    }

    private readonly applyCursor = (x: number) => {
        if (this.cursorEl)
            this.cursorEl.style.transform = `translate3d(calc(${x} * (var(--track-width, 100% - 8px) + var(--gap))), 0, 0)`
        const index = Math.round(x)
        if (index !== this.active && Math.abs(x - index) < 0.3) {
            delete this.columns[this.active]?.el.dataset.active
            const next = this.columns[index]
            if (next) next.el.dataset.active = ''
            this.active = index
        }
    }

    private deal(targets: HTMLElement[]) {
        for (const view of this.columns)
            view.el.animate(
                [
                    { transform: 'translateY(calc(var(--cell) * 3))', opacity: 0 },
                    { transform: 'translateY(0)', opacity: 1 },
                ],
                {
                    duration: TIMING.deal,
                    delay: view.i * TIMING.dealStagger,
                    easing: 'cubic-bezier(0.2, 1.3, 0.4, 1)',
                    fill: 'backwards',
                }
            )
        for (const [i, el] of targets.entries())
            el.animate(
                [
                    { opacity: 0, transform: 'translateY(-6px) scale(0.9)' },
                    { opacity: 1, transform: 'none' },
                ],
                { duration: 140, delay: i * TIMING.type, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.4)', fill: 'backwards' }
            )
    }

    refresh() {
        restRow$.set(this.columns.map((view) => view.tint))
        const armed = this.columns.length > 0 && this.columns.every((view) => view.set)
        if (armed === this.armed) return
        this.armed = armed
        this.root?.toggleAttribute('data-armed', armed)
        this.hooks?.armed(armed)
    }

    column(col: number) {
        return this.columns[col]
    }

    get count() {
        return this.columns.length
    }

    /** Returns the impact delay in ms. */
    shift(col: number, to: number, dir: 1 | -1) {
        const view = this.columns[col]
        if (!view) return 0
        const now = performance.now()
        const duration = now - view.lastShift < TIMING.shift ? TIMING.shiftFast : TIMING.shift
        view.lastShift = now
        view.track.play([
            { to, dur: duration, ease: ease.inCubic },
            { to: to - dir * 0.07, dur: 32, ease: ease.outQuad },
            { to, dur: TIMING.recoil - 32, ease: ease.outBack(2.2) },
        ])
        return duration
    }

    bump(col: number, dir: 1 | -1) {
        const view = this.columns[col]
        if (!view) return 0
        const base = Math.round(view.track.target)
        view.track.play([
            { to: base + dir * BUMP.column, dur: TIMING.bumpOut, ease: ease.inBack(BUMP.anticipation) },
            { to: base, dur: TIMING.bumpBack, ease: ease.outBack(1.8) },
        ])
        return TIMING.bumpOut
    }

    cursor(to: number) {
        const track = this.cursorTrack
        if (!track) return 0
        const now = performance.now()
        const duration = now - this.lastCursor < TIMING.cursor ? TIMING.cursorFast : TIMING.cursor
        this.lastCursor = now
        track.play([
            { to, dur: duration, ease: ease.inCubic },
            { to: to + (to > track.value ? -0.04 : 0.04), dur: 30, ease: ease.outQuad },
            { to, dur: 70, ease: ease.outBack(2) },
        ])
        return duration
    }

    cursorBump(dir: 1 | -1) {
        const track = this.cursorTrack
        if (!track) return 0
        const base = Math.round(track.target)
        track.play([
            { to: base + dir * BUMP.cursor, dur: TIMING.bumpOut, ease: ease.inBack(BUMP.anticipation) },
            { to: base, dur: TIMING.bumpBack, ease: ease.outBack(1.8) },
        ])
        return TIMING.bumpOut
    }

    shake(strength = 1) {
        const a = 9 * strength
        this.root?.animate(
            [0, -a, a * 0.8, -a * 0.55, a * 0.35, -a * 0.15, 0].map((x) => ({ transform: `translateX(${x}px)` })),
            { duration: 340, easing: 'linear' }
        )
    }

    flash(cols: number[], kind: 'jam' | 'open') {
        for (const col of cols) {
            const view = this.columns[col]
            view?.el.querySelector('[data-flash]')?.animate([{ opacity: 0.55 }, { opacity: 0 }], {
                duration: kind === 'jam' ? 420 : 600,
                easing: 'ease-out',
            })
        }
    }

    open(stagger: number) {
        this.root?.setAttribute('data-open', '')
        document.querySelector('[data-keyhole]')?.setAttribute('data-turned', '')
        for (const view of this.columns) {
            const delay = (view.i + 1) * stagger
            view.selected?.animate(
                [
                    { transform: 'scale(1)', filter: 'brightness(1)' },
                    { transform: 'scale(1.16)', filter: 'brightness(1.08)', offset: 0.3 },
                    { transform: 'scale(1)', filter: 'brightness(1)' },
                ],
                { duration: 360, delay, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' }
            )
            view.target?.animate(
                [{ transform: 'translateY(0)' }, { transform: 'translateY(-7px)', offset: 0.35 }, { transform: 'translateY(0)' }],
                { duration: 380, delay, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' }
            )
        }
    }
}

export const lockView = new LockView()
