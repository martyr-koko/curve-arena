// Curve Arena - Minimal local multiplayer curve-fever-like
// Deterministic fixed-step loop, pixel-precise collision map, modular state for future networking
import { getConfig, setConfig, resetConfig, loadConfig } from './config.js';

const dpi = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });

const startBtn = document.getElementById('startBtn');
const resetBtn = document.getElementById('resetBtn');
const overlay = document.getElementById('overlay');
const scoreboard = document.getElementById('scoreboard');

// Runtime helpers derived from config
function params() {
  const cfg = getConfig();
  return {
    cfg,
    speedPx: cfg.speed * dpi,
    turn: cfg.turnSpeed,
    lineWidthPx: cfg.lineWidth * dpi,
    headR: (cfg.lineWidth * dpi * 0.5) * cfg.headRadiusFactor,
    markR: (cfg.lineWidth * dpi * 0.5) * cfg.markRadiusFactor,
    ownIgnoreR: (cfg.lineWidth * dpi * 0.5) * cfg.headRadiusFactor * cfg.ownIgnoreFactor,
    marginPx: cfg.lineWidth * dpi * cfg.borderMarginFactor,
    ownFreshFrames: Math.max(0, cfg.ownFreshFrames | 0),
  };
}

// Key maps
const KEYMAPS = [
  { left: 'KeyA', right: 'KeyD', power: 'KeyW' },
  { left: 'KeyJ', right: 'KeyL', power: 'KeyI' },
  { left: 'ArrowLeft', right: 'ArrowRight', power: 'ArrowUp' },
  { left: 'Digit1', right: 'Digit3', power: 'Digit2' },
];

// State
const State = {
  running: false,
  roundOver: false,
  time: 0,
  frame: 0,
  players: [],
  joined: new Set(),
  scores: new Map(),
  collisionMap: null, // Uint8Array (w*h)
  ownerMap: null, // Int16Array (w*h), value = playerId+1, 0 = empty
  ageMap: null, // Uint16Array (w*h), value = frame index when marked
  w: 0,
  h: 0,
  ui: { settingsOpen: false },
  powerups: [], // active power-ups in the arena
  nextPowerupSpawnAt: 0,
};

function resizeCanvas() {
  // Fit to container keeping css size full, use fixed internal res for consistency
  const rect = canvas.getBoundingClientRect();
  const targetW = Math.floor(rect.width * dpi);
  const targetH = Math.floor(rect.height * dpi);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  State.w = canvas.width;
  State.h = canvas.height;
}

// Settings UI
function setupSettingsUI() {
  const settingsBtn = document.getElementById('settingsBtn');
  const modal = document.getElementById('settingsModal');
  const form = document.getElementById('settingsForm');
  const resetBtn = document.getElementById('settingsReset');
  const closeEls = modal.querySelectorAll('[data-close]');

  // Tab switching
  const tabBtns = modal.querySelectorAll('.tab-btn');
  const tabContents = modal.querySelectorAll('.tab-content');
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      tabBtns.forEach(b => b.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      modal.querySelector(`[data-tab-content="${target}"]`)?.classList.add('active');
    });
  });

  function open() {
    const cfg = loadConfig();
    // Gameplay tab
    form.speed.value = cfg.speed;
    form.turnSpeed.value = cfg.turnSpeed;
    form.lineWidth.value = cfg.lineWidth;
    form.spawnGraceSeconds.value = cfg.spawnGraceSeconds;
    form.headRadiusFactor.value = cfg.headRadiusFactor;
    form.ownIgnoreFactor.value = cfg.ownIgnoreFactor;
    form.markRadiusFactor.value = cfg.markRadiusFactor;
    form.borderMarginFactor.value = cfg.borderMarginFactor;
    form.maxPlayers.value = cfg.maxPlayers;
    form.colors.value = (cfg.colors || []).join(',');
    form.gapsEnabled.checked = !!cfg.gapsEnabled;
    form.gapEverySeconds.value = cfg.gapEverySeconds;
    form.gapDurationSeconds.value = cfg.gapDurationSeconds;
    form.gapJitterSeconds.value = cfg.gapJitterSeconds;
    // Power-ups tab
    form.powerupsEnabled.checked = !!cfg.powerupsEnabled;
    form.powerupSpawnInterval.value = cfg.powerupSpawnInterval;
    form.powerupLifetime.value = cfg.powerupLifetime;
    form.powerupSize.value = cfg.powerupSize;
    form.speedBoostEnabled.checked = !!cfg.speedBoostEnabled;
    form.speedBoostMultiplier.value = cfg.speedBoostMultiplier;
    form.speedBoostDuration.value = cfg.speedBoostDuration;
    form.invulnerabilityEnabled.checked = !!cfg.invulnerabilityEnabled;
    form.invulnerabilityDuration.value = cfg.invulnerabilityDuration;
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
  }
  function close() {
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
  }
  settingsBtn.addEventListener('click', open);
  closeEls.forEach(el => el.addEventListener('click', close));
  modal.addEventListener('click', (e) => { if (e.target.classList.contains('modal-backdrop')) close(); });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const patch = {
      speed: Number(form.speed.value),
      turnSpeed: Number(form.turnSpeed.value),
      lineWidth: Number(form.lineWidth.value),
      spawnGraceSeconds: Number(form.spawnGraceSeconds.value),
      headRadiusFactor: Number(form.headRadiusFactor.value),
      ownIgnoreFactor: Number(form.ownIgnoreFactor.value),
      markRadiusFactor: Number(form.markRadiusFactor.value),
      borderMarginFactor: Number(form.borderMarginFactor.value),
      maxPlayers: Math.max(2, Math.min(8, Number(form.maxPlayers.value))),
      colors: form.colors.value.split(',').map(s => s.trim()).filter(Boolean),
      gapsEnabled: !!form.gapsEnabled.checked,
      gapEverySeconds: Number(form.gapEverySeconds.value),
      gapDurationSeconds: Number(form.gapDurationSeconds.value),
      gapJitterSeconds: Number(form.gapJitterSeconds.value),
      powerupsEnabled: !!form.powerupsEnabled.checked,
      powerupSpawnInterval: Number(form.powerupSpawnInterval.value),
      powerupLifetime: Number(form.powerupLifetime.value),
      powerupSize: Number(form.powerupSize.value),
      speedBoostEnabled: !!form.speedBoostEnabled.checked,
      speedBoostMultiplier: Number(form.speedBoostMultiplier.value),
      speedBoostDuration: Number(form.speedBoostDuration.value),
      invulnerabilityEnabled: !!form.invulnerabilityEnabled.checked,
      invulnerabilityDuration: Number(form.invulnerabilityDuration.value),
    };
    setConfig(patch);
    // Apply on next round
    close();
    updateScoreboard();
    // Visual feedback: briefly pulse Start button
    startBtn.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 300 });
  });

  resetBtn.addEventListener('click', () => {
    const cfg = resetConfig();
    form.speed.value = cfg.speed;
    form.turnSpeed.value = cfg.turnSpeed;
    form.lineWidth.value = cfg.lineWidth;
    form.spawnGraceSeconds.value = cfg.spawnGraceSeconds;
    form.headRadiusFactor.value = cfg.headRadiusFactor;
    form.ownIgnoreFactor.value = cfg.ownIgnoreFactor;
    form.markRadiusFactor.value = cfg.markRadiusFactor;
    form.borderMarginFactor.value = cfg.borderMarginFactor;
    form.maxPlayers.value = cfg.maxPlayers;
    form.colors.value = (cfg.colors || []).join(',');
    form.gapsEnabled.checked = !!cfg.gapsEnabled;
    form.gapEverySeconds.value = cfg.gapEverySeconds;
    form.gapDurationSeconds.value = cfg.gapDurationSeconds;
    form.gapJitterSeconds.value = cfg.gapJitterSeconds;
    form.powerupsEnabled.checked = !!cfg.powerupsEnabled;
    form.powerupSpawnInterval.value = cfg.powerupSpawnInterval;
    form.powerupLifetime.value = cfg.powerupLifetime;
    form.powerupSize.value = cfg.powerupSize;
    form.speedBoostEnabled.checked = !!cfg.speedBoostEnabled;
    form.speedBoostMultiplier.value = cfg.speedBoostMultiplier;
    form.speedBoostDuration.value = cfg.speedBoostDuration;
    form.invulnerabilityEnabled.checked = !!cfg.invulnerabilityEnabled;
    form.invulnerabilityDuration.value = cfg.invulnerabilityDuration;
  });
}

// Marks collision/owner maps for a segment without drawing (used for simultaneous attribution)
function markSegmentCollisionOnly(x0, y0, x1, y1, width, ownerId) {
  const segLen = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.ceil(segLen);
  const r = (width * 0.5) * 0.8;
  const headR = (width * 0.5) * 0.8;
  const tStop = segLen > 0 ? Math.max(0, 1 - headR / segLen) : 0;
  const limit = Math.floor(steps * tStop);
  if (limit === 0 && steps > 0) {
    brushCircle(x0, y0, r, true, '#fff', ownerId);
  }
  for (let i = 0; i < limit; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    brushCircle(x, y, r, true, '#fff', ownerId);
  }
}

function initCollisionMap() {
  State.collisionMap = new Uint8Array(State.w * State.h);
  State.ownerMap = new Int16Array(State.w * State.h);
  State.ageMap = new Uint16Array(State.w * State.h);
}

function indexAt(x, y) {
  return (y | 0) * State.w + (x | 0);
}

function clearCanvas() {
  ctx.fillStyle = '#030712';
  ctx.fillRect(0, 0, State.w, State.h);
}

function drawBorder() {
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 2 * dpi;
  ctx.strokeRect(0.5, 0.5, State.w - 1, State.h - 1);
}

function createPlayer(id, color, keymap) {
  const cx = State.w * (0.25 + 0.5 * (id % 2));
  const cy = State.h * (0.25 + 0.5 * ((id >> 1) % 2));
  return {
    id,
    color,
    keymap,
    x: cx,
    y: cy,
    angle: Math.random() * Math.PI * 2,
    turning: 0,
    powerReady: true,
    powerActive: false,
    spawnGraceUntil: 0,
    lastX: cx,
    lastY: cy,
    // Gap scheduling
    gapNextAt: Infinity,
    gapActiveUntil: 0,
    // Power-up effects
    speedBoostUntil: 0,
    invulnerableUntil: 0,
    // Track invulnerability dot position for clearing
    invulnDotX: 0,
    invulnDotY: 0,
  };
}

function spawnPlayers() {
  State.players = [];
  const { cfg } = params();
  // Build the selection list based on joined; ensure at least P1 and P2 are present
  const baseOrder = [0, 1, 2, 3, 4, 5, 6, 7];
  let selected = [...State.joined];
  // If fewer than 2 selected, pad with baseOrder (starting with P1,P2)
  if (selected.length < 2) {
    for (const idx of baseOrder) {
      if (!selected.includes(idx)) selected.push(idx);
      if (selected.length >= 2) break;
    }
  }
  // Cap to max players
  selected = selected.slice(0, Math.min(cfg.maxPlayers, selected.length));
  selected.forEach((idx, i) => {
    const color = (cfg.colors[i % cfg.colors.length]) || '#fff';
    const p = createPlayer(i, color, KEYMAPS[idx]);
    State.players.push(p);
    if (!State.scores.has(i)) State.scores.set(i, 0);
  });
}

function updateScoreboard() {
  scoreboard.innerHTML = '';
  State.players.forEach((p) => {
    const el = document.createElement('span');
    el.className = 'pill';
    el.innerHTML = `<span class="swatch" style="background:${p.color}"></span> P${p.id + 1}: ${State.scores.get(p.id) ?? 0}`;
    scoreboard.appendChild(el);
  });
}

function brushCircle(cx, cy, r, markCollision, color, ownerId) {
  const x0 = Math.max(0, Math.floor(cx - r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const x1 = Math.min(State.w - 1, Math.ceil(cx + r));
  const y1 = Math.min(State.h - 1, Math.ceil(cy + r));
  const r2 = r * r;
  if (color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!markCollision) return;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= r2) {
        const idx = indexAt(x, y);
        State.collisionMap[idx] = 1;
        if (ownerId) {
          State.ownerMap[idx] = ownerId;
          State.ageMap[idx] = State.frame;
        }
      }
    }
  }
}

function markAndDrawSegment(x0, y0, x1, y1, width, color, ownerId) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();

  // Rasterize along the segment to mark collisions
  const segLen = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.ceil(segLen);
  // Collision marking radius slightly smaller than visual radius
  const { markR, headR } = params();
  const r = markR;
  // Maintain a spatial clearance from the head equal to head collision radius (aligned with sampler)
  // headR from params()
  const tStop = segLen > 0 ? Math.max(0, 1 - headR / segLen) : 0;
  const limit = Math.floor(steps * tStop);
  if (limit === 0 && steps > 0) {
    // Ensure at least one mark for very short movements
    brushCircle(x0, y0, r, true, '#fff', ownerId);
  }
  for (let i = 0; i < limit; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    brushCircle(x, y, r, true, '#fff', ownerId);
  }
}

function isOutOfBounds(x, y, margin) {
  const { marginPx } = params();
  const m = margin != null ? margin : marginPx;
  return x < m || y < m || x > State.w - m || y > State.h - m;
}

function collidesAt(x, y) {
  if (isOutOfBounds(x, y)) return true;
  const ix = Math.max(0, Math.min(State.w - 1, x | 0));
  const iy = Math.max(0, Math.min(State.h - 1, y | 0));
  return State.collisionMap[indexAt(ix, iy)] === 1;
}

function collidesAtDetailed(x, y) {
  const oob = isOutOfBounds(x, y);
  if (oob) return { hit: true, reason: 'oob' };
  const ix = Math.max(0, Math.min(State.w - 1, x | 0));
  const iy = Math.max(0, Math.min(State.h - 1, y | 0));
  const pix = State.collisionMap[indexAt(ix, iy)] === 1;
  const owner = pix ? State.ownerMap[indexAt(ix, iy)] : 0;
  return { hit: pix, reason: pix ? 'trail' : 'none', owner };
}

// Circle collision sampling: checks any occupied pixel within radius r around (x,y)
function collidesCircleDetailed(x, y, r, ignoreOwnerId = 0, ignoreOwnWithin = 0) {
  if (isOutOfBounds(x, y)) return { hit: true, reason: 'oob', owner: 0 };
  const r2 = r * r;
  const x0 = Math.max(0, Math.floor(x - r));
  const y0 = Math.max(0, Math.floor(y - r));
  const x1 = Math.min(State.w - 1, Math.ceil(x + r));
  const y1 = Math.min(State.h - 1, Math.ceil(y + r));
  for (let iy = y0; iy <= y1; iy++) {
    for (let ix = x0; ix <= x1; ix++) {
      const dx = ix + 0.5 - x;
      const dy = iy + 0.5 - y;
      if (dx * dx + dy * dy <= r2) {
        if (State.collisionMap[indexAt(ix, iy)] === 1) {
          const owner = State.ownerMap[indexAt(ix, iy)];
          if (owner === ignoreOwnerId && (dx * dx + dy * dy) <= (ignoreOwnWithin * ignoreOwnWithin)) {
            continue; // ignore own fresh head neighborhood
          }
          return { hit: true, reason: 'trail', owner };
        }
      }
    }
  }
  return { hit: false, reason: 'none', owner: 0 };
}

// Collide with any other player's trail (exclude self entirely)
function collidesCircleOthers(x, y, r, selfOwnerId) {
  if (isOutOfBounds(x, y)) return { hit: true, reason: 'oob', owner: 0 };
  const r2 = r * r;
  const x0 = Math.max(0, Math.floor(x - r));
  const y0 = Math.max(0, Math.floor(y - r));
  const x1 = Math.min(State.w - 1, Math.ceil(x + r));
  const y1 = Math.min(State.h - 1, Math.ceil(y + r));
  for (let iy = y0; iy <= y1; iy++) {
    for (let ix = x0; ix <= x1; ix++) {
      const dx = ix + 0.5 - x;
      const dy = iy + 0.5 - y;
      if (dx * dx + dy * dy <= r2) {
        if (State.collisionMap[indexAt(ix, iy)] === 1) {
          const idx = indexAt(ix, iy);
          const owner = State.ownerMap[idx];
          if (owner !== 0 && owner !== selfOwnerId) return { hit: true, reason: 'trail', owner, d2: dx*dx+dy*dy, age: State.ageMap[idx] };
        }
      }
    }
  }
  return { hit: false, reason: 'none', owner: 0 };
}

// Collide with own older trail (outside a minimum distance from head)
function collidesCircleOwn(x, y, r, selfOwnerId, minOwnDist) {
  if (isOutOfBounds(x, y)) return { hit: true, reason: 'oob', owner: 0 };
  const r2 = r * r;
  const minOwnDist2 = minOwnDist * minOwnDist;
  const { ownFreshFrames } = params();
  const x0 = Math.max(0, Math.floor(x - r));
  const y0 = Math.max(0, Math.floor(y - r));
  const x1 = Math.min(State.w - 1, Math.ceil(x + r));
  const y1 = Math.min(State.h - 1, Math.ceil(y + r));
  for (let iy = y0; iy <= y1; iy++) {
    for (let ix = x0; ix <= x1; ix++) {
      const dx = ix + 0.5 - x;
      const dy = iy + 0.5 - y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= r2) {
        if (State.collisionMap[indexAt(ix, iy)] === 1) {
          const idx = indexAt(ix, iy);
          const owner = State.ownerMap[idx];
          if (owner === selfOwnerId) {
            // Ignore only very fresh own pixels (current or previous frame) within ignore radius
            const age = State.ageMap[idx] || 0;
            const isFresh = (State.frame - age) <= ownFreshFrames;
            if (isFresh && d2 <= minOwnDist2) continue; // ignore fresh head neighborhood
            // Older own pixels or outside ignore radius => hit
            return { hit: true, reason: 'trail', owner, d2, age };
          }
        }
      }
    }
  }
  return { hit: false, reason: 'none', owner: 0 };
}

// Power-up system
const POWERUP_TYPES = {
  SPEED_BOOST: { id: 'speedBoost', color: '#fbbf24', symbol: '⚡' },
  INVULNERABILITY: { id: 'invulnerability', color: '#a78bfa', symbol: '◆' },
};

function spawnPowerup() {
  const { cfg } = params();
  if (!cfg.powerupsEnabled) return;

  // Build available types based on config
  const available = [];
  if (cfg.speedBoostEnabled) available.push(POWERUP_TYPES.SPEED_BOOST);
  if (cfg.invulnerabilityEnabled) available.push(POWERUP_TYPES.INVULNERABILITY);
  if (available.length === 0) return;

  const type = available[Math.floor(Math.random() * available.length)];
  const margin = 60 * dpi;
  const x = margin + Math.random() * (State.w - 2 * margin);
  const y = margin + Math.random() * (State.h - 2 * margin);
  const despawnAt = State.time + cfg.powerupLifetime;

  State.powerups.push({ type, x, y, despawnAt });
}

function drawPowerups() {
  const { cfg } = params();
  const sizePx = cfg.powerupSize * dpi;
  State.powerups.forEach(pu => {
    // Clear previous position if it moved or for pulsing effect
    if (pu.lastDrawnR) {
      ctx.fillStyle = '#030712';
      ctx.beginPath();
      ctx.arc(pu.x, pu.y, pu.lastDrawnR * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    
    // Pulsing effect
    const phase = (State.time * 2) % 1;
    const scale = 1.0 + 0.15 * Math.sin(phase * Math.PI * 2);
    const r = sizePx * scale;
    pu.lastDrawnR = r;
    
    // Outer glow
    ctx.fillStyle = pu.type.color + '40';
    ctx.beginPath();
    ctx.arc(pu.x, pu.y, r * 1.5, 0, Math.PI * 2);
    ctx.fill();
    
    // Core
    ctx.fillStyle = pu.type.color;
    ctx.beginPath();
    ctx.arc(pu.x, pu.y, r, 0, Math.PI * 2);
    ctx.fill();
    
    // Symbol
    ctx.fillStyle = '#030712';
    ctx.font = `${sizePx * 1.2}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pu.type.symbol, pu.x, pu.y);
  });
}

function checkPowerupCollections() {
  const { cfg } = params();
  if (!cfg.powerupsEnabled) return;
  
  const collectionRadius = cfg.powerupSize * dpi;
  const sizePx = cfg.powerupSize * dpi;
  
  for (let i = State.powerups.length - 1; i >= 0; i--) {
    const pu = State.powerups[i];
    
    // Check despawn
    if (State.time >= pu.despawnAt) {
      // Clear the power-up visual before removing
      if (pu.lastDrawnR) {
        ctx.fillStyle = '#030712';
        ctx.beginPath();
        ctx.arc(pu.x, pu.y, pu.lastDrawnR * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      State.powerups.splice(i, 1);
      continue;
    }
    
    // Check player collection
    for (const p of State.players) {
      if (!p.alive) continue;
      const dx = p.x - pu.x;
      const dy = p.y - pu.y;
      const dist2 = dx * dx + dy * dy;
      if (dist2 <= collectionRadius * collectionRadius) {
        applyPowerup(p, pu.type);
        // Clear the power-up visual before removing
        if (pu.lastDrawnR) {
          ctx.fillStyle = '#030712';
          ctx.beginPath();
          ctx.arc(pu.x, pu.y, pu.lastDrawnR * 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
        State.powerups.splice(i, 1);
        break;
      }
    }
  }
}

function applyPowerup(player, type) {
  const { cfg } = params();
  
  if (type.id === 'speedBoost') {
    player.speedBoostUntil = State.time + cfg.speedBoostDuration;
    console.log(`P${player.id + 1} collected Speed Boost`);
  } else if (type.id === 'invulnerability') {
    player.invulnerableUntil = State.time + cfg.invulnerabilityDuration;
    console.log(`P${player.id + 1} collected Invulnerability`);
  }
}

function resetRound() {
  State.running = false;
  State.roundOver = false;
  State.time = 0;
  State.powerups = [];
  State.nextPowerupSpawnAt = 0;
  clearCanvas();
  drawBorder();
  initCollisionMap();
  spawnPlayers();
  // draw starting dots and mark them
  const { cfg } = params();
  State.players.forEach((p) => {
    brushCircle(p.x, p.y, cfg.lineWidth / 2, false, p.color, p.id + 1);
  });
  updateScoreboard();
  overlay.style.display = '';
}

function startRound() {
  if (State.players.length < 2) spawnPlayers();
  const { cfg } = params();
  State.players.forEach((p) => {
    p.alive = true;
    p.turning = 0;
    p.powerActive = false;
    p.powerReady = true;
    p.spawnGraceUntil = State.time + cfg.spawnGraceSeconds; // ignore collisions initially
    p.lastX = p.x;
    p.lastY = p.y;
    p.speedBoostUntil = 0;
    p.invulnerableUntil = 0;
    // Initialize gap schedule
    if (cfg.gapsEnabled) {
      const base = cfg.gapEverySeconds;
      const jit = cfg.gapJitterSeconds;
      const jitter = (Math.random() * 2 - 1) * jit;
      const first = Math.max(0.15, Math.min(base, base * 0.5 + jitter));
      p.gapNextAt = State.time + first;
      p.gapActiveUntil = 0;
    } else {
      p.gapNextAt = Infinity;
      p.gapActiveUntil = 0;
    }
  });
  State.running = true;
  State.roundOver = false;
  // Schedule first power-up spawn
  if (cfg.powerupsEnabled) {
    State.nextPowerupSpawnAt = State.time + cfg.powerupSpawnInterval;
  }
  overlay.style.display = 'none';
}

function endRound() {
  State.running = false;
  State.roundOver = true;
  const alive = State.players.filter((p) => p.alive);
  if (alive.length === 1) {
    const winner = alive[0];
    State.scores.set(winner.id, (State.scores.get(winner.id) || 0) + 1);
    updateScoreboard();
  }
  setTimeout(() => { overlay.style.display = ''; }, 400);
}

// Input handling
const pressed = new Set();
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  pressed.add(e.code);
  // Join flow: pressing power key before start marks join
  if (!State.running && !State.roundOver) {
    KEYMAPS.forEach((km, idx) => {
      if (km.power === e.code) State.joined.add(idx);
    });
    updateJoinHint();
  }
});
window.addEventListener('keyup', (e) => {
  pressed.delete(e.code);
});

function updateJoinHint() {
  // Highlight joined players in overlay
  const cards = overlay.querySelectorAll('.card');
  const { cfg } = params();
  cards.forEach((card, i) => {
    if (State.joined.has(i)) {
      const col = (cfg.colors && cfg.colors[i]) ? cfg.colors[i] : '#22d3ee';
      card.style.outline = `2px solid ${col}`;
    } else {
      card.style.outline = 'none';
    }
  });
}

function applyInputs() {
  for (const p of State.players) {
    const km = p.keymap;
    const left = pressed.has(km.left);
    const right = pressed.has(km.right);
    p.turning = (left ? -1 : 0) + (right ? 1 : 0);
    const power = pressed.has(km.power);
    if (power && p.powerReady && !p.powerActive) {
      activatePower(p);
    }
  }
}

function activatePower(p) {
  // Placeholder power: short invulnerability and thicker line for 2 seconds
  p.powerActive = true;
  p.powerReady = false;
  const origColor = p.color;
  p.color = '#fde047';
  const powerDuration = 2000;
  setTimeout(() => {
    p.powerActive = false;
    p.color = origColor;
  }, powerDuration);
  // cooldown
  setTimeout(() => { p.powerReady = true; }, 6000);
}

// Fixed timestep loop
let acc = 0;
let last = performance.now();
const dt = 1 / 120; // 120 Hz sim

function step() {
  const now = performance.now();
  acc += Math.min(0.1, (now - last) / 1000);
  last = now;

  resizeCanvas();

  while (acc >= dt) {
    tick(dt);
    acc -= dt;
  }
  requestAnimationFrame(step);
}

function tick(dtSec) {
  if (!State.running) return;
  State.time += dtSec;
  State.frame++;
  applyInputs();

  const { speedPx, turn, lineWidthPx, headR, ownIgnoreR, cfg } = params();

  // Power-up spawning
  if (cfg.powerupsEnabled && State.time >= State.nextPowerupSpawnAt) {
    spawnPowerup();
    State.nextPowerupSpawnAt = State.time + cfg.powerupSpawnInterval;
  }

  // Check power-up collections
  checkPowerupCollections();

  // 1) Compute next positions for all players first
  const moves = [];
  for (const p of State.players) {
    if (!p.alive) { moves.push(null); continue; }
    const angleNext = p.angle + p.turning * turn * dtSec;
    // Apply speed boost if active
    const hasSpeedBoost = State.time < p.speedBoostUntil;
    const speed = hasSpeedBoost ? speedPx * cfg.speedBoostMultiplier : speedPx;
    const nx = p.x + Math.cos(angleNext) * speed * dtSec;
    const ny = p.y + Math.sin(angleNext) * speed * dtSec;
    const isInvulnerable = State.time < p.invulnerableUntil;
    moves.push({ p, angleNext, nx, ny, isInvulnerable });
  }

  // 2) Compute gap state once per player this frame
  const inGapNow = new Array(moves.length).fill(false);
  if (cfg.gapsEnabled) {
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      if (!m) continue;
      const p = m.p;
      const was = p._gapWasIn || false;
      if (State.time >= p.gapNextAt) {
        p.gapActiveUntil = State.time + cfg.gapDurationSeconds;
        // schedule next occurrence
        const base = cfg.gapEverySeconds;
        const jit = cfg.gapJitterSeconds;
        const jitter = (Math.random() * 2 - 1) * jit;
        p.gapNextAt = State.time + cfg.gapDurationSeconds + Math.max(0.1, base + jitter);
      }
      inGapNow[i] = State.time < p.gapActiveUntil;
      if (inGapNow[i] !== was) {
        // eslint-disable-next-line no-console
        console.log(`P${p.id + 1} gap ${inGapNow[i] ? 'START' : 'END'} at t=${State.time.toFixed(3)} (nextAt=${(p.gapNextAt - State.time).toFixed(3)}s)`);
        p._gapWasIn = inGapNow[i];
      }
    }
  }

  // 2b) Pre-mark other players' segments into collision map for attribution (without drawing)
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    if (!m) continue;
    for (let j = 0; j < moves.length; j++) {
      if (i === j) continue;
      const n = moves[j];
      if (!n) continue;
      // Skip marking if player is invulnerable (phased out)
      if (n.isInvulnerable) continue;
      if (!cfg.gapsEnabled || !inGapNow[j]) {
        markSegmentCollisionOnly(n.p.x, n.p.y, n.nx, n.ny, lineWidthPx, n.p.id + 1);
      }
    }
  }

  // 3) Collision checks and state updates, do not draw yet
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    if (!m) continue;
    const { p, angleNext, nx, ny, isInvulnerable } = m;
    p.angle = angleNext;

    const underSpawnGrace = p.spawnGraceUntil && State.time < p.spawnGraceUntil;
    if (!p.powerActive && !underSpawnGrace && !isInvulnerable) {
      // Check others first
      let col = collidesCircleOthers(nx, ny, headR, p.id + 1);
      if (col.hit) {
        p.alive = false;
        console.log(`Player ${p.id + 1} died: ${col.reason} (hit P${col.owner}) at (${nx.toFixed(1)}, ${ny.toFixed(1)}) d2=${col.d2?.toFixed?.(3)} frame=${State.frame}`);
        continue;
      }
      // Then own older trail
      col = collidesCircleOwn(nx, ny, headR, p.id + 1, ownIgnoreR);
      if (col.hit) {
        p.alive = false;
        const ageDelta = col.age != null ? (State.frame - col.age) : null;
        console.log(`Player ${p.id + 1} died: ${col.reason} (own) at (${nx.toFixed(1)}, ${ny.toFixed(1)}) d2=${col.d2?.toFixed?.(3)} ageDelta=${ageDelta} headR=${headR.toFixed(2)} ownIgnoreR=${ownIgnoreR.toFixed(2)} frame=${State.frame}`);
        continue;
      }
      // Also check OOB explicitly here for consistency
      if (isOutOfBounds(nx, ny)) {
        p.alive = false;
        console.log(`Player ${p.id + 1} died: oob at (${nx.toFixed(1)}, ${ny.toFixed(1)})`);
        continue;
      }
    }
    // Defer drawing; update positions now
    p.lastX = p.x; p.lastY = p.y; p.x = nx; p.y = ny;
  }

  // 4) Draw and permanently mark segments for survivors
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    if (!m) continue;
    const { p, nx, ny, isInvulnerable } = m;
    if (!p.alive) continue;
    
    if (isInvulnerable) {
      // Clear previous invulnerability dot if it exists
      if (p.invulnDotX || p.invulnDotY) {
        const dotSize = lineWidthPx * 0.35;
        ctx.fillStyle = '#030712';
        ctx.beginPath();
        ctx.arc(p.invulnDotX, p.invulnDotY, dotSize, 0, Math.PI * 2);
        ctx.fill();
      }
      // Draw only a small dot for invulnerable players (no trail, no collision marking)
      const dotSize = lineWidthPx * 0.3;
      ctx.fillStyle = p.color + 'cc'; // semi-transparent
      ctx.beginPath();
      ctx.arc(nx, ny, dotSize, 0, Math.PI * 2);
      ctx.fill();
      // Store current position for next frame's clearing
      p.invulnDotX = nx;
      p.invulnDotY = ny;
    } else {
      // Clear any lingering invulnerability dot when effect ends
      if (p.invulnDotX || p.invulnDotY) {
        const dotSize = lineWidthPx * 0.35;
        ctx.fillStyle = '#030712';
        ctx.beginPath();
        ctx.arc(p.invulnDotX, p.invulnDotY, dotSize, 0, Math.PI * 2);
        ctx.fill();
        p.invulnDotX = 0;
        p.invulnDotY = 0;
      }
      // Normal trail drawing and marking
      // Respect gaps for this player's trail (use per-frame computed state)
      if (!cfg.gapsEnabled || !inGapNow[i]) {
        markAndDrawSegment(p.lastX, p.lastY, nx, ny, lineWidthPx, p.color, p.id + 1);
      }
    }
  }

  // Draw power-ups on top of trails
  drawPowerups();

  const aliveNow = State.players.reduce((n, pl) => n + (pl.alive ? 1 : 0), 0);
  if (aliveNow <= 1) endRound();
}

// Wire controls
startBtn.addEventListener('click', () => {
  if (!State.running) startRound();
});
resetBtn.addEventListener('click', () => {
  State.joined.clear();
  // Preselect P1 and P2
  State.joined.add(0); State.joined.add(1);
  resetRound();
  updateJoinHint();
});

// Initial layout and round
function bootstrap() {
  // Set CSS size and internal size
  function setCssSize() {
    // keep 16:9 area inside available height
    const parent = canvas.parentElement;
    const pw = parent.clientWidth;
    const ph = parent.clientHeight;
    const { cfg } = params();
    let w = pw, h = Math.floor((pw / 16) * 9);
    if (h > ph) { h = ph; w = Math.floor((ph / 9) * 16); }
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
  }
  window.addEventListener('resize', setCssSize);
  setCssSize();

  resizeCanvas();
  initCollisionMap();
  clearCanvas();
  drawBorder();
  // Default preselection on first load
  if (State.joined.size < 2) { State.joined.add(0); State.joined.add(1); }
  spawnPlayers();
  updateScoreboard();
  updateJoinHint();
  setupSettingsUI();
  requestAnimationFrame(step);
}

bootstrap();
