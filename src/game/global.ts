import { batch } from '@legendapp/state'

import { autoPause, importGame, restorePhase, setAutoPause } from './controller.ts'
import { SETS } from './data.ts'
import { exportSave } from './save.ts'
import { externalRoundEdit$, isGilded, meta$, round$, setGilded, syncDisplay, ui$ } from './store.ts'

import { device$, setDevice, type DevicePreference } from '@/input/device.ts'
import { language$, setPreference, type Preference } from '@/ui/locale.ts'

const mutators = new Set<PropertyKey>(['copyWithin', 'fill', 'pop', 'push', 'reverse', 'shift', 'sort', 'splice', 'unshift'])

// Each reference follows its path in the current store, even after the game replaces a round.
const live = (read: () => unknown, write: (value: unknown) => void): unknown => {
    const value = read()
    if (value === null || typeof value !== 'object') return value
    const current = () => read() as object
    const copy = () => {
        const obj = current()
        return Array.isArray(obj) ? [...obj] : { ...obj }
    }
    return new Proxy(Array.isArray(value) ? [] : {}, {
        get: (_, key, receiver) => {
            const get = () => Reflect.get(current(), key)
            if (Array.isArray(value) && mutators.has(key))
                return (...args: unknown[]) => {
                    const array = detach(current())
                    const result: unknown = Reflect.apply(get(), array, args)
                    write(array)
                    return result === array ? receiver : result
                }
            return live(get, (next) => {
                const obj = copy()
                Reflect.set(obj, key, next)
                write(obj)
            })
        },
        set: (_, key, next: unknown) => {
            const obj = copy()
            Reflect.set(obj, key, next)
            write(obj)
            return true
        },
        deleteProperty: (_, key) => {
            const obj = copy()
            if (!Reflect.deleteProperty(obj, key)) return false
            write(obj)
            return true
        },
        has: (_, key) => Reflect.has(current(), key),
        ownKeys: () => Reflect.ownKeys(current()),
        getOwnPropertyDescriptor: (_, key) => Reflect.getOwnPropertyDescriptor(current(), key),
    })
}

// Materialize plain game data, including live proxies and non-JSON numbers such as the last rank's Infinity.
const detach = <T>(value: T): T => {
    if (Array.isArray(value)) return value.map((item: unknown) => detach(item)) as T
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, detach(v)])) as T
    return value
}
const branch = <T>(read: () => T, write: (next: T) => void) => ({
    get: () => live(read, (next) => write(detach(next as T))) as T,
    set: (next: T) => write(detach(next)),
})

const meta = branch(
    () => meta$.peek(),
    (next) => {
        meta$.set(next)
        syncDisplay()
    }
)
const round = branch(
    () => round$.peek(),
    (next) => {
        round$.set(next)
        externalRoundEdit$.set((revision) => revision + 1)
    }
)
const ui = branch(
    () => ui$.peek(),
    (next) => {
        const previous = ui$.phase.peek()
        ui$.set(next)
        if (previous !== next.phase) restorePhase(next.phase, previous)
    }
)

const state = {
    get meta() {
        return meta.get()
    },
    set meta(value) {
        meta.set(value)
    },
    get round() {
        return round.get()
    },
    set round(value) {
        round.set(value)
    },
    get ui() {
        return ui.get()
    },
    set ui(value) {
        ui.set(value)
    },
}

const gilded: Record<string, boolean | null> = Object.create(null)
for (const set of SETS)
    Object.defineProperty(gilded, set.id, {
        enumerable: true,
        get: () => isGilded(set),
        set: (value: boolean | null) => setGilded(set, value),
    })
Object.preventExtensions(gilded)

const game = {
    export: () => exportSave(meta$.peek()),
    import: importGame,
    get gilded() {
        return gilded
    },
    get autoPause() {
        return autoPause
    },
    set autoPause(value: boolean) {
        setAutoPause(value)
    },
    get language() {
        return language$.peek()
    },
    set language(value: Preference) {
        setPreference(value)
    },
    get device() {
        return device$.peek()
    },
    set device(value: DevicePreference) {
        setDevice(value)
    },
    get state() {
        return state
    },
    set state(value) {
        const snapshot = detach(value)
        batch(() => {
            state.meta = snapshot.meta
            state.round = snapshot.round
            state.ui = snapshot.ui
        })
    },
}

declare global {
    interface Window {
        game: typeof game
    }
}

export const installGame = () => {
    Object.defineProperty(globalThis.window, 'game', {
        configurable: true,
        get: () => game,
        set: (value: typeof game) =>
            batch(() => {
                if ('autoPause' in value) game.autoPause = value.autoPause
                game.language = value.language
                game.device = value.device
                game.state = value.state
            }),
    })
}
