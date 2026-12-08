import { observable } from '@legendapp/state'
import { useValue } from '@legendapp/state/react'

type Language = 'en' | 'de'
export type Preference = Language | 'auto'
const key = 'revigrid.language'
const isLanguage = (value: string | null | undefined): value is Language => value === 'en' || value === 'de'

const browserLanguage = (): Language => {
    const { languages, language } = globalThis.window.navigator
    const locales = languages.length > 0 ? languages : [language]
    for (const locale of locales) {
        const base = locale.toLowerCase().split('-', 1)[0]
        if (isLanguage(base)) return base
    }
    return 'en'
}

const savedPreference = (): Preference => {
    try {
        const value = globalThis.window.localStorage.getItem(key)
        if (isLanguage(value)) return value
    } catch (error) {
        console.warn('unable to read language preference', error)
    }
    return 'auto'
}

const preference$ = observable<Preference>(savedPreference())
const device$ = observable(browserLanguage())
export const language$ = observable(() => {
    const preference = preference$.get()
    return preference === 'auto' ? device$.get() : preference
})

export const setPreference = (preference: string) => {
    if (preference !== 'auto' && !isLanguage(preference)) throw new Error(`Unknown language preference: ${preference}`)
    preference$.set(preference)
    try {
        if (preference === 'auto') globalThis.window.localStorage.removeItem(key)
        else globalThis.window.localStorage.setItem(key, preference)
    } catch (error) {
        console.warn('unable to save language preference', error)
    }
}

export const installLocale = () => {
    const sync = () => {
        const de = language$.peek() === 'de'
        document.documentElement.lang = de ? 'de' : 'en'
        document.title = de ? 'ReviGrid — Ein Rätselspiel mit Glyphenschlössern' : 'ReviGrid — A glyph lockpicking puzzle'
        const description = de
            ? 'Verschiebe die Glyphenspalten, bis die Auswahl der Zielreihe entspricht, und schließe das Schloss auf. Spiele gegen die Zeit und verdiene Bits, um neue Glyphen freizuschalten.'
            : 'Slide columns of glyphs to match the target row, then open the lock. Race the clock and earn bits to unlock new glyphs.'
        for (const el of document.querySelectorAll<HTMLMetaElement>('meta[name="description"], meta[property="og:description"]'))
            el.content = description
        document.querySelector<HTMLMetaElement>('meta[property="og:title"]')!.content = document.title
        document.querySelector<HTMLMetaElement>('meta[property="og:image:alt"]')!.content = de
            ? 'Das ReviGrid-Spielfeld mit seinen Glyphenspalten.'
            : 'The ReviGrid puzzle board with columns of glyphs.'
    }
    sync()
    language$.onChange(sync)
    addEventListener('languagechange', () => device$.set(browserLanguage()))
}

export const useLocale = () => {
    const language = useValue(language$)
    return { language, text: (english: string, german: string) => (language === 'de' ? german : english) }
}

export const usePreference = () => useValue(preference$)
