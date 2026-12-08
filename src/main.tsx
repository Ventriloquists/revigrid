import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { COLUMN, PALETTE, UI_COLORS } from '@/game/data.ts'
import { installGame } from '@/game/global.ts'
import { App } from '@/ui/app.tsx'
import { installLocale } from '@/ui/locale.ts'

import './main.css'

installLocale()
installGame()
const root = document.documentElement
for (const [tint, shades] of Object.entries(PALETTE))
    for (const [shade, value] of Object.entries(shades)) root.style.setProperty(`--${tint}-${shade}`, value)
for (const [name, value] of Object.entries(UI_COLORS))
    root.style.setProperty(`--ui-${name.replaceAll(/[A-Z]/gu, (c) => `-${c.toLowerCase()}`)}`, value)
root.style.setProperty('--reach', String(COLUMN.reach))

try {
    await document.fonts.load('500 1em Iosevka')
} catch {
    // Glyphs fall back to the system monospace font.
}

createRoot(document.querySelector('#root')!).render(
    <StrictMode>
        <App />
    </StrictMode>
)
