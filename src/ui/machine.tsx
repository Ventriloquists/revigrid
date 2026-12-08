import { useValue } from '@legendapp/state/react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'

import { HandChip, Key } from './hud.tsx'
import { useLocale } from './locale'
import { Results } from './results.tsx'

import { COLUMN, PALETTE, RANKS, SETS } from '@/game/data.ts'
import { dispatch } from '@/game/controller.ts'
import { evaluateHands, streakFactor, type Cell } from '@/game/rules.ts'
import { externalRoundEdit$, isGilded, meta$, round$, ui$ } from '@/game/store.ts'
import { attachClock } from '@/fx/director.ts'
import { lockView, restRow$ } from '@/fx/lock-view.ts'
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
    const { language, text } = useLocale()
    const solved = useValue(meta$.solved)
    const opened = useValue(() => ui$.results.get()?.lock)
    const length = useValue(meta$.length)
    const height = useValue(() => round$.height.get())
    const streak = useValue(meta$.streak)
    return (
        <header className="machine__head">
            <span className="plate">
                <small>{text('lock', 'Schloss')}</small>
                <b>{String(opened ?? solved + 1).padStart(4, '0')}</b>
            </span>
            <span className="plate plate--dim">
                <small>{text('len', 'Länge')}</small>
                <b>{length}</b>
                <small>{text('h', 'H')}</small>
                <b>{height ?? '–'}</b>
            </span>
            <span className="lcd" data-clock-mask={text('88.88', '88,88')}>
                <span data-clock ref={attachClock} />
                <small>s</small>
            </span>
            <span className="plate plate--combo" data-hot={streak > 0 || undefined} key={streak}>
                <small>{text('combo', 'Kombo')}</small>
                <b>×{streakFactor(streak).toLocaleString(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b>
            </span>
        </header>
    )
}

const Gauge = () => {
    const { language, text } = useLocale()
    const par = useValue(() => round$.par.get())
    const best = useValue((): number | undefined => meta$.best[meta$.length.get()]!.get())
    const bestAt = par && best !== undefined ? Math.min(1, best / (par * GAUGE_SPAN)) : null
    return (
        <div className="gauge" data-par>
            <div className="gauge__track" style={{ background: zones.background }}>
                <div className="gauge__spent" data-par-fill />
            </div>
            {bestAt !== null && (
                <div
                    className="gauge__best"
                    style={{ '--at': bestAt } as React.CSSProperties}
                    title={text('personal best', 'persönliche Bestzeit')}
                />
            )}
            <div className="gauge__marker" data-par-marker />
            <div className="gauge__labels">
                {zones.stops.map((stop) => (
                    <span key={stop.id} style={{ left: `${stop.from}%`, width: `${stop.to - stop.from}%` }}>
                        {stop.id}
                    </span>
                ))}
                <span className="gauge__par">
                    {par
                        ? `${text('par', 'Soll')} ${(par / 1000).toLocaleString(language, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${text('s', ' s')}`
                        : ''}
                </span>
            </div>
        </div>
    )
}

const Screen = () => {
    const { text } = useLocale()
    const target = useValue(() => round$.target.get())
    const mastered = useValue(() => new Set(SETS.filter(isGilded).flatMap((set) => set.glyphs)))
    const id = useValue(() => round$.id.get())
    return (
        <section className="screen" data-label={text('TARGET', 'ZIEL')} aria-label={text('target sequence', 'Zielsequenz')}>
            <div className="screen__cells">
                {target?.map((glyph, i) => (
                    <div key={`${id}-${i}`} className="tcell" data-target-cell={i} data-mastered={mastered.has(glyph) || undefined}>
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
    const revision = useValue(externalRoundEdit$)
    const lastRevisionRef = useRef(revision)
    const columns = useValue(() => round$.columns.get())
    const height = useValue(() => round$.height.get())
    const rootRef = useRef<HTMLElement>(null)

    useLayoutEffect(() => {
        const round = round$.peek()
        if (round && rootRef.current) lockView.mount(rootRef.current, round, revision !== lastRevisionRef.current)
        else if (!round) restRow$.set([])
        lastRevisionRef.current = revision
    }, [id, revision])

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
        </section>
    )
}

const HandLine = () => {
    const { text } = useLocale()
    const row = useValue(restRow$)
    const hits = useMemo(() => evaluateHands(row), [row])
    const [line, setLine] = useState({ hits, ordered: hits })
    if (hits !== line.hits) {
        const remaining = new Map(hits.map((hit) => [hit.id, hit]))
        const ordered = line.ordered.flatMap(({ id }) => {
            const hit = remaining.get(id)
            remaining.delete(id)
            return hit ? [hit] : []
        })
        setLine({ hits, ordered: [...ordered, ...remaining.values()] })
    }

    const viewportRef = useRef<HTMLDivElement>(null)
    const trackRef = useRef<HTMLDivElement>(null)
    useLayoutEffect(() => {
        const viewport = viewportRef.current!
        const track = trackRef.current!
        const observer = new ResizeObserver(() => {
            viewport.toggleAttribute('data-overflow', track.getBoundingClientRect().width > viewport.getBoundingClientRect().width)
        })
        observer.observe(viewport)
        observer.observe(track)
        return () => observer.disconnect()
    }, [])

    return (
        <div className="hands">
            <span className="hands__label">{text('hand', 'Hand')}</span>
            <div className="hands__viewport" ref={viewportRef}>
                <div className="hands__track" ref={trackRef}>
                    {line.ordered.length > 0 ? (
                        line.ordered.map((hit) => <HandChip key={hit.id} hit={hit} />)
                    ) : (
                        <span className="dim">—</span>
                    )}
                </div>
            </div>
        </div>
    )
}

const TurnKey = () => {
    const { text } = useLocale()
    return (
        <button type="button" className="turnkey" tabIndex={-1} onPointerDown={() => dispatch('turn')}>
            <span className="turnkey__label">
                <b>{text('Open', 'Aufschließen')}</b>
                <Key>space</Key>
            </span>
            <span className="turnkey__plate" data-keyhole>
                <i className="turnkey__hole" />
            </span>
        </button>
    )
}

export const Machine = () => (
    <section className="machine">
        <Head />
        <Gauge />
        <div className="machine__reels">
            <Screen />
            <div className="machine__bay">
                <Bay />
            </div>
        </div>
        <footer className="machine__foot">
            <HandLine />
            <TurnKey />
        </footer>
        <Results />
    </section>
)
