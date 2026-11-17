import { observable } from '@legendapp/state'
import { observer, useValue } from '@legendapp/state/react'
import { useEffect, useRef, useState } from 'react'
import { ulid } from 'ulid'

import './app.css'

type InputEvent = {
    id: string
    key: string
    moment: number
    time: string
}
const inputs$ = observable({
    items: [] as InputEvent[],
    callbacks: [] as ((event: InputEvent) => void)[],
    register: (callback: (event: InputEvent) => void): (() => void) => {
        const id = inputs$.callbacks.length
        inputs$.callbacks.push(callback)
        const cb = inputs$.callbacks[id]
        return () => cb?.delete()
    },
    push: (event: InputEvent) => {
        inputs$.items.push(event)
        for (const callback of inputs$.callbacks.get()) {
            callback(event)
        }
    },
})
const register = () => {
    globalThis.addEventListener('keydown', (event: KeyboardEvent) => {
        const moment = globalThis.performance.now()
        const time = new Date().toISOString()
        console.log(event, time)
        inputs$.push({ id: ulid(), key: event.key, moment, time })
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

const EventList = observer(() => {
    const list = useValue(inputs$.items)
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
})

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

            console.log('p', span, delta, pos)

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
