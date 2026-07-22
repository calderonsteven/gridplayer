# GridPlayer

A PWA that plays multiple videos simultaneously in a configurable grid layout. No server, no dependencies — pure vanilla HTML, CSS, and JavaScript.

## Features

- Play up to 6 videos at the same time
- Auto-calculated grid that fills the entire screen
- Manual layout override (select grid dimensions per player count)
- Object-fit toggle: contain (full video) or cover (fill cell, no black bars)
- Native video controls per player (play/pause, seek, volume, fullscreen)
- Global controls: Play All, Mute All, Add Player, Clear All
- Drag and drop video files onto cells
- Double-click any player to fullscreen it
- Replace or delete any player via toolbar buttons (always visible on touch)
- Filename display on each loaded video
- Loading spinner and error state for unsupported formats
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
4. Drag and drop video files onto empty cells as an alternative

## Controls

### Per player

- Native `<video>` controls: play/pause, seek, volume, fullscreen
- **Toolbar** (top-right): delete player, replace video
- **Double-click**: toggle fullscreen for that video
- Filename shown briefly when video loads

### Global (bottom bar)

| Control | Action |
|---|---|
| **Play All / Pause All** | Toggle play/pause across all videos |
| **Mute All / Unmute All** | Toggle mute across all videos |
| **Layout: Auto** | Dropdown to override grid layout (options vary by player count) |
| **Cover / Contain** | Toggle object-fit between cover and contain |
| **Clear** | Remove all players |
| **N / M** | Player count indicator |
| **+ Add** | Add one more player (max 6) |

### Layout presets

| Players | Auto | Option A | Option B |
|---------|------|----------|----------|
| 1 | 1×1 | — | — |
| 2 | auto | 1×2 (side by side) | 2×1 (stacked) |
| 3 | auto | 1×3 (row) | 3×1 (column) |
| 4 | auto | 2×2 (square) | 1×4 (row) |
| 5 | auto | 3×2 (+1 empty) | 5×1 (row) |
| 6 | auto | 3×2 (3 cols) | 2×3 (2 cols) |

### Keyboard shortcuts

| Key | Action |
|---|---|
| **Space** | Play All / Pause All |
| **M** | Mute All / Unmute All |
| **N** | Add player |
| **L** | Cycle layout presets |
| **C** | Toggle contain/cover |

## Development

No build step required. Serve the directory with any static file server:

```bash
npx serve .
```

Or enable GitHub Pages in the repo settings (Source: main branch / root).

## License

GPL-3.0 — see [LICENSE](LICENSE).
