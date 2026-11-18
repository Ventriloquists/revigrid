import { useValue } from '@legendapp/state/react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'

import { Backdrop, Footer, Header, Key } from './hud.tsx'
import { Machine } from './machine.tsx'
import { Shop } from './shop.tsx'

import { dispatch } from '@/game/controller.ts'
import { meta$, round$, ui$ } from '@/game/store.ts'
import { particles } from '@/fx/particles.ts'
import { installInput } from '@/input/input.ts'

import '@/fx/director.ts'
import './styles.css'

const Overlay = ({ children, label }: { children: React.ReactNode; label: string }) => (
    <motion.div
        className="overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: 0.2 } }}
        onPointerDown={() => dispatch('any')}
        aria-label={label}
    >
        <motion.section
            className="panel splash"
            initial={{ y: 16, scale: 0.97 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: -12, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 520, damping: 32 }}
        >
            {children}
        </motion.section>
    </motion.div>
)

const attachParticles = (el: HTMLCanvasElement | null) => particles.attach(el)

const LOGO = ['R', 'E', 'V', 'I', 'G', 'R', 'I', 'D']

const Boot = () => {
    const solved = useValue(meta$.solved)
    const best = useValue(meta$.bestStreak)
    return (
        <Overlay label="start">
            <header className="panel__title">
                <span>revigrid</span>
                <span className="dim">v0.1</span>
            </header>
            <div className="splash__body">
                <div className="splash__logo">
                    {LOGO.map((glyph, i) => (
                        <span key={`${glyph}${i}`} style={{ animationDelay: `${i * 70}ms` }}>
                            {glyph}
                        </span>
                    ))}
                </div>
                <p className="dim">
                    <span className="kw">{'//'}</span> shift the columns until the selection row spells the target. turn the key.
                </p>
                <ul className="splash__rules">
                    <li>
                        <Key>← →</Key> pick a column <Key>↑ ↓</Key> shift it <Key>space</Key> turn
                    </li>
                    <li>faster turns pay more bits and unlock new glyphs</li>
                    <li>
                        align matching <i className="swatch" data-tint="rose" />
                        <i className="swatch" data-tint="mint" />
                        <i className="swatch" data-tint="sky" />
                        <i className="swatch" data-tint="amber" /> colors for hands — pair, three, flush, spectrum…
                    </li>
                    <li>turning a misaligned lock jams it: +1.5s and your streak breaks</li>
                </ul>
                {solved > 0 && (
                    <p className="dim">
                        {solved} locks opened · best streak {best}
                    </p>
                )}
                <div className="splash__cta">
                    <span className="blink">▮</span> press any key
                </div>
            </div>
        </Overlay>
    )
}

const Pause = () => (
    <Overlay label="paused">
        <header className="panel__title">
            <span>paused</span>
            <span className="dim">timer halted</span>
        </header>
        <div className="splash__body">
            <div className="splash__cta">
                <span className="blink">▮</span> press any key to resume
            </div>
        </div>
    </Overlay>
)

export const App = () => {
    const phase = useValue(ui$.phase)
    const cols = useValue(() => round$.columns.get()?.length ?? meta$.length.get())
    useEffect(() => installInput(), [])
    return (
        <div className="app" data-phase={phase} style={{ '--cols': cols } as React.CSSProperties}>
            <Backdrop />
            <Header />
            <main className="stage">
                <Machine />
            </main>
            <Footer />
            <AnimatePresence>
                {phase === 'boot' && <Boot key="boot" />}
                {phase === 'paused' && <Pause key="pause" />}
                {phase === 'shop' && <Shop key="shop" />}
            </AnimatePresence>
            <canvas className="particles" ref={attachParticles} />
        </div>
    )
}
