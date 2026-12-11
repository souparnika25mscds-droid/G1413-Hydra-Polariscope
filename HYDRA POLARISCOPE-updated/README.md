# G1413: HYDRA POLARISCOPE

A 2D HTML5 Canvas and JavaScript logic puzzle game set in an ancient braided delta aqueduct civilization.

## Game Objective

Stabilize all five ancient aqueduct sectors by:
1. **Aligning Polarization Cross-Filters** through 360° so hidden stress lines in transparent glass bridges glow bright cyan and gold.
2. **Routing Braided Water Canals** via clickable direction gates to balance the **Left Chute** and **Right Chute** to each level's target ratio.
3. **Clearing Mechanical Obstacles** including silted floodgates, bridge-linked locks, timed mechanical locks, restricted filter rotation arcs, and overflow hazards.

## Project Structure

- `index.html` — Responsive desktop game viewport, live HUD (`Score`, `Lives`, `Timer`, `Filter Angle`, `Stress-Line Match`, `Left/Right Chute Supply`, `Water Flow Meter`), and all UI screens (`MENU`, `LEVEL_SELECT`, `INSTRUCTIONS`, `SETTINGS`, `PAUSED`, `LEVEL_COMPLETE`, `GAME_OVER`, `VICTORY`).
- `style.css` — Deep blue, turquoise, cyan, silver, and golden visual theme and responsive layout.
- `game.js` — Complete game engine (`GameEngine`, `SoundManager`, `Player`, `Polarizer`, `Filter`, `Bridge`, `Canal`, `WaterFlow`, `OutputChute`, `Floodgate`), procedural Web Audio synthesis, `localStorage` progression & best scores, and 5 unique playable levels.
- `assets/hydra-emblem.svg` — Vector emblem for the title screen and favicon.

## Five Playable Levels

1. **Level 1 – Calm Aqueduct**: Beginner tutorial featuring 1 transparent glass bridge (`diagonal`), a 2-node polariscope (`F1`, `F2`), 1 canal direction gate, and a `50% / 50%` chute target with no timer pressure.
2. **Level 2 – Dual Chute Challenge**: 2 glass bridges (`diagonal`, `crosshatch`), 2 independent cross-filters, dual canal direction gates, a `60% / 40%` target ratio, and a `120s` timer.
3. **Level 3 – Braided Canal Network**: 3 polarization nodes, 3 glass bridges (`diagonal`, `crosshatch`, `chevron`), a blocked stone channel, silted & bridge-linked floodgate locks (`FG2` requires `B2`), overflow hazard monitoring, and a `40% / 60%` target ratio (`150s`).
4. **Level 4 – Floodgate Maze**: 4 cross-filters with restricted mechanical rotation windows (`F2`, `F3`), 3 bridges (`crosshatch`, `chevron`, `radial`), dynamic oscillating supply pressure, 3 silted floodgates (including a bridge-linked lock and a timed mechanical lock), and a `30% / 70%` target ratio (`150s`).
5. **Level 5 – Hydra Master Challenge**: 5-node polariscope array, 4 glass bridges (`diagonal`, `crosshatch`, `wave`, `radial`), braided equalizer canals, timed and bridge-linked floodgate locks, precise `55% / 45%` target ratio (`180s`), and the final clickable **Hydra Exit Lock**.

## Controls

- **A / Left Arrow**: Rotate selected filter counterclockwise
- **D / Right Arrow**: Rotate selected filter clockwise
- **W / Up Arrow**: Select previous filter
- **S / Down Arrow**: Select next filter
- **Space**: Confirm / lock selected filter angle (`+150` pts when aligned; `-50` pts & `-1 ♥` when misaligned)
- **Mouse Drag**: Click and drag any circular cross-filter to rotate it
- **Mouse Click**: Toggle canal direction gates, scrub silted floodgates, or activate the Hydra Exit Lock
- **Esc / P**: Pause / Resume
- **R**: Restart current level

## How to Run Locally

Serve the project directory with any static HTTP server (or open `index.html` directly in a modern desktop browser):

```powershell
npx serve .
```

Or with Python:

```powershell
python -m http.server 8080
```

Then open `http://localhost:8080` in your browser.
