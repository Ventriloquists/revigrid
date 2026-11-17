import { useEffect, useState } from 'react'
import './app.css'

export const App = () => {
    return (
        <div id="app">
            <TickerContext />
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
