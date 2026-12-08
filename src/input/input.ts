import { TIMING } from '@/game/data.ts'
import { dispatch, interrupt, present, type Intent } from '@/game/controller.ts'
import { ui$ } from '@/game/store.ts'

const BINDINGS: Record<string, Intent> = {
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowUp: 'up',
    ArrowDown: 'down',
    KeyA: 'left',
    KeyD: 'right',
    KeyW: 'up',
    KeyS: 'down',
    KeyH: 'left',
    KeyL: 'right',
    KeyK: 'up',
    KeyJ: 'down',
    Space: 'turn',
    Enter: 'confirm',
    NumpadEnter: 'confirm',
    Escape: 'back',
    KeyI: 'inventory',
    Tab: 'inventory',
    KeyE: 'extend',
    KeyM: 'mute',
}
const REPEATABLE = new Set<Intent>(['left', 'right', 'up', 'down'])

export const installInput = () => {
    let lastRepeat = 0
    const onKey = (event: KeyboardEvent) => {
        if (event.metaKey || event.ctrlKey || event.altKey) return
        if (event.code === 'Tab' && (event.shiftKey || ui$.phase.peek() === 'boot')) return
        const intent = event.key === '?' ? 'help' : (BINDINGS[event.code] ?? 'any')
        if (intent !== 'any' || event.key.length === 1) event.preventDefault()
        if (event.repeat) {
            if (!REPEATABLE.has(intent)) return
            const now = performance.now()
            if (now - lastRepeat < TIMING.repeat) return
            lastRepeat = now
        }
        dispatch(intent)
    }
    const onBlur = () => interrupt()
    const onFocus = () => present()
    const onVisibility = () => (document.hidden ? interrupt() : present())
    addEventListener('keydown', onKey)
    addEventListener('blur', onBlur)
    addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
        removeEventListener('keydown', onKey)
        removeEventListener('blur', onBlur)
        removeEventListener('focus', onFocus)
        document.removeEventListener('visibilitychange', onVisibility)
    }
}

/** Vertical drag or wheel on a column shifts it one cell per threshold crossed; a tap without drag turns. */
export const columnGestures = (col: number) => {
    let origin: number | null = null
    let dragged = false
    let wheel = 0
    let wheelAt = 0
    return {
        onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
            if (event.button !== 0) return
            dispatch('select', col)
            origin = event.clientY
            dragged = false
            event.currentTarget.setPointerCapture(event.pointerId)
        },
        onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
            if (origin === null) return
            const step = event.currentTarget.querySelector('[data-cell]')?.clientHeight ?? 48
            const delta = event.clientY - origin
            if (Math.abs(delta) < step * 0.55) return
            dispatch(delta < 0 ? 'up' : 'down')
            origin += Math.sign(delta) * step * 0.55
            dragged = true
        },
        onPointerUp: () => {
            if (origin !== null && !dragged) dispatch('turn')
            origin = null
        },
        onPointerCancel: () => {
            origin = null
        },
        onWheel: (event: React.WheelEvent<HTMLElement>) => {
            dispatch('select', col)
            const now = performance.now()
            if (now - wheelAt > 250) wheel = 0
            wheelAt = now
            wheel += event.deltaY
            if (Math.abs(wheel) < 40) return
            dispatch(wheel > 0 ? 'up' : 'down')
            wheel = 0
        },
    }
}
