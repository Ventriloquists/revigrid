import { observable } from '@legendapp/state'

type Device = 'mobile' | 'desktop'
export type DevicePreference = Device | 'auto'

const pointer = matchMedia('(pointer: coarse)')
const detected = () => (pointer.matches ? 'mobile' : 'desktop')
const input$ = observable<Device>(detected())
const preference$ = observable<DevicePreference>('auto')
export const device$ = observable(() => {
    const preference = preference$.get()
    return preference === 'auto' ? input$.get() : preference
})

export const setDevice = (value: string) => {
    if (value !== 'auto' && value !== 'mobile' && value !== 'desktop') throw new TypeError(`Unknown device: ${value}`)
    preference$.set(value)
}

pointer.addEventListener('change', () => input$.set(detected()))
globalThis.window.addEventListener(
    'pointerdown',
    ({ pointerType }) => {
        if (pointerType === 'touch' || pointerType === 'pen') input$.set('mobile')
        else if (pointerType === 'mouse') input$.set('desktop')
    },
    { capture: true }
)
addEventListener('keydown', () => input$.set('desktop'), true)
