export const SAVE_KEY = 'revigrid.save'
const production = 'https://ventriloquists.ai'
const request = 'revigrid:read-save:v1'
export const isLocalOrigin = (origin: string) => /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/u.test(origin)

export const serveSave = () => {
    if (location.origin !== production || window.parent === globalThis.window) return
    window.addEventListener('message', (event) => {
        const [port] = event.ports
        if (!port || event.source !== window.parent || event.data !== request || !isLocalOrigin(event.origin)) return
        try {
            port.postMessage(globalThis.window.localStorage.getItem(SAVE_KEY))
        } catch (error) {
            console.warn('unable to read production save', error)
            port.postMessage(null)
        } finally {
            port.close()
        }
    })
}

export const requestProductionSave = async () => {
    const frame = document.createElement('iframe')
    frame.hidden = true
    frame.src = `${production}/revigrid/save-export.html`
    const channel = new MessageChannel()
    let timer: number | undefined
    try {
        return await new Promise<string | null>((resolve, reject) => {
            channel.port1.onmessage = ({ data }: MessageEvent<unknown>) => {
                if (typeof data === 'string' || data === null) resolve(data)
                else reject(new Error('Invalid production save response'))
            }
            frame.onload = () => frame.contentWindow?.postMessage(request, production, [channel.port2])
            frame.onerror = () => reject(new Error('Production save frame failed to load'))
            timer = globalThis.window.setTimeout(() => reject(new Error('Production save request timed out')), 3000)
            document.body.append(frame)
        })
    } catch (error) {
        console.warn('unable to import production save', error)
        return null
    } finally {
        clearTimeout(timer)
        channel.port1.close()
        channel.port2.close()
        frame.remove()
    }
}
