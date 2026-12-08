export type Ease = (t: number) => number

export const ease = {
    linear: (t: number) => t,
    inCubic: (t: number) => t * t * t,
    outCubic: (t: number) => 1 - (1 - t) ** 3,
    outQuad: (t: number) => 1 - (1 - t) * (1 - t),
    inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
    inBack:
        (s = 1.70158): Ease =>
        (t) =>
            t * t * ((s + 1) * t - s),
    outBack:
        (s = 1.70158): Ease =>
        (t) =>
            1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2,
}

type Task = (now: number) => boolean

const tasks = new Set<Task>()
const ticker = { frame: 0 }

const loop = (now: number) => {
    for (const task of tasks) if (!task(now)) tasks.delete(task)
    ticker.frame = tasks.size > 0 ? requestAnimationFrame(loop) : 0
}

/** Runs `task` every frame until it returns false; the loop sleeps when no tasks remain. */
export const schedule = (task: Task) => {
    tasks.add(task)
    if (!ticker.frame) ticker.frame = requestAnimationFrame(loop)
    return () => {
        tasks.delete(task)
    }
}

export type Segment = { to: number; dur: number; ease: Ease; done?: () => void }

/** A retargetable scalar animated through a chain of eased segments. */
export class Track {
    value: number
    private segments: Segment[] = []
    private from = 0
    private t0 = 0
    private running = false

    constructor(
        value: number,
        private readonly apply: (value: number) => void
    ) {
        this.value = value
        apply(value)
    }

    get target() {
        return this.segments.at(-1)?.to ?? this.value
    }

    get busy() {
        return this.running
    }

    stop() {
        tasks.delete(this.tick)
        this.running = false
    }

    set(value: number) {
        this.segments = []
        this.value = value
        this.apply(value)
    }

    play(segments: Segment[]) {
        this.segments = [...segments]
        this.from = this.value
        this.t0 = performance.now()
        if (!this.running) {
            this.running = true
            schedule(this.tick)
        }
    }

    private readonly tick = (now: number) => {
        while (this.segments.length > 0) {
            const segment = this.segments[0]!
            const u = (now - this.t0) / segment.dur
            if (u < 1) {
                this.value = this.from + (segment.to - this.from) * segment.ease(Math.max(0, u))
                break
            }
            this.value = this.from = segment.to
            this.t0 += segment.dur
            this.segments.shift()
            segment.done?.()
        }
        this.apply(this.value)
        this.running = this.segments.length > 0
        return this.running
    }
}
