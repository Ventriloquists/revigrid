export const COLORS = ['rose', 'mint', 'sky', 'amber'] as const
export type ColorId = (typeof COLORS)[number]
export type Tint = ColorId | 'ink'
export const TINTS: readonly Tint[] = ['ink', ...COLORS]
export type Wallet = Record<ColorId, number>
export type Cost = Partial<Wallet>

export const PALETTE: Record<Tint, { fg: string; bg: string; mid: string }> = {
    ink: { fg: '#2b2e35', bg: '#ffffff', mid: '#a4a9b2' },
    rose: { fg: '#b44d68', bg: '#fce9ee', mid: '#efa7b8' },
    mint: { fg: '#2c8763', bg: '#e3f5ec', mid: '#8fd6b3' },
    sky: { fg: '#3a6cad', bg: '#e6effb', mid: '#9fc1ee' },
    amber: { fg: '#a06b18', bg: '#fcf1dc', mid: '#eec47a' },
}

export const UI_COLORS = {
    bg: '#f5f5f2',
    panel: '#fbfbf9',
    line: '#dfe0e3',
    lineStrong: '#c6c9cf',
    ink: '#2b2e35',
    dim: '#868b95',
    faint: '#b8bcc3',
    ok: '#3a9f74',
    bad: '#d4566d',
}

export type GlyphSet = {
    id: string
    glyphs: readonly string[]
    cost: Cost
    /** Difficulty weight per glyph; feeds the pool payout factor. */
    value: number
}

const segmenter = new Intl.Segmenter()
const g = (s: string) => Array.from(segmenter.segment(s), ({ segment }) => segment)

export const SETS: readonly GlyphSet[] = [
    { id: 'latin', glyphs: g('ABCDEFGHJKLMNPRSTUVWXYZ'), cost: {}, value: 1 },
    { id: 'digits', glyphs: g('23456789'), cost: { mint: 4 }, value: 1 },
    { id: 'sigils', glyphs: g('@#$%&?§¶'), cost: { rose: 5 }, value: 1.2 },
    { id: 'syntax', glyphs: g('+−×÷=≠<>±~()[]{}⟨⟩«»'), cost: { sky: 7, amber: 7 }, value: 1.3 },
    { id: 'greek', glyphs: g('αβγδλμπσφψωΣΔΩξθ'), cost: { rose: 6, sky: 6 }, value: 1.4 },
    { id: 'arrows', glyphs: g('←→↑↓↔↕⇐⇒↺↻'), cost: { mint: 8, amber: 6 }, value: 1.6 },
    { id: 'shapes', glyphs: g('◆◇●○■□▲△▼▽★☆'), cost: { rose: 6, mint: 6, sky: 6, amber: 6 }, value: 1.6 },
    { id: 'logic', glyphs: g('∀∃∅∈∉∩∪⊂⊃∧∨¬⊢⊤⊥'), cost: { sky: 12, mint: 8 }, value: 1.8 },
    { id: 'box', glyphs: g('┌┐└┘├┤┬┴┼─│═'), cost: { amber: 12, rose: 10 }, value: 2.2 },
    // Emoji Iosevka also covers (🙃 ✅ ❌ ⚡) are excluded so every entry renders from the color emoji font.
    {
        id: 'emoji',
        glyphs: g(
            '😭💯😂🤣😅🥲😢🥹😍🥰😘😎🤔😏😬🫠🤯😱😤😡🥺🙄😴🤡💀👻👀🔥✨💅🙏👍👏🤝💪🫶💖💔🎉🗿🤌🐐🚀🌚🧢❗🤠🥳😇🤓🫡🤪😵🥵🥶🤑🤐🫣🤭😳💩👽🤖🎯💎🍕🌈☕🧠👑🍀'
        ),
        cost: { rose: 15, mint: 15, sky: 15, amber: 15 },
        value: 3,
    },
]

/** Retired set ids mapped to their successors, applied when loading older saves. */
export const RENAMED_SETS: Record<string, string> = { operators: 'syntax', brackets: 'syntax', lookalikes: 'emoji' }

export const STARTER_SET = 'latin'
export const STARTER_POOL = 6
/** Glyphs entering the pool immediately on purchasing a set; the rest are earned by good ranks. */
export const PURCHASE_GRANT = 2

export const LENGTH = { min: 3, max: 8 }
/** Inventory grid width; up/down navigation steps by a full row. */
export const shopColumns = () => (matchMedia('(max-width: 520px)').matches ? 2 : 4)
/** Bits required to extend the sequence to the keyed length. */
export const EXTEND_COST: Record<number, number> = { 4: 80, 5: 220, 6: 480, 7: 900, 8: 1600 }

export const COLUMN = {
    minHeight: 5,
    maxHeight: 8,
    /** Pool glyphs per extra cell of column height. */
    poolPerCell: 5,
    /** Visible cells above and below the selection row. */
    reach: 4,
    /** Weighted counts of target instances per column. */
    instances: [
        [1, 0.35],
        [2, 0.45],
        [3, 0.2],
    ] as const,
    inkChance: 0.5,
    /** Chance a target instance may sit on the initial selection row. */
    topChance: 0.12,
}

export type Rank = { id: string; max: number; speed: number; good: boolean; tint: Tint }
/** `max` is the solve-time / par-time ratio threshold. */
export const RANKS: readonly Rank[] = [
    { id: 'S', max: 0.55, speed: 2, good: true, tint: 'amber' },
    { id: 'A', max: 0.85, speed: 1.5, good: true, tint: 'mint' },
    { id: 'B', max: 1.25, speed: 1, good: false, tint: 'sky' },
    { id: 'C', max: 2, speed: 0.7, good: false, tint: 'rose' },
    { id: 'D', max: Infinity, speed: 0.4, good: false, tint: 'ink' },
]

export const SCORING = {
    bitsPerColumn: 3,
    poolFactorPerValue: 0.04,
    streakStep: 0.1,
    streakCap: 10,
    parBase: 0.6,
    parPerColumn: 0.65,
    parPerCell: 0.2,
    jamPenalty: 1500,
}

/** Same-color group payouts indexed by group size. */
export const GROUP_HANDS: readonly { label: string; pay: number }[] = [
    { label: '', pay: 0 },
    { label: '', pay: 0 },
    { label: 'pair', pay: 1 },
    { label: 'three', pay: 3 },
    { label: 'four', pay: 6 },
    { label: 'five', pay: 10 },
    { label: 'six', pay: 15 },
    { label: 'seven', pay: 21 },
    { label: 'eight', pay: 28 },
]
/** Extra color payout when a group's cells are contiguous. */
export const LINK_BONUS = 1

export type RowShape = { length: number; sizes: number[]; colors: number; inkOnly: boolean }
export type RowHand = {
    id: string
    label: string
    bits: (length: number) => number
    /** Grants +1 of every color present. */
    eachColor?: boolean
    test: (row: RowShape) => boolean
    /** Hands this one supersedes. */
    over?: readonly string[]
}
export const ROW_HANDS: readonly RowHand[] = [
    {
        id: 'flush',
        label: 'flush',
        bits: (n) => n * 4,
        test: (r) => r.sizes.length === 1 && r.sizes[0] === r.length,
        over: ['full', 'twopair'],
    },
    {
        id: 'full',
        label: 'full house',
        bits: () => 12,
        test: (r) => r.sizes.some((s) => s >= 3) && r.sizes.filter((s) => s >= 2).length >= 2,
        over: ['twopair'],
    },
    { id: 'twopair', label: 'two pair', bits: () => 5, test: (r) => r.sizes.filter((s) => s >= 2).length >= 2 },
    { id: 'spectrum', label: 'spectrum', bits: () => 8, eachColor: true, test: (r) => r.colors === COLORS.length },
    { id: 'plain', label: 'plain', bits: (n) => n, test: (r) => r.inkOnly },
]

/** Milliseconds. Shared by visuals and audio scheduling. */
export const TIMING = {
    shift: 125,
    shiftFast: 75,
    recoil: 95,
    cursor: 95,
    cursorFast: 60,
    bumpOut: 150,
    bumpBack: 190,
    repeat: 70,
    type: 38,
    dealStagger: 55,
    deal: 420,
    turnStagger: 90,
    turnSettle: 520,
    resultsGuard: 380,
    flyer: 620,
}

export const BUMP = { column: 0.24, cursor: 0.2, anticipation: 3 }

const germanText: Readonly<Record<string, string>> = {
    bits: 'Bits',
    ink: 'Tinte',
    rose: 'Rosa',
    mint: 'Mintgrün',
    sky: 'Himmelblau',
    amber: 'Bernstein',

    latin: 'Latein',
    digits: 'Ziffern',
    sigils: 'Sonderzeichen',
    syntax: 'Syntax',
    greek: 'Griechisch',
    arrows: 'Pfeile',
    shapes: 'Formen',
    logic: 'Logik',
    box: 'Rahmenzeichen',
    emoji: 'Emoji',

    pair: 'Paar',
    three: 'Drilling',
    four: 'Vierling',
    five: 'Fünfling',
    six: 'Sechsling',
    seven: 'Siebenling',
    eight: 'Achtling',
    flush: 'Flush',
    'full house': 'Full House',
    'two pair': 'Zwei Paare',
    spectrum: 'Spektrum',
    plain: 'Nur Tinte',
    linked: 'Verbunden',
}

/** Translate display labels only; gameplay and saves always use the canonical values. */
export const gameText = (english: string, language: 'en' | 'de'): string =>
    language === 'de' && Object.hasOwn(germanText, english) ? germanText[english]! : english
