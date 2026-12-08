import { z } from 'zod'

import { COLORS, LENGTH, RENAMED_SETS, SETS, STARTER_POOL, STARTER_SET } from './data.ts'
import { shuffle } from './rules.ts'
import { isLocalOrigin, requestProductionSave, SAVE_KEY, traceImport } from './save-bridge.ts'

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
    matched: z.array(z.string()).default([]),
    streak: z.number().int().nonnegative(),
    bestStreak: z.number().int().nonnegative(),
    solved: z.number().int().nonnegative(),
    jams: z.number().int().nonnegative(),
    best: z.record(z.string(), z.number()),
    muted: z.boolean(),
    /** A lock was in play when the save was last written; reloading forfeits it like a jam. */
    live: z.boolean().default(false),
})
export type Meta = z.infer<typeof MetaSchema>

export const freshMeta = (): Meta => ({
    version: VERSION,
    bits: 0,
    colors: { rose: 0, mint: 0, sky: 0, amber: 0 },
    length: LENGTH.min,
    owned: [STARTER_SET],
    pool: shuffle(SETS.find((set) => set.id === STARTER_SET)!.glyphs).slice(0, STARTER_POOL),
    matched: [],
    streak: 0,
    bestStreak: 0,
    solved: 0,
    jams: 0,
    best: {},
    muted: false,
    live: false,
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
        matched: [...new Set(meta.matched.filter((glyph) => pool.includes(glyph)))],
        pool: [...pool, ...missing.slice(0, Math.max(0, meta.pool.length - pool.length, STARTER_POOL - pool.length))],
    }
}

const decodeSave = (raw: string): Meta => {
    const meta = MetaSchema.parse(JSON.parse(raw))
    const migrated = migrate(meta.live ? { ...meta, streak: 0, live: false } : meta)
    if (new Set(migrated.pool).size < 2) throw new Error('Save requires at least two distinct playable glyphs')
    return migrated
}

const persistMeta = (meta: Meta) => globalThis.window.localStorage.setItem(SAVE_KEY, JSON.stringify(meta))

export const loadMeta = async (): Promise<Meta> => {
    const loopback = isLocalOrigin(location.origin)
    const topLevel = globalThis.window === window.top
    const diagnostics = loopback || import.meta.env.DEV
    if (diagnostics) traceImport('Startup', { origin: location.origin, dev: import.meta.env.DEV, loopback, topLevel })
    try {
        const storage = globalThis.window.localStorage
        const raw = storage.getItem(SAVE_KEY)
        const local = raw === null ? null : decodeSave(raw)
        const eligible = !local || (local.bits < 1000 && COLORS.every((color) => local.colors[color] === 0))
        const attempt = eligible && import.meta.env.DEV && topLevel && loopback
        if (diagnostics)
            traceImport(attempt ? 'Attempting import' : 'Skipping import', {
                localSavePresent: raw !== null,
                bits: local?.bits,
                colors: local?.colors,
                eligible,
            })
        if (attempt) {
            const remote = await requestProductionSave()
            const latest = storage.getItem(SAVE_KEY)
            if (latest !== raw) {
                traceImport('Local save changed during request; using latest local state')
                return latest === null ? freshMeta() : decodeSave(latest)
            }
            if (remote !== null) {
                try {
                    const imported = decodeSave(remote)
                    persistMeta(imported)
                    traceImport('Production save validated and persisted locally', { bits: imported.bits, colors: imported.colors })
                    return imported
                } catch (error) {
                    console.warn('[ReviGrid save import] Could not decode or persist received save', error)
                }
                traceImport(local ? 'Keeping local save' : 'Starting fresh')
            }
        }
        return local ?? freshMeta()
    } catch (error) {
        console.warn('[ReviGrid save import] Local save read failed; starting fresh', error)
    }
    return freshMeta()
}

const pending = { timer: 0, meta: null as Meta | null }

export const exportSave = (meta: Meta) =>
    btoa(Array.from(new TextEncoder().encode(JSON.stringify(meta)), (byte) => String.fromCodePoint(byte)).join(''))

export const importSave = (state: string): Meta => {
    const bytes = Uint8Array.from(atob(state), (char) => char.codePointAt(0)!)
    const meta = decodeSave(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    persistMeta(meta)
    clearTimeout(pending.timer)
    pending.meta = null
    return meta
}

/** Writes a debounced save immediately; called when the page may be discarded. */
export const flushMeta = () => {
    clearTimeout(pending.timer)
    if (!pending.meta) return
    try {
        persistMeta(pending.meta)
    } catch (error) {
        console.warn('unable to write save', error)
    }
    pending.meta = null
}

export const saveMeta = (meta: Meta) => {
    clearTimeout(pending.timer)
    pending.meta = meta
    pending.timer = setTimeout(flushMeta, 250) as unknown as number
}
