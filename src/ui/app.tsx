import { useValue } from '@legendapp/state/react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'

import { Backdrop, Footer, Header, Key } from './hud.tsx'
import { useLocale } from './locale.ts'
import { Machine } from './machine.tsx'
import { Shop } from './shop.tsx'

import { particles } from '@/fx/particles.ts'
import { dispatch } from '@/game/controller.ts'
import { meta$, round$, ui$ } from '@/game/store.ts'
import { device$ } from '@/input/device.ts'
import { installInput } from '@/input/input.ts'

import '@/fx/director.ts'
import './styles.css'

const Overlay = ({ children, label }: { children: React.ReactNode; label: string }) => (
    <motion.div
        className="overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: 0.2 } }}
        onClick={() => dispatch('any')}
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

const Boot = ({ help }: { help: boolean }) => {
    const { text } = useLocale()
    const mobile = useValue(device$) === 'mobile'
    const solved = useValue(meta$.solved)
    const best = useValue(meta$.bestStreak)
    return (
        <Overlay label={help ? text('help', 'Hilfe') : text('start', 'Start')}>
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
                    <span className="kw">{'//'}</span>{' '}
                    {text(
                        'shift each column until the row in the center matches the target.',
                        'Verschiebe jede Spalte bis die Auswahlreihe der Zielreihe gleicht.'
                    )}
                </p>
                <ul className="splash__rules">
                    {mobile ? (
                        <li style={{ fontWeight: 600 }}>
                            text( 'Drag a column up or down. When all columns match, tap Open to finish.', 'Ziehe eine Spalte nach oben
                            oder unten. Sobald alle Spalten stimmen, tippe auf Aufschließen.' )
                        </li>
                    ) : (
                        <>
                            <li style={{ fontWeight: 600 }}>
                                {text('pick a column with', 'Spalte wählen mit')} <Key>← →</Key>
                                {text('and shift it with', 'und mit')} <Key>↑ ↓</Key>
                                {text(' to match the target.', 'verschieben um die Auswahlreihe der Zielreihe anzugleichen.')}
                            </li>
                            <li style={{ fontWeight: 600 }}>
                                {text('press', 'Drücke')} <Key>space</Key>
                                {text('or', 'oder')} <Key>enter</Key>{' '}
                                {text(
                                    'when all columns match to open the lock.',
                                    'sobald alle Spalten stimmen zum Öffnen des Schlosses.'
                                )}
                            </li>
                        </>
                    )}
                    <li>
                        {text(
                            'open locks faster to earn more bits and unlock new glyphs',
                            'Öffne Schlösser schneller, um mehr Bits zu verdienen und neue Glyphen freizuschalten.'
                        )}
                    </li>
                    <li>
                        {text('align matching', 'Kombiniere')} <i className="swatch" data-tint="rose" />
                        <i className="swatch" data-tint="mint" />
                        <i className="swatch" data-tint="sky" />
                        <i className="swatch" data-tint="amber" />{' '}
                        {text(
                            'colors for hands — pair, three, flush, spectrum…',
                            'Farben für Kombinationen wie Paar, Drilling, Flush oder Spektrum.'
                        )}
                    </li>
                    <li>
                        {text(
                            'try to open a misaligned lock and it jams: +1.5s and your streak breaks',
                            'Versuchst du zu früh aufzuschließen, klemmt das Schloss: Du verlierst 1,5 s und deine Serie endet.'
                        )}
                    </li>
                </ul>
                {solved > 0 && (
                    <p className="dim">
                        {text(`${solved} locks opened · best streak ${best}`, `Geöffnete Schlösser: ${solved} · Beste Serie: ${best}`)}
                    </p>
                )}
                <div className="splash__cta">
                    <span className="blink">▮</span>{' '}
                    {mobile
                        ? help
                            ? text('tap to return', 'Zum Zurückkehren tippen')
                            : text('tap to start', 'Zum Starten tippen')
                        : text('press any key', 'Beliebige Taste drücken')}
                </div>
            </div>
        </Overlay>
    )
}

const Pause = () => {
    const { text } = useLocale()
    const mobile = useValue(device$) === 'mobile'
    return (
        <Overlay label={text('paused', 'Pause')}>
            <header className="panel__title">
                <span>{text('paused', 'Pause')}</span>
                <span className="dim">{text('timer halted', 'Uhr angehalten')}</span>
            </header>
            <div className="splash__body">
                <div className="splash__cta">
                    <span className="blink">▮</span>{' '}
                    {mobile
                        ? text('tap to resume', 'Zum Fortsetzen tippen')
                        : text('press any key to resume', 'Zum Fortsetzen eine beliebige Taste drücken')}
                </div>
            </div>
        </Overlay>
    )
}

export const App = () => {
    const phase = useValue(ui$.phase)
    const help = !!useValue(ui$.help)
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
                {(phase === 'boot' || help) && <Boot key="boot" help={help} />}
                {!help && phase === 'paused' && <Pause key="pause" />}
                {!help && phase === 'shop' && <Shop key="shop" />}
            </AnimatePresence>
            <canvas className="particles" ref={attachParticles} />
        </div>
    )
}
