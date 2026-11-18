type Voice = {
    at?: number
    gain: number
    decay: number
    attack?: number
    send?: number
    pan?: number
}
type NoiseVoice = Voice & { filter: BiquadFilterType; freq: number; q?: number; rate?: number }
type ToneVoice = Voice & { freq: number; glide?: number; type?: OscillatorType; lowpass?: number }

/** Pentatonic degrees in semitones, used to give each column its own voice. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]
const semi = (n: number) => 2 ** (n / 12)
const jitter = (amount: number) => 1 + (Math.random() - 0.5) * 2 * amount

class Synth {
    private ctx: AudioContext | null = null
    private bus!: GainNode
    private master!: GainNode
    private reverb!: GainNode
    private noise!: AudioBuffer
    private muted = false

    unlock() {
        if (this.ctx) {
            if (this.ctx.state === 'suspended') void this.ctx.resume()
            return
        }
        const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }))
        const compressor = new DynamicsCompressorNode(ctx, { threshold: -16, ratio: 4, attack: 0.002, release: 0.15, knee: 8 })
        this.master = new GainNode(ctx, { gain: this.muted ? 0 : 0.8 })
        this.bus = new GainNode(ctx, { gain: 1 })
        this.reverb = new GainNode(ctx, { gain: 1 })
        const convolver = new ConvolverNode(ctx, { buffer: this.impulse(ctx, 0.55) })
        const wet = new GainNode(ctx, { gain: 0.22 })
        this.bus.connect(this.master)
        this.reverb.connect(convolver).connect(wet).connect(this.master)
        this.master.connect(compressor).connect(ctx.destination)
        this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
        const data = this.noise.getChannelData(0)
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }

    setMuted(muted: boolean) {
        this.muted = muted
        if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.8, this.ctx.currentTime, 0.02)
    }

    private impulse(ctx: AudioContext, seconds: number) {
        const length = Math.floor(ctx.sampleRate * seconds)
        const buffer = ctx.createBuffer(2, length, ctx.sampleRate)
        for (let channel = 0; channel < 2; channel++) {
            const data = buffer.getChannelData(channel)
            for (let i = 0; i < length; i++) {
                const t = i / length
                data[i] = (Math.random() * 2 - 1) * (1 - t) ** 4 * (i % 23 === 0 ? 1.6 : 1)
            }
        }
        return buffer
    }

    /** Converts a delay in ms to context time, compensating output latency so audio lands with the frame. */
    private when(ms = 0) {
        const ctx = this.ctx!
        const latency = ctx.outputLatency || ctx.baseLatency || 0
        return ctx.currentTime + Math.max(0.001, ms / 1000 - latency)
    }

    private route(node: AudioNode, voice: Voice) {
        const ctx = this.ctx!
        const panner = new StereoPannerNode(ctx, { pan: voice.pan ?? 0 })
        node.connect(panner).connect(this.bus)
        if (voice.send) panner.connect(new GainNode(ctx, { gain: voice.send })).connect(this.reverb)
    }

    private envelope(t: number, voice: Voice) {
        const gain = new GainNode(this.ctx!, { gain: 0 })
        const attack = voice.attack ?? 0.0008
        gain.gain.setValueAtTime(0, t)
        gain.gain.linearRampToValueAtTime(voice.gain, t + attack)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + voice.decay)
        return gain
    }

    private noiseBurst(voice: NoiseVoice) {
        const ctx = this.ctx!
        const t = this.when(voice.at)
        const source = new AudioBufferSourceNode(ctx, { buffer: this.noise, playbackRate: voice.rate ?? 1 })
        const filter = new BiquadFilterNode(ctx, { type: voice.filter, frequency: voice.freq, Q: voice.q ?? 1 })
        const gain = this.envelope(t, voice)
        source.connect(filter).connect(gain)
        this.route(gain, voice)
        source.start(t, Math.random() * 0.8)
        source.stop(t + (voice.attack ?? 0) + voice.decay + 0.02)
    }

    private tone(voice: ToneVoice) {
        const ctx = this.ctx!
        const t = this.when(voice.at)
        const osc = new OscillatorNode(ctx, { type: voice.type ?? 'sine', frequency: voice.freq })
        if (voice.glide) osc.frequency.exponentialRampToValueAtTime(voice.glide, t + voice.decay)
        const gain = this.envelope(t, voice)
        if (voice.lowpass) osc.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: voice.lowpass })).connect(gain)
        else osc.connect(gain)
        this.route(gain, voice)
        osc.start(t)
        osc.stop(t + (voice.attack ?? 0) + voice.decay + 0.02)
    }

    private bell(freq: number, voice: Voice, partials: readonly (readonly [number, number, number])[]) {
        for (const [ratio, gain, decay] of partials)
            this.tone({ ...voice, freq: freq * ratio, gain: voice.gain * gain, decay: voice.decay * decay })
    }

    private get live() {
        return this.ctx !== null && !this.muted
    }

    private panFor(col: number, count: number) {
        return count > 1 ? ((col / (count - 1)) * 2 - 1) * 0.45 : 0
    }

    /** Pawl lift at press, tooth impact at `ms`. */
    ratchet(ms: number, col: number, count: number, dir: 1 | -1) {
        if (!this.live) return
        const pan = this.panFor(col, count)
        const pitch = semi(col * 1.5) * (dir > 0 ? 1.06 : 0.95)
        this.noiseBurst({ filter: 'highpass', freq: 6500, gain: 0.07, decay: 0.008, pan })
        this.noiseBurst({
            at: ms,
            filter: 'bandpass',
            freq: 2600 * pitch * jitter(0.08),
            q: 5,
            gain: 0.55,
            decay: 0.022,
            pan,
            send: 0.25,
        })
        this.tone({ at: ms, freq: 1250 * pitch * jitter(0.03), gain: 0.12, decay: 0.035, pan, send: 0.2 })
        this.tone({ at: ms, freq: 190 * jitter(0.05), glide: 95, type: 'triangle', gain: 0.32, decay: 0.045, pan })
        this.noiseBurst({ at: ms + 38, filter: 'bandpass', freq: 4400 * pitch, q: 6, gain: 0.12, decay: 0.008, pan })
    }

    cursor(ms: number, dir: 1 | -1) {
        if (!this.live) return
        const pan = dir * 0.15
        this.noiseBurst({ filter: 'highpass', freq: 7000, gain: 0.04, decay: 0.006, pan })
        this.noiseBurst({ at: ms, filter: 'bandpass', freq: 3800 * jitter(0.06), q: 3, gain: 0.3, decay: 0.014, pan })
        this.tone({ at: ms, freq: dir > 0 ? 1700 : 1560, gain: 0.05, decay: 0.02, pan })
    }

    bump(ms: number, pan = 0) {
        if (!this.live) return
        this.tone({ at: ms, freq: 120 * jitter(0.05), glide: 62, type: 'triangle', gain: 0.55, decay: 0.11, pan })
        this.noiseBurst({ at: ms, filter: 'lowpass', freq: 900, gain: 0.45, decay: 0.06, pan, send: 0.3 })
        this.noiseBurst({ at: ms + 28, filter: 'bandpass', freq: 2100, q: 4, gain: 0.14, decay: 0.012, pan })
    }

    pin(col: number, count: number, colored: boolean) {
        if (!this.live) return
        const pan = this.panFor(col, count)
        const freq = 1046.5 * semi(SCALE[col % SCALE.length]!)
        this.noiseBurst({ filter: 'bandpass', freq: 5200, q: 2, gain: 0.18, decay: 0.01, pan })
        const partials = colored
            ? ([
                  [1, 1, 1],
                  [2.76, 0.32, 0.4],
                  [5.4, 0.12, 0.25],
              ] as const)
            : ([
                  [1, 1, 1],
                  [2.76, 0.28, 0.35],
              ] as const)
        this.bell(freq, { at: 6, gain: 0.13, decay: 0.28, pan, send: 0.45 }, partials)
    }

    unpin(col: number, count: number) {
        if (!this.live) return
        const pan = this.panFor(col, count)
        this.tone({ freq: 640, glide: 520, gain: 0.06, decay: 0.05, pan })
        this.noiseBurst({ filter: 'bandpass', freq: 1500, q: 2, gain: 0.08, decay: 0.015, pan })
    }

    armed(on: boolean) {
        if (!this.live) return
        const notes = on ? [0, 7, 12] : [7, 0]
        for (const [i, n] of notes.entries())
            this.tone({
                at: i * 34,
                freq: 523.25 * semi(n),
                type: 'square',
                lowpass: 1800,
                gain: 0.05,
                decay: on ? 0.16 : 0.08,
                send: 0.4,
            })

        this.noiseBurst({ filter: 'bandpass', freq: on ? 3200 : 1800, q: 3, gain: 0.2, decay: 0.02 })
    }

    jam() {
        if (!this.live) return
        let at = 0
        for (let i = 0; i < 7; i++) {
            at += 14 + Math.random() * 18
            this.noiseBurst({
                at,
                filter: 'bandpass',
                freq: 1400 + Math.random() * 2400,
                q: 4,
                gain: 0.3,
                decay: 0.012,
                pan: (Math.random() - 0.5) * 0.6,
            })
        }
        this.tone({ freq: 74, type: 'sawtooth', lowpass: 700, gain: 0.22, decay: 0.24 })
        this.tone({ freq: 77.5, type: 'sawtooth', lowpass: 600, gain: 0.16, decay: 0.2 })
        this.bump(0)
    }

    turn(count: number, stagger: number) {
        if (!this.live) return
        this.tone({ freq: 96, glide: 44, type: 'triangle', gain: 0.7, decay: 0.3 })
        this.noiseBurst({ filter: 'lowpass', freq: 520, gain: 0.5, decay: 0.14, send: 0.3 })
        for (let i = 0; i < count; i++) {
            const at = (i + 1) * stagger
            const pan = this.panFor(i, count)
            this.noiseBurst({ at, filter: 'bandpass', freq: 3000 * semi(i), q: 5, gain: 0.32, decay: 0.016, pan })
            this.bell(784 * semi(SCALE[i % SCALE.length]!), { at, gain: 0.1, decay: 0.42, pan, send: 0.5 }, [
                [1, 1, 1],
                [2, 0.3, 0.5],
                [3.01, 0.12, 0.3],
            ])
        }
        const end = (count + 1) * stagger
        for (const [k, n] of [0, 4, 7, 12, 16].entries())
            this.tone({ at: end + k * 28, freq: 523.25 * semi(n), type: 'triangle', gain: 0.07, decay: 0.75, send: 0.6 })
    }

    stamp(quality: number) {
        if (!this.live) return
        this.tone({ freq: 150, glide: 70, type: 'triangle', gain: 0.5, decay: 0.12 })
        this.noiseBurst({ filter: 'lowpass', freq: 1400, gain: 0.35, decay: 0.05 })
        const chord = [
            [0, 4, 7, 11, 14],
            [0, 4, 7, 12],
            [0, 7, 12],
            [0, 3, 7],
            [0, 6],
        ][Math.min(4, quality)]!
        for (const [i, n] of chord.entries())
            this.tone({ at: 30 + i * 22, freq: 659.25 * semi(n), type: 'sine', gain: 0.07, decay: 0.5, send: 0.6 })
    }

    coin(index: number, pan = 0) {
        if (!this.live) return
        const freq = 1318.5 * semi(SCALE[index % 8]! + 12 * Math.floor(index / 8))
        this.tone({
            freq: Math.min(freq, 6000),
            glide: Math.min(freq * 1.5, 8000),
            type: 'square',
            lowpass: 5000,
            gain: 0.035,
            decay: 0.05,
            pan,
        })
        this.noiseBurst({ filter: 'highpass', freq: 6000, gain: 0.06, decay: 0.006, pan })
    }

    type(index: number) {
        if (!this.live) return
        this.noiseBurst({ at: index, filter: 'highpass', freq: 2400, gain: 0.14, decay: 0.007 })
        this.tone({ at: index, freq: 2200 * jitter(0.1), gain: 0.025, decay: 0.01 })
    }

    deal(at: number, col: number, count: number) {
        if (!this.live) return
        const pan = this.panFor(col, count)
        this.noiseBurst({ at, filter: 'bandpass', freq: 1800 * semi(col), q: 3, gain: 0.22, decay: 0.02, pan })
        this.tone({ at, freq: 220 * semi(col), glide: 160, type: 'triangle', gain: 0.12, decay: 0.05, pan })
    }

    /** Receipt printer: a burst of stepper ticks with a paper hiss underneath. */
    print(ms: number) {
        if (!this.live) return
        for (let at = 0; at < ms; at += ms / 9) {
            this.noiseBurst({ at, filter: 'bandpass', freq: 3600 * jitter(0.1), q: 6, gain: 0.16, decay: 0.01 })
            this.tone({ at, freq: 420 * jitter(0.04), type: 'square', lowpass: 1400, gain: 0.03, decay: 0.03 })
        }
        this.noiseBurst({ filter: 'highpass', freq: 5000, gain: 0.03, decay: ms / 1000, attack: 0.02 })
    }

    tick(pitch = 1) {
        if (!this.live) return
        this.noiseBurst({ filter: 'bandpass', freq: 3400 * pitch, q: 4, gain: 0.2, decay: 0.012 })
        this.tone({ freq: 1900 * pitch, gain: 0.03, decay: 0.015 })
    }

    purchase() {
        if (!this.live) return
        this.noiseBurst({ filter: 'bandpass', freq: 2400, q: 3, gain: 0.35, decay: 0.03 })
        this.tone({ freq: 140, glide: 80, type: 'triangle', gain: 0.4, decay: 0.08 })
        for (const [i, n] of [0, 7, 12, 19].entries())
            this.tone({ at: 40 + i * 45, freq: 880 * semi(n), type: 'square', lowpass: 3000, gain: 0.045, decay: 0.12, send: 0.4 })
    }

    deny() {
        if (!this.live) return
        this.tone({ freq: 160, type: 'square', lowpass: 900, gain: 0.08, decay: 0.07 })
        this.tone({ at: 80, freq: 120, type: 'square', lowpass: 900, gain: 0.08, decay: 0.09 })
    }

    glyph() {
        if (!this.live) return
        for (const [i, n] of [12, 16, 19, 24].entries())
            this.tone({ at: i * 55, freq: 1046.5 * semi(n - 12), type: 'triangle', gain: 0.06, decay: 0.3, send: 0.6 })
    }

    pause(on: boolean) {
        if (!this.live) return
        this.tone({ freq: on ? 440 : 660, glide: on ? 330 : 880, type: 'triangle', gain: 0.1, decay: 0.12, send: 0.3 })
        this.noiseBurst({ filter: 'bandpass', freq: 2000, q: 2, gain: 0.12, decay: 0.02 })
    }
}

export const sfx = new Synth()
