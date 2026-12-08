import { useEffect, useRef, useState } from 'react'

import { setPreference, useLocale, usePreference } from './locale.ts'

const choices = ['auto', 'en', 'de'] as const

export const LanguagePicker = () => {
    const preference = usePreference()
    const { text } = useLocale()
    const labels = { auto: text('Auto', 'Auto'), en: 'English', de: 'Deutsch' }
    const selected = choices.indexOf(preference)
    const [active, setActive] = useState<number | null>(null)
    const rootRef = useRef<HTMLDivElement>(null)
    const open = active !== null

    useEffect(() => {
        if (!open) return
        const dismiss = (event: PointerEvent) => {
            if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setActive(null)
        }
        document.addEventListener('pointerdown', dismiss, { capture: true })
        return () => document.removeEventListener('pointerdown', dismiss, true)
    }, [open])

    const choose = (index: number) => {
        setPreference(choices[index]!)
        setActive(null)
    }

    return (
        <div className="language-picker" ref={rootRef}>
            <button
                type="button"
                role="combobox"
                aria-label={text('Language', 'Sprache')}
                aria-expanded={open}
                aria-controls="language-options"
                aria-activedescendant={open ? `language-${choices[active]}` : undefined}
                onBlur={() => setActive(null)}
                onClick={() => setActive(open ? null : selected)}
                onKeyDown={(event) => {
                    event.stopPropagation()
                    if (event.key === 'Tab') {
                        setActive(null)
                        return
                    }
                    switch (event.key) {
                        case 'ArrowDown':
                        case 'ArrowUp': {
                            setActive(
                                open ? (active + (event.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length : selected
                            )
                            break
                        }
                        case 'Home':
                        case 'End': {
                            setActive(event.key === 'Home' ? 0 : choices.length - 1)
                            break
                        }
                        case 'Enter':
                        case ' ': {
                            if (open) choose(active)
                            else setActive(selected)
                            break
                        }
                        case 'Escape': {
                            if (open) setActive(null)
                            else event.currentTarget.blur()
                            break
                        }
                        default: {
                            return
                        }
                    }
                    event.preventDefault()
                }}
            >
                <b className="language-picker__full">{labels[preference]}</b>
                <b className="language-picker__short">{preference === 'auto' ? 'Auto' : preference.toUpperCase()}</b>
                <span aria-hidden>▾</span>
            </button>
            <div id="language-options" role="listbox" aria-label={text('Language', 'Sprache')} hidden={!open}>
                {choices.map((choice, index) => (
                    <button
                        type="button"
                        tabIndex={-1}
                        key={choice}
                        role="option"
                        id={`language-${choice}`}
                        lang={choice === 'auto' ? undefined : choice}
                        aria-selected={choice === preference}
                        data-active={index === active || undefined}
                        onPointerDown={(event) => event.preventDefault()}
                        onClick={() => choose(index)}
                    >
                        <span aria-hidden>{choice === preference ? '✓' : ''}</span> {labels[choice]}
                    </button>
                ))}
            </div>
        </div>
    )
}
