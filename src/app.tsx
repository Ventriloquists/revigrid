import { observable } from '@legendapp/state'
import { useValue } from '@legendapp/state/react'
import { useEffect, useRef, useState } from 'react'
import { ulid } from 'ulid'

import './app.css'

type InputEvent = {
    id: string
    key: string
    state: 'press' | 'release'
    moment: number
    time: string
}
type InputConfig = {
    ignoreRetrigger: boolean
}
const inputs$ = observable({
    items: [] as InputEvent[],
    active: [] as InputEvent[],
    callbacks: [] as ((event: InputEvent) => void)[],
    config: { ignoreRetrigger: true } as InputConfig,
    register: (callback: (event: InputEvent) => void): (() => void) => {
        const id = inputs$.callbacks.length
        inputs$.callbacks.push(callback)
        const cb = inputs$.callbacks[id]
        return () => cb?.delete()
    },
    push: (event: InputEvent) => {
        const supportsOnlyKeyDown = event.key === 'CapsLock'
        if (event.state === 'release') {
            const id = inputs$.active.get().findIndex((element) => element.key === event.key)
            if (id !== -1) {
                inputs$.active[id]?.delete()
            } else {
                console.warn(`keyup of ${event.key} without prior keydown`)
            }
        } else if (!supportsOnlyKeyDown) {
            if (inputs$.active.get().some((element) => element.key === event.key)) {
                if (inputs$.config.ignoreRetrigger.get()) {
                    return
                }
                console.warn(`repeated keydown of ${event.key} without keyup`)
            } else {
                inputs$.active.push(event)
            }
        }
        console.debug(event)
        inputs$.items.push(event)
        for (const callback of inputs$.callbacks.get()) {
            callback(event)
        }
    },
    clearActives: () => {
        inputs$.active.splice(0)
    },
})

const register = () => {
    globalThis.addEventListener('keydown', (event: KeyboardEvent) => {
        const moment = globalThis.performance.now()
        const time = new Date().toISOString()
        inputs$.push({ id: ulid(), key: event.key, state: 'press', moment, time })
    })
    globalThis.addEventListener('keyup', (event: KeyboardEvent) => {
        const moment = globalThis.performance.now()
        const time = new Date().toISOString()
        inputs$.push({ id: ulid(), key: event.key, state: 'release', moment, time })
    })
    globalThis.window.addEventListener('blur', () => {
        inputs$.clearActives()
    })
}

const useEffectOnce = (effect: React.EffectCallback, deps?: React.DependencyList) => {
    const ranRef = useRef(false)
    useEffect(() => {
        if (ranRef.current) return
        ranRef.current = true
        effect()
        // eslint-disable-next-line @eslint-react/exhaustive-deps
    }, [...(deps ?? []), effect])
}

export const App = () => {
    useEffectOnce(() => {
        register()
    }, [])
    return (
        <div id="app">
            <EventList />
            <TickerContext />
        </div>
    )
}

const EventList = () => {
    const list = useValue(() => inputs$.items.get().filter((event) => event.state === 'press'))
    return (
        <div className="event-list">
            {list.map((value) => (
                <div key={value.id} className="event">
                    <div className="time">{value.time.slice(11, -1)}</div>
                    <div className="key">{value.key}</div>
                </div>
            ))}
        </div>
    )
}

const TickerContext = () => {
    const [pos, setPos] = useState(0)
    useEffect(() => {
        let id = 0
        const start = performance.now()
        let last = start
        const a = () => {
            const now = performance.now()
            const span = now - start
            const delta = now - last
            last = now
            const pos = ((span / 2) % 1000) / 1000

            // console.log('p', span, delta, pos)

            setPos(pos)
            id = setTimeout(a, 1) as unknown as number
        }
        id = setTimeout(a, 1) as unknown as number
        return () => clearTimeout(id)
    }, [setPos])

    const marker = {
        pos: 0.8,
        len: 0.05,
    }
    const len = 0.15
    const segment = {
        pos: pos,
        len: len,
        hit: pos - len / 2 < marker.pos + marker.len / 2 && pos + len / 2 > marker.pos - marker.len / 2,
    }
    return (
        <div className="lane">
            <div className="segment" data-pos={segment.pos} data-len={segment.len} data-hit={segment.hit}></div>
            <div className="marker" data-pos={marker.pos} data-len={marker.len} data-hit={segment.hit}></div>
        </div>
    )
}
