# GridPlayer

A PWA that plays multiple videos simultaneously in a configurable grid layout. No server, no dependencies — pure vanilla HTML, CSS, and JavaScript.

## Features

- Play up to 6 videos at the same time
- Auto-calculated grid that fills the entire screen
- Native video controls per player (play/pause, seek, volume, fullscreen)
- Global controls: Play All, Mute All, Add Player
- Videos loop by default
- Dark theme, fullscreen-friendly layout
- Responsive — recalculates grid on resize and orientation change
- Offline-capable PWA (service worker cached)
- Video files persist across sessions via IndexedDB
- Zero dependencies, no build step

## How to use

1. Open the app — a modal asks how many players to start with (1–6)
2. Click a player cell to select a video file from your device
3. Use native controls on each video, or the global controls at the bottom

## Controls

### Per player

- Native `<video>` controls: play/pause, seek, volume, fullscreen
- Delete button (top-right on hover) to remove a player

### Global (bottom bar)

| Button | Action |
|---|---|
| **Play All / Pause All** | Toggle play/pause across all videos |
| **Mute All / Unmute All** | Toggle mute across all videos |
| **+ Add** | Add one more player (max 6) |

## Development

No build step required. Serve the directory with any static file server:

```bash
npx serve .
```

Or enable GitHub Pages in the repo settings (Source: main branch / root).

## License

GPL-3.0 — see [LICENSE](LICENSE).