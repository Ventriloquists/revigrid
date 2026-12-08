import { useValue } from '@legendapp/state/react'
import { AnimatePresence, motion } from 'motion/react'

import { Action, HandChip } from './hud.tsx'

import { extendCost } from '@/game/rules.ts'
import { meta$, ui$ } from '@/game/store.ts'

const seconds = (ms: number) => (ms / 1000).toFixed(2)

/** Advances in discrete rows like a receipt printer head. */
const printed = (t: number) => Math.floor(t * 9) / 9

const line = {
    hidden: { opacity: 0, x: -6 },
    shown: { opacity: 1, x: 0 },
}

export const Results = () => {
    const phase = useValue(ui$.phase)
    const results = useValue(ui$.results)
    const bits = useValue(meta$.bits)
    const length = useValue(meta$.length)
    const visible = (phase === 'results' || phase === 'shop') && results !== null
    const cost = extendCost(length)
    return (
        <AnimatePresence>
            {visible && (
                <motion.div
                    key={results.lock}
                    className="results"
                    initial={{ clipPath: 'inset(-12px -12px 100% -12px)' }}
                    animate={{ clipPath: 'inset(-12px -12px -12px -12px)' }}
                    exit={{ opacity: 0, y: 14, transition: { duration: 0.14 } }}
                    transition={{ duration: 0.42, ease: printed }}
                >
                    <header className="results__head">
                        <span>
                            lock<span className="dim">#</span>
                            {String(results.lock).padStart(4, '0')} <span className="ok">opened</span>
                        </span>
                        {results.record && <span className="badge">new best</span>}
                    </header>
                    <div className="results__body">
                        <motion.div
                            className="stamp"
                            data-tint={results.rank.tint}
                            initial={{ scale: 2.4, rotate: -16, opacity: 0 }}
                            animate={{ scale: 1, rotate: -5, opacity: 1 }}
                            transition={{ type: 'spring', stiffness: 700, damping: 18, mass: 0.7 }}
                        >
                            {results.rank.id}
                        </motion.div>
                        <motion.dl
                            className="ledger"
                            initial="hidden"
                            animate="shown"
                            transition={{ staggerChildren: 0.045, delayChildren: 0.08 }}
                        >
                            <motion.div variants={line}>
                                <dt>time</dt>
                                <dd>
                                    {seconds(results.time)}s <span className="dim">/ par {seconds(results.par)}s</span>
                                    {results.jams > 0 && (
                                        <span className="bad">
                                            {' '}
                                            · {results.jams} {results.jams === 1 ? 'jam' : 'jams'}
                                        </span>
                                    )}
                                </dd>
                            </motion.div>
                            <motion.div variants={line}>
                                <dt>bits</dt>
                                <dd className="formula">
                                    {results.base}
                                    <i>base</i> × {results.speed.toFixed(1)}
                                    <i>speed</i> × {results.pool.toFixed(2)}
                                    <i>pool</i> × {results.streakFactor.toFixed(1)}
                                    <i>streak {results.streak}</i>
                                    {results.handBits > 0 && (
                                        <>
                                            {' '}
                                            + {results.handBits}
                                            <i>hands</i>
                                        </>
                                    )}
                                </dd>
                            </motion.div>
                            <motion.div variants={line}>
                                <dt>hands</dt>
                                <dd className="ledger__hands">
                                    {results.hands.length > 0 ? (
                                        results.hands.map((hit) => <HandChip key={hit.id} hit={hit} />)
                                    ) : (
                                        <span className="dim">none</span>
                                    )}
                                </dd>
                            </motion.div>
                            <motion.div variants={line} className="ledger__total">
                                <dt>total</dt>
                                <dd>+{results.bits} bits</dd>
                            </motion.div>
                        </motion.dl>
                    </div>
                    {results.glyph && (
                        <motion.div
                            className="results__glyph"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.6 }}
                        >
                            <span className="kw">pool.push</span>(<b>{results.glyph}</b>)
                            <span className="dim"> — rank {results.rank.id} earned a new glyph</span>
                        </motion.div>
                    )}
                    <footer className="results__actions">
                        <Action intent="confirm" keys="space" className="results__next">
                            next lock
                        </Action>
                        {cost !== null && (
                            <Action
                                intent="extend"
                                keys="e"
                                className="results__extend"
                                data-extend-hint
                                data-ready={bits >= cost || undefined}
                            >
                                extend → {length + 1}
                                <span className="meter">
                                    <span style={{ transform: `scaleX(${Math.min(1, bits / cost)})` }} />
                                </span>
                                <span className="dim">
                                    {Math.min(bits, cost)}/{cost}b
                                </span>
                            </Action>
                        )}
                        <Action intent="inventory" keys="i">
                            inventory
                        </Action>
                    </footer>
                </motion.div>
            )}
        </AnimatePresence>
    )
}
