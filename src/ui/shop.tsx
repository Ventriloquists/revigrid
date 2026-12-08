import { useValue } from '@legendapp/state/react'
import { motion } from 'motion/react'
import { useState } from 'react'

import { COLORS, LENGTH, gameText, type Cost } from '../game/data'

import { Action, Key } from './hud.tsx'
import { useLocale } from './locale'

import { dispatch, shopItems, type ShopItem } from '@/game/controller.ts'
import { canAfford } from '@/game/rules.ts'
import { isGilded, meta$, ui$, type Display } from '@/game/store.ts'

/** Glyphs shown per cartridge face; larger sets show a remainder count. */
const PREVIEW = 20

const Crown = () => {
    const { text } = useLocale()
    const [placement] = useState(() => ({
        left: `${15 + Math.random() * 70}%`,
        rotate: `${(Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 8)}deg`,
    }))
    return (
        <span className="card__crown" style={placement} role="img" aria-label={text('all glyphs matched', 'Alle Glyphen getroffen')}>
            👑
        </span>
    )
}

const CostLine = ({ cost, wallet }: { cost: Cost; wallet: Display }) => {
    const { language } = useLocale()
    return (
        <span className="cost">
            {COLORS.filter((color) => cost[color]).map((color) => (
                <span key={color} className="cost__item" data-tint={color} data-short={wallet[color] < cost[color]! || undefined}>
                    <i className="cost__coin" role="img" aria-label={gameText(color, language)} />
                    {cost[color]}
                </span>
            ))}
        </span>
    )
}

const stateOf = (item: ShopItem, wallet: Display) => {
    if (item.kind === 'set') {
        if (item.owned) return 'owned'
        return canAfford(wallet, item.cost) ? 'ready' : 'short'
    }
    if (item.kind === 'extend') {
        if (item.cost === null) return 'owned'
        return wallet.bits >= item.cost ? 'ready' : 'short'
    }
    return 'ready'
}

const Card = ({ item, index, selected, wallet }: { item: ShopItem; index: number; selected: boolean; wallet: Display }) => {
    const { language, text } = useLocale()
    const armed = useValue(ui$.resetArmed)
    const pool = useValue(meta$.pool)
    const gilded = useValue(() => item.kind === 'set' && isGilded(item.set))
    const unlocked = item.kind === 'set' ? item.set.glyphs.filter((glyph) => pool.includes(glyph)).length : 0
    const state = stateOf(item, wallet)
    const head =
        item.kind === 'set'
            ? gameText(item.set.id, language)
            : item.kind === 'extend'
              ? text('extend', 'erweitern')
              : text('reset', 'zurücksetzen')
    return (
        <li
            className="card"
            data-shop-row={index}
            data-kind={item.kind}
            data-selected={selected || undefined}
            data-state={state}
            data-mastered={gilded || undefined}
        >
            <header className="card__head">
                <span>{head}</span>
                {item.kind === 'set' && (
                    <span className={unlocked === item.set.glyphs.length ? 'card__gilded' : 'dim'}>
                        {unlocked}/{item.set.glyphs.length}
                    </span>
                )}
            </header>
            {gilded && <Crown />}
            <div className="card__face">
                {item.kind === 'set' &&
                    item.set.glyphs.slice(0, PREVIEW).map((glyph) => (
                        <span key={glyph} data-in-pool={pool.includes(glyph) || undefined}>
                            {glyph}
                        </span>
                    ))}
                {item.kind === 'set' && item.set.glyphs.length > PREVIEW && (
                    <span className="card__more">+{item.set.glyphs.length - PREVIEW}</span>
                )}
                {item.kind === 'extend' && (
                    <span className="card__big">
                        {item.from}
                        <i>→</i>
                        {Math.min(item.from + 1, LENGTH.max)}
                    </span>
                )}
                {item.kind === 'reset' && <span className="card__big">↺</span>}
            </div>
            <footer className="card__foot">
                {item.kind === 'set' &&
                    (item.owned ? (
                        <span className="ok">{text('installed', 'installiert')}</span>
                    ) : (
                        <CostLine cost={item.cost} wallet={wallet} />
                    ))}
                {item.kind === 'extend' &&
                    (item.cost === null ? (
                        <span className="dim">{text('max length', 'Maximallänge')}</span>
                    ) : (
                        <span className="cost__item" data-tint="ink" data-short={wallet.bits < item.cost || undefined}>
                            <i className="cost__coin" role="img" aria-label={text('bits', 'Bits')} />
                            {item.cost}
                        </span>
                    ))}
                {item.kind === 'reset' && (
                    <span className={armed ? 'bad' : 'dim'}>
                        {armed ? text('again to wipe', 'Löschen bestätigen') : text('wipe save', 'Spielstand löschen')}
                    </span>
                )}
            </footer>
            {item.kind === 'set' && item.owned && <span className="card__stamp">{text('owned', 'im Besitz')}</span>}
            <button type="button" className="card__select" aria-label={head} tabIndex={-1} onClick={() => dispatch('select', index)} />
        </li>
    )
}

export const Shop = () => {
    const { text } = useLocale()
    const selected = useValue(ui$.shop)
    const wallet = useValue(ui$.display)
    useValue(meta$)
    const items = shopItems()
    return (
        <motion.div
            className="overlay overlay--shop"
            onClick={(event) => {
                if (event.target === event.currentTarget && ui$.phase.peek() === 'shop') dispatch('back')
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
        >
            <motion.section
                className="panel shop"
                initial={{ y: 24, opacity: 0, scale: 0.98 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ y: 12, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 600, damping: 38 }}
            >
                <header className="panel__title">
                    <span>
                        <b>{text('inventory', 'Inventar')}</b> · {text('glyph cartridges', 'Glyphenmodule')}
                    </span>
                    <span className="dim">
                        {text('new glyphs enter the pool on S/A ranks', 'Mit Rang S oder A kommen neue Glyphen in den Vorrat')}
                    </span>
                </header>
                <ol className="shop__grid">
                    {items.map((item, index) => (
                        <Card
                            key={item.kind === 'set' ? item.set.id : item.kind}
                            item={item}
                            index={index}
                            selected={index === selected}
                            wallet={wallet}
                        />
                    ))}
                </ol>
                <footer className="shop__foot">
                    <span>
                        <Key>← → ↑ ↓</Key>
                        {text('browse', 'blättern')}
                    </span>
                    <Action intent="confirm" keys="enter">
                        {text('acquire', 'kaufen')}
                    </Action>
                    <Action intent="back" keys="esc">
                        {text('close', 'schließen')}
                    </Action>
                </footer>
            </motion.section>
        </motion.div>
    )
}
