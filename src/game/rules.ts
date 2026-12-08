import {
    COLORS,
    COLUMN,
    EXTEND_COST,
    GROUP_HANDS,
    LENGTH,
    LINK_BONUS,
    RANKS,
    ROW_HANDS,
    SCORING,
    SETS,
    type ColorId,
    type Cost,
    type Rank,
    type Tint,
    type Wallet,
} from './data.ts'

export type Cell = { glyph: string; tint: Tint }
export type Lock = { target: string[]; columns: Cell[][]; height: number; par: number }

export const rand = Math.random
export const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)]!
export const shuffle = <T>(list: readonly T[]): T[] => {
    const out = [...list]
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1))
        const swap = out[i]!
        out[i] = out[j]!
        out[j] = swap
    }
    return out
}
const weighted = <T>(entries: readonly (readonly [T, number])[]): T => {
    let roll = rand() * entries.reduce((sum, [, w]) => sum + w, 0)
    for (const [value, w] of entries) if ((roll -= w) <= 0) return value
    return entries.at(-1)![0]
}
export const completedGlyphs = (progress: readonly string[]) => {
    const seen = new Set(progress)
    return new Set(SETS.filter((set) => set.glyphs.every((glyph) => seen.has(glyph))).flatMap((set) => set.glyphs))
}

const glyphValue = new Map(SETS.flatMap((set) => set.glyphs.map((glyph) => [glyph, set.value] as const)))

export const columnHeight = (pool: number) =>
    Math.min(COLUMN.maxHeight, COLUMN.minHeight + Math.floor(Math.max(0, pool - 6) / COLUMN.poolPerCell))

export const parTime = (length: number, height: number) =>
    (SCORING.parBase + length * (SCORING.parPerColumn + SCORING.parPerCell * height)) * 1000

export const rankFor = (time: number, par: number): Rank => RANKS.find((rank) => time / par <= rank.max) ?? RANKS.at(-1)!

export const poolFactor = (pool: readonly string[]) =>
    1 + SCORING.poolFactorPerValue * Math.max(0, pool.reduce((sum, glyph) => sum + (glyphValue.get(glyph) ?? 1), 0) - 6)

export const streakFactor = (streak: number) => 1 + SCORING.streakStep * Math.min(streak, SCORING.streakCap)

export const extendCost = (length: number) => (length < LENGTH.max ? (EXTEND_COST[length + 1] ?? null) : null)

export const canAfford = (wallet: Wallet, cost: Cost) => COLORS.every((color) => wallet[color] >= (cost[color] ?? 0))

export const generateLock = (length: number, pool: readonly string[]): Lock => {
    const height = columnHeight(pool.length)
    const boosted = completedGlyphs(pool)
    const target = pool.length >= length ? shuffle(pool).slice(0, length) : Array.from({ length }, () => pick(pool))
    const columns = target.map((glyph) => {
        const decoys = pool.filter((other) => other !== glyph)
        const count = Math.min(weighted(COLUMN.instances), height - 1)
        const slots = shuffle(Array.from({ length: height }, (_, i) => i).filter((i) => i > 0 || rand() < COLUMN.topChance))
        const positions = new Set(slots.slice(0, count))
        // Target copies draw without replacement: normally four of the five choices are colored.
        const tints = shuffle<Tint>(boosted.has(glyph) ? COLORS : ['ink', ...COLORS])
        let instance = 0
        return Array.from({ length: height }, (_, i): Cell => {
            if (positions.has(i)) return { glyph, tint: tints[instance++ % tints.length]! }
            const decoy = decoys.length > 0 ? pick(decoys) : glyph
            const colorChance = (1 - COLUMN.inkChance) * (boosted.has(decoy) ? 2 : 1)
            return { glyph: decoy, tint: rand() < colorChance ? pick(COLORS) : 'ink' }
        })
    })
    if (columns.every((column, i) => column[0]!.glyph === target[i])) return generateLock(length, pool)
    return { target, columns, height, par: parTime(length, height) }
}

export type HandHit = { id: string; label: string; tint: Tint; colors: Partial<Wallet>; bits: number; cells: number[] }

/** `row` holds the tint of each set column, `null` for unset columns. */
export const evaluateHands = (row: readonly (Tint | null)[]): HandHit[] => {
    const hits: HandHit[] = []
    const groups = new Map<ColorId, number[]>()
    for (const [i, tint] of row.entries()) {
        if (tint && tint !== 'ink') groups.set(tint, [...(groups.get(tint) ?? []), i])
    }
    for (const [color, cells] of groups) {
        const hand = GROUP_HANDS[cells.length]
        if (!hand?.pay) continue
        hits.push({ id: `group-${color}`, label: hand.label, tint: color, colors: { [color]: hand.pay }, bits: 0, cells })
        const span = cells.at(-1)! - cells[0]!
        if (span === cells.length - 1)
            hits.push({ id: `link-${color}`, label: 'linked', tint: color, colors: { [color]: LINK_BONUS }, bits: 0, cells })
    }
    if (row.includes(null)) return hits

    const shape = {
        length: row.length,
        sizes: Array.from(groups.values(), (cells) => cells.length),
        colors: groups.size,
        inkOnly: groups.size === 0,
    }
    const matched = ROW_HANDS.filter((hand) => hand.test(shape))
    const superseded = new Set(matched.flatMap((hand) => hand.over ?? []))
    const all = row.map((_, i) => i)
    for (const hand of matched) {
        if (superseded.has(hand.id)) continue
        const colors = hand.eachColor ? Object.fromEntries(Array.from(groups.keys(), (color) => [color, 1])) : {}
        const tint = shape.sizes.length === 1 ? groups.keys().next().value! : 'ink'
        hits.push({ id: hand.id, label: hand.label, tint, colors, bits: hand.bits(row.length), cells: all })
    }
    return hits
}

export type Settlement = {
    time: number
    par: number
    rank: Rank
    base: number
    speed: number
    pool: number
    streak: number
    streakFactor: number
    handBits: number
    bits: number
    colors: Wallet
    hands: HandHit[]
}

export const settle = (input: {
    time: number
    par: number
    length: number
    pool: readonly string[]
    streak: number
    row: Tint[]
}): Settlement => {
    const rank = rankFor(input.time, input.par)
    const streak = rank.good ? input.streak + 1 : 0
    const hands = evaluateHands(input.row)
    const colors = Object.fromEntries(COLORS.map((color) => [color, 0])) as Wallet
    for (const hit of hands) for (const color of COLORS) colors[color] += hit.colors[color] ?? 0
    const handBits = hands.reduce((sum, hit) => sum + hit.bits, 0)
    const base = input.length * SCORING.bitsPerColumn
    const pool = poolFactor(input.pool)
    const multiplier = streakFactor(streak)
    const bits = Math.max(1, Math.round(base * rank.speed * pool * multiplier)) + handBits
    return { ...input, rank, base, speed: rank.speed, pool, streak, streakFactor: multiplier, handBits, bits, colors, hands }
}
