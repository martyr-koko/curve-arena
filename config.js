// Central configuration with persistence
// Exports: defaultConfig, loadConfig, saveConfig, getConfig, setConfig, resetConfig

const STORAGE_KEY = 'curve_arena_config_v1';

export const defaultConfig = Object.freeze({
  width: 1280,
  height: 720,
  maxPlayers: 4,

  // Gameplay
  speed: 180,           // px/s @ 1x dpi (scaled internally)
  turnSpeed: Math.PI,   // rad/s
  lineWidth: 6,         // css px (scaled by dpi)

  // Collision tuning
  spawnGraceSeconds: 0.5,
  headRadiusFactor: 0.8,     // headR = (lineWidth*0.5) * factor
  ownIgnoreFactor: 1.6,      // ownIgnoreR = headR * factor
  markRadiusFactor: 0.8,     // marking brush radius vs visual radius
  ownFreshFrames: 2,         // how many recent frames of own pixels to ignore near head

  // Arena
  borderMarginFactor: 0.5,   // margin = lineWidth * dpi * factor

  // Trail gaps
  gapsEnabled: false,
  gapEverySeconds: 2.5,      // average time between gaps
  gapDurationSeconds: 0.20,  // length of each gap
  gapJitterSeconds: 0.5,     // random +/- jitter added to interval

  // Colors
  colors: ['#22d3ee', '#a78bfa', '#34d399', '#f472b6'],

  // Power-ups
  powerupsEnabled: true,
  powerupSpawnInterval: 5.0,     // seconds between power-up spawns
  powerupLifetime: 10.0,          // seconds before a power-up despawns
  powerupSize: 12,                // visual size of power-ups (css px)
  // Speed Boost
  speedBoostEnabled: true,
  speedBoostMultiplier: 2.0,      // speed multiplier
  speedBoostDuration: 4.0,        // seconds
  // Invulnerability (Phase)
  invulnerabilityEnabled: true,
  invulnerabilityDuration: 4.0,   // seconds
});

let state = null;

export function loadConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...defaultConfig };
    const parsed = JSON.parse(raw);
    return { ...defaultConfig, ...parsed };
  } catch {
    return { ...defaultConfig };
  }
}

export function saveConfig(cfg) {
  const merged = { ...defaultConfig, ...cfg };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  state = merged;
  return merged;
}

export function getConfig() {
  if (!state) state = loadConfig();
  return state;
}

export function setConfig(patch) {
  const current = getConfig();
  return saveConfig({ ...current, ...patch });
}

export function resetConfig() {
  state = { ...defaultConfig };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  return state;
}
