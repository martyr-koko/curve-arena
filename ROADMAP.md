# Roadmap: Curve Arena

## Milestone 0: Playable Local Prototype (now)
- [x] Scaffold HTML/CSS/JS, Canvas, DPI handling.
- [x] Fixed timestep movement and steering.
- [x] Pixel-precise collision with trails and walls.
- [x] Local 2–4 player join and controls.
- [x] Basic UI: overlay, start/reset, scoreboard.
- [x] Power-up activation scaffold.
 - [x] Node/Express static server with Socket.IO placeholder.

## Milestone 1: Game Polish
- [ ] Countdown before start; winner banner after round.
- [x] Trail gaps and occasional holes.
- [x] Settings menu and central config (speed/turn/line width/colors, collision factors, grace, margins).
- [ ] Key remapping UI.
- [ ] Sound effects.

## Milestone 2: Content & Power-ups
- [x] Spawn power-ups on arena, pickup logic, cooldowns.
- [x] Implement 2 initial power-ups (speed boost, invulnerability/phase).
- [ ] Implement additional power-ups (gap maker, eraser, shield, etc.).

## Milestone 3: Bots (Optional)
- [ ] Basic heuristic bot.
- [ ] Difficulty settings.

## Milestone 4: Online Prep
- [ ] Deterministic seed and RNG, input timeline.
- [ ] Session recording/replay for debugging.
- [ ] Config presets and import/export.

## Milestone 5: Online (Later)
- [ ] P2P or server-hosted rooms.
- [ ] Lockstep/rollback implementation.
- [ ] Spectator mode.
 - [ ] Socket.IO room management and input sync.
