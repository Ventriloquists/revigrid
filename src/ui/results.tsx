import { useValue } from '@legendapp/state/react'
import { AnimatePresence, motion } from 'motion/react'

import { Action, HandChip } from './hud.tsx'
import { useLocale } from './locale'

import { extendCost } from '@/game/rules.ts'
import { meta$, ui$ } from '@/game/store.ts'

/** Advances in discrete rows like a receipt printer head. */
const printed = (t: number) => Math.floor(t * 9) / 9

const line = {
    hidden: { opacity: 0, x: -6 },
    shown: { opacity: 1, x: 0 },
}

export const Results = () => {
    const { language, text } = useLocale()
    const fixed = (value: number, digits: number) =>
        value.toLocaleString(language, {
            minimumFractionDigits: digits,
            maximumFractionDigits: digits,
            useGrouping: false,
        })
    const seconds = (ms: number) => `${fixed(ms / 1000, 2)}${text('s', ' s')}`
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
                            {text('lock', 'Schloss')}
                            <span className="dim">#</span>
                            {String(results.lock).padStart(4, '0')} <span className="ok">{text('opened', 'geöffnet')}</span>
                        </span>
                        {results.record && <span className="badge">{text('new best', 'neue Bestzeit')}</span>}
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
                                <dt>{text('time', 'Zeit')}</dt>
                                <dd>
                                    {seconds(results.time)}{' '}
                                    <span className="dim">
                                        / {text('par', 'Soll')} {seconds(results.par)}
                                    </span>
                                    {results.jams > 0 && (
                                        <span className="bad">
                                            {' '}
                                            · {results.jams} {results.jams === 1 ? text('jam', 'Blockade') : text('jams', 'Blockaden')}
                                        </span>
                                    )}
                                </dd>
                            </motion.div>
                            <motion.div variants={line}>
                                <dt>{text('bits', 'Bits')}</dt>
                                <dd className="formula">
                                    {results.base}
                                    <i>{text('base', 'Basis')}</i> × {fixed(results.speed, 1)}
                                    <i>{text('speed', 'Tempo')}</i> × {fixed(results.pool, 2)}
                                    <i>{text('pool', 'Vorrat')}</i> × {fixed(results.streakFactor, 1)}
                                    <i>
                                        {text('streak', 'Serie')} {results.streak}
                                    </i>
                                    {results.handBits > 0 && (
                                        <>
                                            {' '}
                                            + {results.handBits}
                                            <i>{text('hands', 'Hände')}</i>
                                        </>
                                    )}
                                </dd>
                            </motion.div>
                            <motion.div variants={line}>
                                <dt>{text('hands', 'Hände')}</dt>
                                <dd className="ledger__hands">
                                    {results.hands.length > 0 ? (
                                        results.hands.map((hit) => <HandChip key={hit.id} hit={hit} />)
                                    ) : (
                                        <span className="dim">{text('none', 'keine')}</span>
                                    )}
                                </dd>
                            </motion.div>
                            <motion.div variants={line} className="ledger__total">
                                <dt>{text('total', 'Summe')}</dt>
                                <dd>
                                    +{results.bits} {text('bits', 'Bits')}
                                </dd>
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
                            <span className="dim">
                                {' '}
                                — {text(`rank ${results.rank.id} earned a new glyph`, `Rang ${results.rank.id}: neue Glyphe erhalten`)}
                            </span>
                        </motion.div>
                    )}
                    <footer className="results__actions">
                        <Action intent="confirm" keys="space" className="results__next">
                            {text('next lock', 'nächstes Schloss')}
                        </Action>
                        {cost !== null && (
                            <Action
                                intent="extend"
                                keys="e"
                                className="results__extend"
                                data-extend-hint
                                data-ready={bits >= cost || undefined}
                            >
                                {text('extend', 'erweitern')} → {length + 1}
                                <span className="meter">
                                    <span style={{ transform: `scaleX(${Math.min(1, bits / cost)})` }} />
                                </span>
                                <span className="dim">
                                    {Math.min(bits, cost)}/{cost}b
                                </span>
                            </Action>
                        )}
                        <Action intent="inventory" keys="i">
                            {text('inventory', 'Inventar')}
                        </Action>
                    </footer>
                </motion.div>
            )}
        </AnimatePresence>
    )
}
