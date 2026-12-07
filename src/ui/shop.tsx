import { useValue } from '@legendapp/state/react'
import { motion } from 'motion/react'

import { Action, Key } from './hud.tsx'

import { COLORS, LENGTH, type Cost } from '@/game/data.ts'
import { dispatch, shopItems, type ShopItem } from '@/game/controller.ts'
import { canAfford } from '@/game/rules.ts'
import { meta$, ui$, type Display } from '@/game/store.ts'

/** Glyphs shown per cartridge face; larger sets show a remainder count. */
const PREVIEW = 20

const CostLine = ({ cost, wallet }: { cost: Cost; wallet: Display }) => (
    <span className="cost">
        {COLORS.filter((color) => cost[color]).map((color) => (
            <span key={color} className="cost__item" data-tint={color} data-short={wallet[color] < cost[color]! || undefined}>
                <i className="cost__coin" />
                {cost[color]}
            </span>
        ))}
    </span>
)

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
    const armed = useValue(ui$.resetArmed)
    const pool = useValue(meta$.pool)
    const state = stateOf(item, wallet)
    const head = item.kind === 'set' ? item.set.id : item.kind
    return (
        <li
            className="card"
            data-shop-row={index}
            data-kind={item.kind}
            data-selected={selected || undefined}
            data-state={state}
            onPointerDown={() => dispatch('select', index)}
        >
            <header className="card__head">
                <span>{head}</span>
                {item.kind === 'set' && (
                    <span className="dim">
                        {item.set.glyphs.filter((glyph) => pool.includes(glyph)).length}/{item.set.glyphs.length}
                    </span>
                )}
            </header>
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
                    (item.owned ? <span className="ok">installed</span> : <CostLine cost={item.cost} wallet={wallet} />)}
                {item.kind === 'extend' &&
                    (item.cost === null ? (
                        <span className="dim">max length</span>
                    ) : (
                        <span className="cost__item" data-tint="ink" data-short={wallet.bits < item.cost || undefined}>
                            <i className="cost__coin" />
                            {item.cost}
                        </span>
                    ))}
                {item.kind === 'reset' && <span className={armed ? 'bad' : 'dim'}>{armed ? 'again to wipe' : 'wipe save'}</span>}
            </footer>
            {item.kind === 'set' && item.owned && <span className="card__stamp">owned</span>}
        </li>
    )
}

export const Shop = () => {
    const selected = useValue(ui$.shop)
    const wallet = useValue(ui$.display)
    useValue(meta$)
    const items = shopItems()
    return (
        <motion.div
            className="overlay overlay--shop"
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
                        <b>inventory</b> · glyph cartridges
                    </span>
                    <span className="dim">new glyphs enter the pool on S/A ranks</span>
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
                        <Key>← → ↑ ↓</Key>browse
                    </span>
                    <Action intent="confirm" keys="enter">
                        acquire
                    </Action>
                    <Action intent="back" keys="esc">
                        close
                    </Action>
                </footer>
            </motion.section>
        </motion.div>
    )
}
