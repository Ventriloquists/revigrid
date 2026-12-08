# ReviGrid

**A grid-like game.**

ReviGrid follows your browser’s preferred language (English or German).
Use the language selector beside the title to override it, or select Auto to follow the browser again.

The welcome screen shows drag-and-tap instructions for touch or pen input and keyboard instructions for desktop input. On hybrid devices it switches as you change input.

### Browser API

`window.game` is live in both directions. `language` and `device` report their effective values; assign `'auto'` to either to resume detection. Language overrides use the same saved preference as the picker. Device overrides last until reload.

```js
window.game.device = 'mobile' // 'mobile', 'desktop', or 'auto'
window.game.language = 'de' // 'de', 'en', or 'auto'
window.game.state.meta.bits += 10
```

`state` exposes the existing `meta` (saved progress), `round` (current lock, initially `null`), and `ui` stores. Nested assignments and array edits update the running game. You can also replace a whole branch or assign a complete state. Supply valid game state: for example, `play` requires a round, and each column offset must index a cell in that column. These edits change data directly; they are not simulated player actions.

![Preview](./preview.png)

## Web release

Run `pnpm install` and `pnpm build` to generate a static site in `dist/`.
The **Publish Web** workflow publishes that directory to the `web` branch on
pushes to `main`. It can also be run manually from `main`.
