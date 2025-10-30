  - `params()`: Derives runtime parameters from `config.js` (dpi-scaled speed/width, collision radii, margins).
  - Settings UI: modal form to edit config; values persisted to `localStorage` and applied on next round.
# Project Context: Curve Arena

## Project Overview
- **Goal**: A browser-based, local multiplayer game inspired by Curve Fever where players steer continuous lines, avoid collisions, and last alive wins the round.
- **Scope (v0)**: Local couch co-op (2–4 players), fixed timestep movement, pixel-precise collision, basic power-up scaffold, simple UI.
- **Future**: Bots and online play (deterministic core to ease netcode later).

## Architecture & Structure
- **Files**
  - `index.html`: Root HTML with canvas, controls, overlay, and scoreboard.
  - `styles.css`: Minimal modern UI styling.
  - `main.js`: Game logic. Fixed-step loop, players, input, collision map, round control, spawn grace.
  - `server.js`: Node/Express static server with Socket.IO placeholder for future online.
  - `package.json`: Node project manifest (Express, Socket.IO deps; start scripts).
  - `config.js`: Central config store with defaults, localStorage persistence, and helpers (`getConfig()`, `setConfig()`, etc.).
  - `PROJECT_CONTEXT.md`: This document; maintained with decisions and changes.
  - `ROADMAP.md`: Milestones and priorities.
- **Main Modules in `main.js`**
  - `CONFIG`: Constants for speed, line width, colors, max players.
  - `State`: Central game state (players, scores, collision map, timers).
  - Rendering: `clearCanvas()`, `drawBorder()`, `markAndDrawSegment()`.
  - Collision: Pixel occupancy via `Uint8Array` collision map updated by `brushCircle()`.
  - Input: Key handling via `KEYMAPS` and pressed set.
  - Round flow: `resetRound()`, `startRound()`, `endRound()`.
  - Loop: Deterministic `tick()` with fixed dt.

## Key Decisions & Rationale
- **Pixel collision map**: Efficient, robust for arbitrary trail shapes; avoids expensive readbacks.
- **Fixed timestep (120Hz)**: Determinism for future online support and bots; smooth enough visually.
- **No external deps**: Vanilla JS + Canvas keeps footprint small and simple to run.
- **Join-before-start**: Players press their Power key to join for clear local setup.
- **Spawn grace**: Short grace window after round start to prevent immediate self-collision on starting dots.
- **Express server**: Simple Node hosting for consistent local dev and future Socket.IO integration.
- **Collision mask refinement**: Mark a slightly smaller radius than the visual trail and avoid marking the very last step of each segment to prevent the head from colliding with its just-drawn pixels.
- **Owned pixels (diagnostics) & circle sampling**: Maintain an `ownerMap` for each marked pixel to aid debugging; perform circle-based collision sampling at the head. Collisions with any trail are lethal, with a tiny exception: the player's own very fresh pixels within a small radius around the head are ignored to prevent false self-hits.
- **Per-pixel age tracking**: Added `ageMap` (per-pixel frame index) and a global `frame` counter so we ignore only "fresh" own pixels (current/previous frame) near the head, while all older own trail remains lethal.
- **Central configuration**: Single source of truth for gameplay and rendering parameters; persisted via `localStorage`, editable through a Settings modal with tabbed interface.
- **Power-up implementation**: Collectible items spawn at intervals; Speed Boost multiplies movement speed; Invulnerability disables collision and trail rendering (only small dot shown) to create a "phase" effect where players can pass through trails safely.

## Conventions & Standards
- **Language**: ES modules compatible code in `main.js` (no build step).
- **Style**: Functional utilities + small state object; camelCase, constants in `CONFIG`.
- **Canvas units**: DPI-aware drawing; internal resolution = CSS size × devicePixelRatio.
- **Keys**: Uses `KeyboardEvent.code` values for layout-agnostic mapping.

## Outstanding Tasks / TODOs
- Bots: pathing/avoidance, risk estimation.
- Online: lockstep or rollback netcode, input prediction, room flow.
- Power-ups: additional types (gap maker, eraser, etc.), visual effects polish.
- Round UI: show winner banner, countdown start.
- Key remapping UI.
- Sound effects.
- Mobile touch controls and gamepad support.
- Integrate real Socket.IO room flow and sync when moving to online.

## Recent Changes / Changelog
- Initial scaffold created with playable local multiplayer, collision, join flow, basic power-up placeholder, and simple UI.
- Fixed immediate round reset by adding per-player `spawnGraceUntil` and skipping collisions during the first 0.3s of a round.
- Added Node/Express `server.js` and `package.json` with Socket.IO placeholder; `npm start` serves the game.
- Refined collision: narrower collision radius vs. render radius; do not mark the segment's last raster step; DPI-aware out-of-bounds margin.
- Added `ownerMap` to support diagnostics and circle-based head sampling; collisions with any trail are lethal with an ignore radius for the player's own very fresh head pixels; extended spawn grace to 0.5s.
- Improved own-trail detection: introduced `ageMap` and frame-based freshness check to prevent crossing your own line except immediately behind the head; own older trail is reliably lethal.
- Added central `config.js` with persistence and a Settings modal in `index.html`; `main.js` refactored to read parameters from config; changes apply on next round.
- Implemented full power-up system with spawning, collection, and effects:
  - Settings UI extended with tabbed interface (Gameplay/Power-ups tabs).
  - Speed Boost: doubles player speed for 4 seconds (configurable).
  - Invulnerability: player leaves no trail and has no collision for 4 seconds; only a small dot is visible for orientation.
  - Power-ups spawn at configurable intervals with pulsing visual effects and despawn after a set lifetime.
  - Power-ups and invulnerability dots properly clear previous frames to prevent visual artifacts.

## Open Questions / Future Considerations
- Netcode approach: deterministic lockstep vs. client-side prediction + reconciliation.
- Performance on low-end devices at 120Hz; possibly lower to 60Hz with sub-stepping if needed.
- Trail rendering optimization: batching marks or using an offscreen mask.
