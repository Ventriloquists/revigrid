import { useValue } from '@legendapp/state/react'
import { useMemo, type ReactNode } from 'react'

import { LanguagePicker } from './language-picker.tsx'
import { useLocale } from './locale.ts'

import { COLORS, PALETTE, gameText, type Tint } from '@/game/data.ts'
import { dispatch, pendingGlyphs, type Intent } from '@/game/controller.ts'
import type { HandHit } from '@/game/rules.ts'
import { meta$, ui$, type Phase } from '@/game/store.ts'

export const Key = ({ children }: { children: ReactNode }) => {
    const { language } = useLocale()
    const keys: Record<string, string> = { space: 'Leertaste', enter: 'Eingabe', 'any key': 'beliebige Taste' }
    return <kbd className="key">{language === 'de' && typeof children === 'string' ? (keys[children] ?? children) : children}</kbd>
}

/** A key hint that also works by pointer. It never takes focus, so Space/Enter can't re-trigger it. */
export const Action = ({
    intent,
    keys,
    children,
    ...rest
}: { intent: Intent; keys: string; children: ReactNode } & React.HTMLAttributes<HTMLButtonElement> &
    Record<`data-${string}`, unknown>) => (
    <button
        type="button"
        tabIndex={-1}
        {...rest}
        className={`action ${rest.className ?? ''}`}
        onPointerDown={(event) => {
            event.preventDefault()
            dispatch(intent)
        }}
    >
        <Key>{keys}</Key>
        {children}
    </button>
)

export const HandChip = ({ hit }: { hit: HandHit }) => {
    const { language } = useLocale()
    return (
        <span className="chip" data-tint={hit.tint}>
            <span className="chip__label">{gameText(hit.label, language)}</span>
            {Object.entries(hit.colors)
                .filter(([, n]) => n)
                .map(([color, n]) => (
                    <span key={color} className="chip__pay" style={{ color: PALETTE[color as Tint].fg }}>
                        +{n}
                        <i className="swatch" data-tint={color} />
                    </span>
                ))}
            {hit.bits > 0 && <span className="chip__pay">+{hit.bits}b</span>}
        </span>
    )
}

const Counter = ({ id }: { id: (typeof COLORS)[number] | 'bits' }) => {
    const value = useValue(() => ui$.display[id].get())
    const { language } = useLocale()
    return (
        <span className="wallet__item" data-hud={id} data-tint={id === 'bits' ? 'ink' : id} title={gameText(id, language)}>
            <i className="wallet__coin" />
            <span className="wallet__value">{value}</span>
        </span>
    )
}

export const Header = () => {
    return (
        <header className="topbar">
            <div className="brand-group">
                <span className="brand">
                    <i className="brand__mark">▦</i>revigrid
                </span>
                <LanguagePicker />
            </div>
            <div className="wallet">
                <Counter id="bits" />
                {COLORS.map((color) => (
                    <Counter key={color} id={color} />
                ))}
            </div>
        </header>
    )
}

/** Faint drifting field of the player's own pool glyphs; a single compositor-animated layer. */
export const Backdrop = () => {
    const pool = useValue(meta$.pool)
    const glyphs = useMemo(
        () =>
            Array.from({ length: 36 }, (_, i) => ({
                glyph: pool[i % pool.length]!,
                x: (i * 37 + 11) % 100,
                y: (i * 53 + 7) % 100,
                size: 28 + ((i * 29) % 5) * 14,
                turn: ((i * 47) % 30) - 15,
            })),
        [pool]
    )
    return (
        <div className="backdrop" aria-hidden>
            <div className="backdrop__field">
                {glyphs.map((item, i) => (
                    <span
                        key={i}
                        style={{
                            left: `${item.x}%`,
                            top: `${item.y}%`,
                            fontSize: item.size,
                            transform: `rotate(${item.turn}deg)`,
                        }}
                    >
                        {item.glyph}
                    </span>
                ))}
            </div>
        </div>
    )
}

/** `tap` is the intent a pointer press sends; hints without one are directional and display-only. */
type Hint = [keys: string, label: string, german: string, intents: string, tap?: Intent]
const INVENTORY: Hint = ['i', 'inventory', 'Inventar', 'inventory', 'inventory']
const STEER: Hint[] = [
    ['← →', 'column', 'Spalte', 'left right select'],
    ['↑ ↓', 'shift', 'verschieben', 'up down'],
    ['space', 'Open', 'Aufschließen', 'turn confirm', 'turn'],
    ['esc', 'pause', 'Pause', 'back', 'back'],
    INVENTORY,
]
const HINTS: Record<Phase, Hint[]> = {
    boot: [['any key', 'begin', 'starten', 'any', 'any']],
    dealing: STEER,
    play: STEER,
    paused: [['any key', 'resume', 'fortsetzen', 'any', 'any'], INVENTORY],
    turning: [],
    results: [['space', 'next', 'weiter', 'turn confirm', 'confirm'], ['e', 'extend', 'erweitern', 'extend', 'extend'], INVENTORY],
    shop: [
        ['← → ↑ ↓', 'browse', 'blättern', 'left right up down'],
        ['enter', 'acquire', 'kaufen', 'confirm turn select', 'confirm'],
        ['esc', 'close', 'schließen', 'back inventory', 'back'],
    ],
}

export const Footer = () => {
    const { text } = useLocale()
    const phase = useValue(ui$.phase)
    const help = useValue(ui$.help)
    const pool = useValue(meta$.pool)
    const muted = useValue(meta$.muted)
    const pending = useValue(() => {
        meta$.pool.get()
        meta$.owned.get()
        return pendingGlyphs().length
    })
    return (
        <footer className="statusbar">
            <div className="statusbar__hints">
                {(help ? [] : HINTS[phase]).map(([keys, label, german, intents, tap]) =>
                    tap ? (
                        <Action key={label} intent={tap} keys={keys} className="hint" data-hint={intents}>
                            {text(label, german)}
                        </Action>
                    ) : (
                        <span key={label} className="hint" data-hint={intents}>
                            <Key>{keys}</Key>
                            {text(label, german)}
                        </span>
                    )
                )}
                {!help && phase !== 'boot' && (
                    <Action intent="help" keys="?" className="hint" data-hint="help">
                        {text('help', 'Hilfe')}
                    </Action>
                )}
                <Action intent="mute" keys="m" className="hint" data-hint="mute">
                    {muted ? text('unmute', 'Ton an') : text('mute', 'Ton aus')}
                </Action>
            </div>
            <div className="pool">
                <span className="pool__label">{text('pool', 'Vorrat')}</span>
                <span className="pool__glyphs">
                    {pool.map((glyph) => (
                        <span key={glyph} className="pool__glyph" data-pool-glyph={glyph}>
                            {glyph}
                        </span>
                    ))}
                </span>
                <span className="dim">{pending > 0 ? `+${pending} ${text('locked', 'gesperrt')}` : ''}</span>
            </div>
        </footer>
    )
}
