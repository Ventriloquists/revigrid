# ReviGrid

**A grid-like game.**

ReviGrid follows your browser’s preferred language (English or German).
Use the language selector beside the title to override it, or select Auto to follow the browser again.

The welcome screen shows drag-and-tap instructions for touch or pen input and keyboard instructions for desktop input. On hybrid devices it switches as you change input. Press **?** to reopen it. The round timer pauses while you read; press a key or tap the introduction to return.

Each glyph cartridge has two milestones. Unlock every glyph to gild its inventory count and double its glyphs' chance of being colored on future deals (up to 100%). Open locks with every glyph in the cartridge at least once to crown its inventory tile. Both the crowned tile and its target tiles have a softly pulsing gold glow. Older saves retain unlocks; match tracking begins with the update.

### Browser API

`window.game` is live in both directions. `language` and `device` report their effective values; assign `'auto'` to either to resume detection. Language overrides use the same saved preference as the picker. Device overrides last until reload.

```js
window.game.device = 'mobile' // 'mobile', 'desktop', or 'auto'
window.game.language = 'de' // 'de', 'en', or 'auto'
window.game.autoPause = true // pause when the window loses focus or the tab is hidden
window.game.state.meta.bits += 10
window.game.gilded.latin       // effective status: have all Latin glyphs opened locks?
window.game.gilded.latin = true // show the inventory crown and target glow; false hides them
window.game.gilded.latin = null // follow earned progress again
```

`gilded` is keyed by cartridge ID. Overrides last until reload and affect only the crown and glow, not saved matches, unlock counts, or deal odds.

`const backup = window.game.export()` returns current saved progress as a Base64 string. `window.game.import(backup)` replaces saved progress immediately and returns to the welcome screen. As on reload, the current lock is not restored, and a backup taken during play forfeits its active streak. An invalid backup or a storage write failure throws without replacing the current save.

`autoPause` defaults to `false` in development and `true` in production. Changes last until reload. Escape still pauses manually in either mode.

`state` exposes the existing `meta` (saved progress), `round` (current lock, initially `null`), and `ui` stores. Nested assignments and array edits update the running game. You can also replace a whole branch or assign a complete state. Supply valid game state: for example, `play` requires a round, and each column offset must index a cell in that column. These edits change data directly; they are not simulated player actions.

![Preview](./preview.png)

## Web release

On `localhost`, `127.0.0.1`, or `[::1]`, the development server tries to copy your production progress at startup if there is no local save, or if the local balance is below 1,000 black bits and every color balance is zero. It never writes back to production. The production release must include the save-export page. If the iframe cannot return a valid save within three seconds (for example, because the browser partitions cross-site storage), the game starts normally with your local progress.

To diagnose an import, open the local browser console, enable Info messages, filter for `ReviGrid save import`, and reload. The trace shows the eligibility decision, iframe load, reply, and final save choice. To compare storage visibility, open the [production exporter](https://ventriloquists.ai/revigrid/save-export.html) directly in the same profile and check its console for `First-party storage check`. A save present there but absent in `Embedded storage check` indicates that the iframe sees different storage.

Run `pnpm install` and `pnpm build` to generate a static site in `dist/`.
The **Publish Web** workflow publishes that directory to the `web` branch on
pushes to `main`. It can also be run manually from `main`.
