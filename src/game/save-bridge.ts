export const SAVE_KEY = 'revigrid.save'
const production = 'https://ventriloquists.ai'
const request = 'revigrid:read-save:v1'
export const isLocalOrigin = (origin: string) => /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/u.test(origin)
export const traceImport = (message: string, details?: object) => console.info(`[ReviGrid save import] ${message}`, details ?? {})

export const serveSave = () => {
    traceImport('Exporter opened', { origin: location.origin, embedded: window.parent !== globalThis.window })
    if (location.origin === production && window.parent === globalThis.window) {
        try {
            traceImport('First-party storage check', { savePresent: globalThis.window.localStorage.getItem(SAVE_KEY) !== null })
        } catch (error) {
            console.warn('[ReviGrid save import] First-party storage read failed', error)
        }
    }
    if (location.origin !== production || window.parent === globalThis.window) return
    window.addEventListener('message', (event) => {
        const [port] = event.ports
        if (event.data !== request) return
        const fromParent = event.source === window.parent
        const allowed = isLocalOrigin(event.origin)
        traceImport('Exporter received request', { origin: event.origin, fromParent, allowed, hasPort: !!port })
        if (!port || !fromParent || !allowed) return
        try {
            const save = globalThis.window.localStorage.getItem(SAVE_KEY)
            traceImport('Embedded storage check', { savePresent: save !== null })
            port.postMessage(save)
        } catch (error) {
            console.warn('[ReviGrid save import] Embedded storage read failed; replying with no save', error)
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
    const started = performance.now()
    let loaded = false
    const timing = () => ({ loaded, elapsedMs: Math.round(performance.now() - started) })
    traceImport('Loading exporter iframe', { url: frame.src, timeoutMs: 3000 })
    try {
        return await new Promise<string | null>((resolve, reject) => {
            channel.port1.onmessage = ({ data }: MessageEvent<unknown>) => {
                traceImport('Exporter replied', { ...timing(), response: data === null ? 'no visible save' : typeof data })
                if (typeof data === 'string' || data === null) resolve(data)
                else reject(new Error('Invalid production save response'))
            }
            frame.onload = () => {
                loaded = true
                traceImport('Iframe loaded; requesting save', timing())
                frame.contentWindow?.postMessage(request, production, [channel.port2])
            }
            frame.onerror = () => reject(new Error('Production save frame failed to load'))
            timer = globalThis.window.setTimeout(() => reject(new Error('Production save request timed out')), 3000)
            document.body.append(frame)
        })
    } catch (error) {
        console.warn('[ReviGrid save import] Request failed', timing(), error)
        return null
    } finally {
        clearTimeout(timer)
        channel.port1.close()
        channel.port2.close()
        frame.remove()
    }
}
