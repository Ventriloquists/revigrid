import { useValue } from '@legendapp/state/react'
import { useLayoutEffect, useMemo, useRef } from 'react'

import { HandChip, Key } from './hud.tsx'
import { Results } from './results.tsx'

import { COLUMN, PALETTE, RANKS, type Tint } from '@/game/data.ts'
import { dispatch } from '@/game/controller.ts'
import { evaluateHands, streakFactor, type Cell } from '@/game/rules.ts'
import { meta$, round$, ui$ } from '@/game/store.ts'
import { lockView } from '@/fx/lock-view.ts'
import { columnGestures } from '@/input/input.ts'

/** The gauge spans twice the par time; rank zones are painted from the rank table. */
const GAUGE_SPAN = 2
const zones = (() => {
    let from = 0
    const stops = RANKS.filter((rank) => rank.max <= GAUGE_SPAN).map((rank) => {
        const to = (rank.max / GAUGE_SPAN) * 100
        const stop = { id: rank.id, from, to, color: PALETTE[rank.tint].mid }
        from = to
        return stop
    })
    return {
        stops,
        background: `linear-gradient(90deg, ${stops.map((stop) => `${stop.color} ${stop.from}% ${stop.to}%`).join(', ')}, ${PALETTE.ink.mid} ${from}% 100%)`,
    }
})()

const Head = () => {
    const solved = useValue(meta$.solved)
    const opened = useValue(() => ui$.results.get()?.lock)
    const length = useValue(meta$.length)
    const height = useValue(() => round$.height.get())
    const streak = useValue(meta$.streak)
    return (
        <header className="machine__head">
            <span className="plate">
                <small>lock</small>
                <b>{String(opened ?? solved + 1).padStart(4, '0')}</b>
            </span>
            <span className="plate plate--dim">
                <small>len</small>
                <b>{length}</b>
                <small>h</small>
                <b>{height ?? '–'}</b>
            </span>
            <span className="lcd">
                <span data-clock>00.00</span>
                <small>s</small>
            </span>
            <span className="plate plate--combo" data-hot={streak > 0 || undefined} key={streak}>
                <small>combo</small>
                <b>×{streakFactor(streak).toFixed(1)}</b>
            </span>
        </header>
    )
}

const Gauge = () => {
    const par = useValue(() => round$.par.get())
    return (
        <div className="gauge" data-par>
            <div className="gauge__track" style={{ background: zones.background }}>
                <div className="gauge__spent" data-par-fill />
            </div>
            <div className="gauge__marker" data-par-marker />
            <div className="gauge__labels">
                {zones.stops.map((stop) => (
                    <span key={stop.id} style={{ left: `${stop.from}%`, width: `${stop.to - stop.from}%` }}>
                        {stop.id}
                    </span>
                ))}
                <span className="gauge__par">{par ? `par ${(par / 1000).toFixed(2)}s` : ''}</span>
            </div>
        </div>
    )
}

const Screen = () => {
    const target = useValue(() => round$.target.get())
    const id = useValue(() => round$.id.get())
    return (
        <section className="screen" aria-label="target sequence">
            <div className="screen__cells">
                {target?.map((glyph, i) => (
                    <div key={`${id}-${i}`} className="tcell" data-target-cell={i}>
                        <span className="tcell__glyph">{glyph}</span>
                    </div>
                ))}
                <span className="screen__caret" />
            </div>
        </section>
    )
}

const Column = ({ index, cells, height }: { index: number; cells: Cell[]; height: number }) => {
    const gestures = useMemo(() => columnGestures(index), [index])
    return (
        <div className="col" data-col={index} {...gestures}>
            <div className="col__chamber">
                <span className="col__pins">
                    <i className="pin pin--driver" />
                    <i className="pin pin--key" />
                </span>
            </div>
            <div className="col__window">
                <div className="col__strip" data-strip style={{ transform: `translate3d(0, ${(COLUMN.reach / height) * 100}%, 0)` }}>
                    {cells.map((cell, j) => (
                        <div key={j} className="cell" data-cell={j} data-tint={cell.tint}>
                            <span>{cell.glyph}</span>
                        </div>
                    ))}
                </div>
                <div className="col__flash" data-flash />
            </div>
            <div className="col__readout">
                <span className="col__offset" />
                <span className="dim">/{height - 1}</span>
            </div>
        </div>
    )
}

const Bay = () => {
    const id = useValue(() => round$.id.get())
    const columns = useValue(() => round$.columns.get())
    const height = useValue(() => round$.height.get())
    const rootRef = useRef<HTMLElement>(null)

    useLayoutEffect(() => {
        const round = round$.peek()
        if (round && rootRef.current) lockView.mount(rootRef.current, round)
    }, [id])

    return (
        <section className="lock" ref={rootRef}>
            <div className="lock__row">
                {columns && height
                    ? columns.map((cells, i) => <Column key={`${id}-${i}`} index={i} cells={cells} height={height} />)
                    : null}
                <div className="lock__band" data-lock-window>
                    <span className="lock__clamp lock__clamp--l" />
                    <span className="lock__clamp lock__clamp--r" />
                </div>
                {columns && (
                    <div className="lock__cursor" data-cursor>
                        <span className="lock__caret">▾</span>
                    </div>
                )}
            </div>
            <Results />
        </section>
    )
}

const HandLine = () => {
    const key = useValue(() => {
        const round = round$.get()
        if (!round) return ''
        return round.columns
            .map((column, i) => {
                const cell = column[round.offsets[i]!]!
                return cell.glyph === round.target[i] ? cell.tint : '-'
            })
            .join(',')
    })
    const hits = useMemo(() => (key ? evaluateHands(key.split(',').map((tint) => (tint === '-' ? null : (tint as Tint)))) : []), [key])
    return (
        <div className="hands">
            <span className="hands__label">hand</span>
            {hits.length > 0 ? hits.map((hit) => <HandChip key={hit.id} hit={hit} />) : <span className="dim">—</span>}
        </div>
    )
}

const TurnKey = () => (
    <button type="button" className="turnkey" tabIndex={-1} onPointerDown={() => dispatch('turn')}>
        <span className="turnkey__label">
            <b>turn</b>
            <Key>space</Key>
        </span>
        <span className="turnkey__plate" data-keyhole>
            <i className="turnkey__hole" />
        </span>
    </button>
)

export const Machine = () => (
    <section className="machine">
        <Head />
        <Gauge />
        <Screen />
        <div className="machine__bay">
            <Bay />
        </div>
        <footer className="machine__foot">
            <HandLine />
            <TurnKey />
        </footer>
    </section>
)
