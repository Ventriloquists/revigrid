import { z } from 'zod'

import { COLORS, LENGTH, RENAMED_SETS, SETS, STARTER_POOL, STARTER_SET } from './data.ts'
import { shuffle } from './rules.ts'

const KEY = 'revigrid.save'
const VERSION = 1

const MetaSchema = z.object({
    version: z.literal(VERSION),
    bits: z.number().int().nonnegative(),
    colors: z.object(
        Object.fromEntries(COLORS.map((color) => [color, z.number().int().nonnegative()])) as Record<
            (typeof COLORS)[number],
            z.ZodNumber
        >
    ),
    length: z.number().int().min(LENGTH.min).max(LENGTH.max),
    owned: z.array(z.string()).min(1),
    pool: z.array(z.string()).min(2),
    streak: z.number().int().nonnegative(),
    bestStreak: z.number().int().nonnegative(),
    solved: z.number().int().nonnegative(),
    jams: z.number().int().nonnegative(),
    best: z.record(z.string(), z.number()),
    muted: z.boolean(),
})
export type Meta = z.infer<typeof MetaSchema>

export const freshMeta = (): Meta => ({
    version: VERSION,
    bits: 0,
    colors: { rose: 0, mint: 0, sky: 0, amber: 0 },
    length: LENGTH.min,
    owned: [STARTER_SET],
    pool: shuffle(SETS.find((set) => set.id === STARTER_SET)!.glyphs).slice(0, STARTER_POOL),
    streak: 0,
    bestStreak: 0,
    solved: 0,
    jams: 0,
    best: {},
    muted: false,
})

/** Remaps retired sets and drops glyphs no set provides anymore, topping the pool back up from owned sets. */
const migrate = (meta: Meta): Meta => {
    const owned = [...new Set(meta.owned.map((id) => RENAMED_SETS[id] ?? id))].filter((id) => SETS.some((set) => set.id === id))
    const available = SETS.filter((set) => owned.includes(set.id)).flatMap((set) => set.glyphs)
    const pool = meta.pool.filter((glyph) => available.includes(glyph))
    const missing = shuffle(available.filter((glyph) => !pool.includes(glyph)))
    return {
        ...meta,
        owned,
        pool: [...pool, ...missing.slice(0, Math.max(0, meta.pool.length - pool.length, STARTER_POOL - pool.length))],
    }
}

export const loadMeta = (): Meta => {
    try {
        const raw = globalThis.window.localStorage.getItem(KEY)
        const parsed = raw ? MetaSchema.safeParse(JSON.parse(raw)) : null
        if (parsed?.success) return migrate(parsed.data)
        if (parsed) console.warn('discarding invalid save', parsed.error)
    } catch (error) {
        console.warn('unable to read save', error)
    }
    return freshMeta()
}

const pending = { timer: 0 }
export const saveMeta = (meta: Meta) => {
    clearTimeout(pending.timer)
    pending.timer = setTimeout(() => {
        try {
            globalThis.window.localStorage.setItem(KEY, JSON.stringify(meta))
        } catch (error) {
            console.warn('unable to write save', error)
        }
    }, 250) as unknown as number
}
