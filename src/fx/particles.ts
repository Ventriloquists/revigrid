import { schedule } from './motion.ts'

const Kind = { Square: 0, Glyph: 1, Ring: 2, Flyer: 3 } as const
type Kind = (typeof Kind)[keyof typeof Kind]

type Point = { x: number; y: number }

const MAX = 1400
const reduced = globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches
const density = reduced ? 0.35 : 1

class Field {
    private readonly kind = new Uint8Array(MAX)
    private readonly x = new Float32Array(MAX)
    private readonly y = new Float32Array(MAX)
    private readonly vx = new Float32Array(MAX)
    private readonly vy = new Float32Array(MAX)
    private readonly rot = new Float32Array(MAX)
    private readonly spin = new Float32Array(MAX)
    private readonly size = new Float32Array(MAX)
    private readonly age = new Float32Array(MAX)
    private readonly life = new Float32Array(MAX)
    private readonly delay = new Float32Array(MAX)
    private readonly gravity = new Float32Array(MAX)
    private readonly drag = new Float32Array(MAX)
    private readonly color: string[] = Array.from({ length: MAX }, () => '')
    private readonly glyph: string[] = Array.from({ length: MAX }, () => '')
    private readonly path: (null | { from: Point; via: Point; to: () => Point; arrive?: () => void })[] = Array.from(
        { length: MAX },
        () => null
    )
    private count = 0
    private canvas: HTMLCanvasElement | null = null
    private ctx: CanvasRenderingContext2D | null = null
    private last = 0
    private running = false
    private dpr = 1

    attach(canvas: HTMLCanvasElement | null) {
        this.canvas = canvas
        this.ctx = canvas?.getContext('2d') ?? null
        if (canvas) this.resize()
    }

    resize() {
        if (!this.canvas) return
        this.dpr = Math.min(2, globalThis.devicePixelRatio || 1)
        this.canvas.width = Math.round(innerWidth * this.dpr)
        this.canvas.height = Math.round(innerHeight * this.dpr)
    }

    private add(kind: Kind, x: number, y: number, init: (i: number) => void) {
        if (this.count >= MAX) return -1
        const i = this.count++
        this.kind[i] = kind
        this.x[i] = x
        this.y[i] = y
        this.vx[i] = this.vy[i] = this.rot[i] = this.spin[i] = this.age[i] = this.delay[i] = 0
        this.gravity[i] = 0
        this.drag[i] = 0.9
        this.size[i] = 3
        this.life[i] = 0.6
        this.glyph[i] = ''
        this.path[i] = null
        init(i)
        this.wake()
        return i
    }

    private wake() {
        if (this.running || !this.ctx) return
        this.running = true
        this.last = performance.now()
        schedule(this.frame)
    }

    burst(
        at: Point,
        options: {
            colors: readonly string[]
            count?: number
            speed?: number
            angle?: number
            spread?: number
            size?: number
            life?: number
            gravity?: number
            box?: Point
        }
    ) {
        const { colors, count = 12, speed = 220, angle = -Math.PI / 2, spread = Math.PI * 2, size = 3, life = 0.55 } = options
        const n = Math.max(1, Math.round(count * density))
        for (let k = 0; k < n; k++) {
            const a = angle + (Math.random() - 0.5) * spread
            const v = speed * (0.35 + Math.random() * 0.75)
            const ox = options.box ? (Math.random() - 0.5) * options.box.x : 0
            const oy = options.box ? (Math.random() - 0.5) * options.box.y : 0
            this.add(Kind.Square, at.x + ox, at.y + oy, (i) => {
                this.vx[i] = Math.cos(a) * v
                this.vy[i] = Math.sin(a) * v
                this.size[i] = size * (0.6 + Math.random() * 0.8)
                this.life[i] = life * (0.6 + Math.random() * 0.7)
                this.gravity[i] = options.gravity ?? 520
                this.drag[i] = 0.9
                this.spin[i] = (Math.random() - 0.5) * 14
                this.color[i] = colors[k % colors.length]!
            })
        }
    }

    shard(at: Point, glyph: string, color: string, options: { size?: number; speed?: number; delay?: number } = {}) {
        this.add(Kind.Glyph, at.x, at.y, (i) => {
            const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.1
            const v = (options.speed ?? 260) * (0.6 + Math.random() * 0.6)
            this.vx[i] = Math.cos(a) * v
            this.vy[i] = Math.sin(a) * v
            this.gravity[i] = 900
            this.drag[i] = 0.96
            this.spin[i] = (Math.random() - 0.5) * 9
            this.size[i] = options.size ?? 22
            this.life[i] = 0.9
            this.delay[i] = (options.delay ?? 0) / 1000
            this.glyph[i] = glyph
            this.color[i] = color
        })
    }

    ring(at: Point, color: string, options: { size?: number; life?: number; delay?: number } = {}) {
        this.add(Kind.Ring, at.x, at.y, (i) => {
            this.size[i] = options.size ?? 60
            this.life[i] = options.life ?? 0.45
            this.delay[i] = (options.delay ?? 0) / 1000
            this.color[i] = color
        })
    }

    /** `arrive` always fires: immediately if the pool is exhausted, so wallet readouts can't stall. */
    fly(from: Point, to: () => Point, color: string, options: { delay?: number; dur?: number; arrive?: () => void } = {}) {
        const added = this.add(Kind.Flyer, from.x, from.y, (i) => {
            const end = to()
            const bend = (Math.random() - 0.5) * 240
            this.path[i] = {
                from,
                via: { x: (from.x + end.x) / 2 + bend, y: Math.min(from.y, end.y) - 60 - Math.random() * 120 },
                to,
                arrive: options.arrive,
            }
            this.size[i] = 7
            this.life[i] = (options.dur ?? 620) / 1000
            this.delay[i] = (options.delay ?? 0) / 1000
            this.color[i] = color
        })
        if (added < 0) options.arrive?.()
    }

    private remove(i: number) {
        const last = --this.count
        if (i === last) return
        this.kind[i] = this.kind[last]!
        this.x[i] = this.x[last]!
        this.y[i] = this.y[last]!
        this.vx[i] = this.vx[last]!
        this.vy[i] = this.vy[last]!
        this.rot[i] = this.rot[last]!
        this.spin[i] = this.spin[last]!
        this.size[i] = this.size[last]!
        this.age[i] = this.age[last]!
        this.life[i] = this.life[last]!
        this.delay[i] = this.delay[last]!
        this.gravity[i] = this.gravity[last]!
        this.drag[i] = this.drag[last]!
        this.color[i] = this.color[last]!
        this.glyph[i] = this.glyph[last]!
        this.path[i] = this.path[last]!
    }

    private readonly frame = (now: number) => {
        const ctx = this.ctx
        const canvas = this.canvas
        if (!ctx || !canvas) return (this.running = false)
        const dt = Math.min(0.05, (now - this.last) / 1000)
        this.last = now
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        const d = this.dpr
        for (let i = this.count - 1; i >= 0; i--) {
            if (this.delay[i]! > 0) {
                this.delay[i]! -= dt
                continue
            }
            const age = (this.age[i]! += dt)
            const t = age / this.life[i]!
            if (t >= 1) {
                this.path[i]?.arrive?.()
                this.remove(i)
                continue
            }
            const kind = this.kind[i]!
            ctx.globalAlpha = 1
            ctx.fillStyle = ctx.strokeStyle = this.color[i]!
            if (kind === Kind.Flyer) {
                const path = this.path[i]!
                const end = path.to()
                const u = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
                const a = (1 - u) * (1 - u)
                const b = 2 * (1 - u) * u
                const c = u * u
                const x = a * path.from.x + b * path.via.x + c * end.x
                const y = a * path.from.y + b * path.via.y + c * end.y
                const s = this.size[i]! * (1 - 0.45 * u)
                ctx.setTransform(d, 0, 0, d, x * d, y * d)
                ctx.rotate(Math.PI / 4 + u * 6)
                ctx.fillRect(-s / 2, -s / 2, s, s)
                ctx.globalAlpha = 0.85
                ctx.strokeStyle = '#2b2e35'
                ctx.lineWidth = 1
                ctx.strokeRect(-s / 2, -s / 2, s, s)
                continue
            }
            if (kind === Kind.Ring) {
                const s = this.size[i]! * (0.35 + 0.65 * (1 - (1 - t) ** 3))
                ctx.globalAlpha = (1 - t) ** 1.5
                ctx.lineWidth = 1.5 * (1 - t) + 0.5
                ctx.setTransform(d, 0, 0, d, this.x[i]! * d, this.y[i]! * d)
                ctx.strokeRect(-s / 2, -s / 2, s, s)
                continue
            }
            const drag = this.drag[i]! ** (dt * 60)
            this.vx[i]! *= drag
            this.vy[i] = this.vy[i]! * drag + this.gravity[i]! * dt
            this.x[i]! += this.vx[i]! * dt
            this.y[i]! += this.vy[i]! * dt
            this.rot[i]! += this.spin[i]! * dt
            ctx.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3
            const cos = Math.cos(this.rot[i]!) * d
            const sin = Math.sin(this.rot[i]!) * d
            ctx.setTransform(cos, sin, -sin, cos, this.x[i]! * d, this.y[i]! * d)
            if (kind === Kind.Glyph) {
                ctx.font = `600 ${this.size[i]}px Iosevka, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"`
                ctx.textAlign = 'center'
                ctx.textBaseline = 'middle'
                ctx.fillText(this.glyph[i]!, 0, 0)
            } else {
                const s = this.size[i]! * (1 - t * 0.5)
                ctx.fillRect(-s / 2, -s / 2, s, s)
            }
        }
        ctx.globalAlpha = 1
        this.running = this.count > 0
        if (!this.running) ctx.clearRect(0, 0, canvas.width, canvas.height)
        return this.running
    }
}

export const particles = new Field()

export const centerOf = (el: Element | null | undefined): Point => {
    if (!el) return { x: innerWidth / 2, y: innerHeight / 2 }
    const rect = el.getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}
