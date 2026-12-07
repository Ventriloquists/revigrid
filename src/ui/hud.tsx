import { useValue } from '@legendapp/state/react'
import { useMemo, type ReactNode } from 'react'

import { COLORS, PALETTE, type Tint } from '@/game/data.ts'
import { dispatch, pendingGlyphs, type Intent } from '@/game/controller.ts'
import type { HandHit } from '@/game/rules.ts'
import { meta$, ui$, type Phase } from '@/game/store.ts'

export const Key = ({ children }: { children: ReactNode }) => <kbd className="key">{children}</kbd>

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

export const HandChip = ({ hit }: { hit: HandHit }) => (
    <span className="chip" data-tint={hit.tint}>
        <span className="chip__label">{hit.label}</span>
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

const Counter = ({ id }: { id: (typeof COLORS)[number] | 'bits' }) => {
    const value = useValue(() => ui$.display[id].get())
    return (
        <span className="wallet__item" data-hud={id} data-tint={id === 'bits' ? 'ink' : id} title={id}>
            <i className="wallet__coin" />
            <span className="wallet__value">{value}</span>
        </span>
    )
}

export const Header = () => (
    <header className="topbar">
        <span className="brand">
            <i className="brand__mark">▦</i>revigrid
        </span>
        <div className="wallet">
            <Counter id="bits" />
            {COLORS.map((color) => (
                <Counter key={color} id={color} />
            ))}
        </div>
    </header>
)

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
type Hint = [keys: string, label: string, intents: string, tap?: Intent]
const INVENTORY: Hint = ['i', 'inventory', 'inventory', 'inventory']
const STEER: Hint[] = [
    ['← →', 'column', 'left right select'],
    ['↑ ↓', 'shift', 'up down'],
    ['space', 'turn', 'turn', 'turn'],
    ['esc', 'pause', 'back', 'back'],
    INVENTORY,
]
const HINTS: Record<Phase, Hint[]> = {
    boot: [['any key', 'begin', 'any', 'any']],
    dealing: STEER,
    play: STEER,
    paused: [['any key', 'resume', 'any', 'any'], INVENTORY],
    turning: [],
    results: [['space', 'next', 'turn confirm', 'confirm'], ['e', 'extend', 'extend', 'extend'], INVENTORY],
    shop: [
        ['← → ↑ ↓', 'browse', 'left right up down'],
        ['enter', 'acquire', 'confirm turn select', 'confirm'],
        ['esc', 'close', 'back inventory', 'back'],
    ],
}

export const Footer = () => {
    const phase = useValue(ui$.phase)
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
                {HINTS[phase].map(([keys, label, intents, tap]) =>
                    tap ? (
                        <Action key={label} intent={tap} keys={keys} className="hint" data-hint={intents}>
                            {label}
                        </Action>
                    ) : (
                        <span key={label} className="hint" data-hint={intents}>
                            <Key>{keys}</Key>
                            {label}
                        </span>
                    )
                )}
                <Action intent="mute" keys="m" className="hint" data-hint="mute">
                    {muted ? 'unmute' : 'mute'}
                </Action>
            </div>
            <div className="pool">
                <span className="pool__label">pool</span>
                <span className="pool__glyphs">
                    {pool.map((glyph) => (
                        <span key={glyph} className="pool__glyph" data-pool-glyph={glyph}>
                            {glyph}
                        </span>
                    ))}
                </span>
                <span className="dim">{pending > 0 ? `+${pending} locked` : ''}</span>
            </div>
        </footer>
    )
}
