// TIDEFALL BANNER — a complete, original turn-based tactics campaign.
// Four tide-wardens (Kaia, Bram, Sera, Nox) fight rust corsairs across three
// hand-built maps. Grid movement with terrain costs, cover and high ground,
// 2 action points per hero, three cooldown abilities each, telegraphed enemy
// intents, a full enemy AI phase, victory / defeat / campaign-complete screens
// and instant restart. Mouse and keyboard, static files, no network: every
// pixel is drawn on this canvas and every sound is synthesized.
import { COLS, ROWS, TERRAIN, HEROES, ENEMY_KINDS, MISSIONS } from './data.js';
import { sfx, setMuted, isMuted } from './audio.js';

const W = 1280, H = 480;
const OX = 14, OY = 58, TILE = 52;               // board origin + tile size
const PANEL_X = 806, PANEL_W = 460;
const canvas = document.getElementById('bg');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
let seed = Number(params.get('seed') || 7) >>> 0;

// ------------------------------------------------------------------ utilities
function rng() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const key = (x, y) => x + ',' + y;
const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(str, x, y, size = 13, color = '#f3ead8', align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function wrap(str, x, y, maxW, size = 11.5, color = '#cfd8e3', lh = 14, weight = 500) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  const words = String(str).split(' '); let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      text(line.trim(), x, yy, size, color, 'left', weight); yy += lh; line = '';
    }
    line += word + ' ';
  }
  if (line.trim()) text(line.trim(), x, yy, size, color, 'left', weight);
  return yy;
}

// ---------------------------------------------------------------------- state
const S = {
  screen: 'title',            // title | battle | victory | defeat | campaign
  mission: 0, round: 1, phase: 'player',   // player | enemy | over
  units: [], selected: null, mode: 'move', ability: null,
  cursor: { x: 1, y: 1 }, hover: null, buttons: [],
  log: [], floaters: [], particles: [], beams: [],
  stats: { dealt: 0, taken: 0, kills: 0, rounds: 0 },
  carryHp: null, busy: false, banner: null, showHelp: false, t: 0,
};
const mission = () => MISSIONS[S.mission];
const heroes = () => S.units.filter((u) => u.side === 'hero' && u.hp > 0);
const foes = () => S.units.filter((u) => u.side === 'foe' && u.hp > 0);
const unitAt = (x, y) => S.units.find((u) => u.hp > 0 && u.x === x && u.y === y);
const terrainAt = (x, y) => TERRAIN[mission().map[y][x]] || TERRAIN['.'];
const terrainChar = (x, y) => mission().map[y][x];
const sel = () => S.units.find((u) => u.id === S.selected && u.hp > 0);

function log(msg) { S.log.push(msg); if (S.log.length > 30) S.log.shift(); }
function floater(x, y, str, color = '#ffd166', big = false) {
  S.floaters.push({ x, y, str, color, big, born: S.t });
}
function burst(x, y, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, v = 30 + rng() * 90;
    S.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, color, born: S.t, life: 0.5 + rng() * 0.4 });
  }
}
const tileCx = (x) => OX + x * TILE + TILE / 2;
const tileCy = (y) => OY + y * TILE + TILE / 2;

// ------------------------------------------------------------------ setup
function makeUnit(def, side, x, y, idx) {
  return {
    id: side + '-' + (def.id || def.name) + '-' + idx,
    side, name: def.name, role: def.role || def.name, icon: def.icon, weapon: def.weapon,
    x, y, hp: def.hp, maxHp: def.hp, ap: 2, maxAp: 2, move: def.move, range: def.range,
    dmg: def.dmg, speed: def.speed, color: def.color, dark: def.dark, skin: def.skin,
    hair: def.hair, hairStyle: def.hairStyle, boss: !!def.boss, blurb: def.blurb || '',
    shield: 0, burn: 0, stun: 0, marked: 0, flash: 0, intent: null,
    abilities: (def.abilities || []).map((a) => ({ ...a, cdLeft: 0 })),
  };
}

function startMission(idx, keepHp = false) {
  S.mission = idx; S.round = 1; S.phase = 'player'; S.screen = 'battle';
  S.mode = 'move'; S.ability = null; S.busy = false; S.banner = null;
  S.floaters = []; S.particles = []; S.beams = []; S.log = [];
  const m = mission();
  S.units = HEROES.map((h, i) => {
    const u = makeUnit(h, 'hero', m.heroes[i][0], m.heroes[i][1], i);
    if (keepHp && S.carryHp && S.carryHp[h.id] != null) u.hp = clamp(S.carryHp[h.id], 1, u.maxHp);
    return u;
  });
  m.enemies.forEach(([kind, x, y], i) => S.units.push(makeUnit(ENEMY_KINDS[kind], 'foe', x, y, i)));
  S.selected = S.units[0].id;
  S.cursor = { x: S.units[0].x, y: S.units[0].y };
  log(`⚑ ${m.name} — ${m.objective}`);
  log('Select a hero, click a glowing tile to move, click a foe in range to attack.');
  planIntents();
  showBanner(m.name, m.place);
}

function showBanner(title, sub) { S.banner = { title, sub, born: S.t }; }

// ------------------------------------------------------------- movement/range
function reachable(u, budget = u.move) {
  // Dijkstra over terrain costs; occupied tiles and reef rock block the way.
  const best = new Map([[key(u.x, u.y), 0]]);
  const prev = new Map();
  const queue = [[0, u.x, u.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [cost, x, y] = queue.shift();
    if (cost > best.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBoard(nx, ny)) continue;
      const t = terrainAt(nx, ny);
      if (t.blocked) continue;
      const occ = unitAt(nx, ny);
      if (occ && occ !== u) continue;
      const nc = cost + t.cost;
      if (nc > budget) continue;
      if (nc < (best.get(key(nx, ny)) ?? Infinity)) {
        best.set(key(nx, ny), nc); prev.set(key(nx, ny), key(x, y));
        queue.push([nc, nx, ny]);
      }
    }
  }
  best.delete(key(u.x, u.y));
  return { tiles: best, prev };
}
function pathTo(u, tx, ty) {
  const { tiles, prev } = reachable(u);
  if (!tiles.has(key(tx, ty))) return null;
  const path = []; let cur = key(tx, ty);
  while (cur && cur !== key(u.x, u.y)) {
    const [x, y] = cur.split(',').map(Number); path.unshift({ x, y }); cur = prev.get(cur);
  }
  return path;
}
const effRange = (u) => u.range + (terrainAt(u.x, u.y).high ? 1 : 0);
function attackTargets(u) {
  const pool = u.side === 'hero' ? foes() : heroes();
  return pool.filter((t) => dist(u, t) <= effRange(u));
}
function abilityTiles(u, ab) {
  const out = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (Math.abs(x - u.x) + Math.abs(y - u.y) <= ab.range) out.push({ x, y });
  }
  return out;
}

// ------------------------------------------------------------------- combat
function damage(target, amount, source, opts = {}) {
  let dmg = amount;
  if (source && terrainAt(source.x, source.y).high && !opts.noHigh) dmg += 2;
  if (target.marked > 0 && source && source.side !== target.side) dmg += 4;
  if (!opts.ignoreCover && source && dist(source, target) > 1) dmg -= terrainAt(target.x, target.y).cover;
  // Flanking: an ally of the attacker stands beside the target too.
  if (source && S.units.some((u) => u.hp > 0 && u.side === source.side && u !== source && dist(u, target) === 1)) dmg += 2;
  dmg = Math.max(1, Math.round(dmg));
  const crit = !opts.noCrit && rng() < 0.15;
  if (crit) dmg = Math.round(dmg * 1.6);
  let left = dmg;
  if (target.shield > 0) { const absorbed = Math.min(target.shield, left); target.shield -= absorbed; left -= absorbed; }
  target.hp -= left; target.flash = S.t;
  if (source && source.side === 'hero') S.stats.dealt += dmg;
  if (target.side === 'hero') S.stats.taken += dmg;
  floater(tileCx(target.x), tileCy(target.y) - 34, (crit ? 'CRIT −' : '−') + dmg, crit ? '#ffe45e' : (target.side === 'hero' ? '#ff8fa3' : '#ffd166'), crit);
  burst(tileCx(target.x), tileCy(target.y) - 10, crit ? '#ffe45e' : '#ff9f6e', crit ? 22 : 12);
  if (opts.burn) target.burn = Math.max(target.burn, 2);
  if (opts.stun) { target.stun = 1; floater(tileCx(target.x), tileCy(target.y) - 52, 'STUNNED', '#cdb4ff', true); }
  if (target.hp <= 0) {
    target.hp = 0;
    burst(tileCx(target.x), tileCy(target.y) - 8, target.color, 30);
    floater(tileCx(target.x), tileCy(target.y) - 46, target.boss ? '☠ VEX FALLS' : '✚ DOWN', '#ffffff', true);
    log(`${target.icon} ${target.name} is defeated${source ? ' by ' + source.name : ''}.`);
    if (target.side === 'foe') S.stats.kills++;
    sfx.death();
  } else if (crit) sfx.crit(); else sfx.hit();
  return dmg;
}
function heal(target, amount, source) {
  const real = Math.min(amount, target.maxHp - target.hp);
  target.hp += real;
  floater(tileCx(target.x), tileCy(target.y) - 34, '+' + real + ' HP', '#7bf1a8');
  burst(tileCx(target.x), tileCy(target.y) - 12, '#7bf1a8', 12);
  if (source) log(`${source.name} mends ${target.name} for ${real}.`);
  sfx.heal();
}
function checkEnd() {
  if (S.screen !== 'battle') return true;
  if (foes().length === 0) {
    S.phase = 'over'; S.stats.rounds += S.round;
    S.carryHp = {};
    for (const u of S.units.filter((x) => x.side === 'hero')) {
      const def = HEROES.find((h) => h.name === u.name);
      S.carryHp[def.id] = u.hp > 0 ? Math.min(u.maxHp, u.hp + Math.ceil(u.maxHp * 0.5)) : Math.ceil(u.maxHp * 0.5);
    }
    S.screen = S.mission >= MISSIONS.length - 1 ? 'campaign' : 'victory';
    sfx.victory();
    return true;
  }
  if (heroes().length === 0) { S.phase = 'over'; S.screen = 'defeat'; sfx.defeat(); return true; }
  return false;
}
function spendAp(u, n = 1) {
  u.ap = Math.max(0, u.ap - n);
  if (checkEnd()) return;
  if (u.side === 'hero' && u.ap === 0) {
    const next = heroes().find((h) => h.ap > 0);
    if (next) { S.selected = next.id; S.mode = 'move'; S.ability = null; S.cursor = { x: next.x, y: next.y }; }
  }
}

// -------------------------------------------------------------- player acts
function doMove(u, x, y) {
  const path = pathTo(u, x, y);
  if (!path || u.ap < 1) return false;
  u.x = x; u.y = y; S.cursor = { x, y };
  log(`${u.icon} ${u.name} moves to ${terrainAt(x, y).name.toLowerCase()}.`);
  sfx.move(); planIntents(); spendAp(u, 1);
  return true;
}
function doAttack(u, target) {
  if (u.ap < 1 || dist(u, target) > effRange(u)) return false;
  S.beams.push({ x1: tileCx(u.x), y1: tileCy(u.y) - 18, x2: tileCx(target.x), y2: tileCy(target.y) - 18, color: u.range > 1 ? '#ffe9a8' : '#ffffff', born: S.t });
  if (u.range > 1) sfx.shoot();
  const dealt = damage(target, u.dmg, u);
  log(`${u.icon} ${u.name} hits ${target.name} for ${dealt}.`);
  planIntents(); spendAp(u, 1);
  return true;
}
function doAbility(u, ab, x, y) {
  const target = unitAt(x, y);
  const free = ab.kind === 'dash';
  if (ab.cdLeft > 0 || (!free && u.ap < 1)) return false;
  if (Math.abs(x - u.x) + Math.abs(y - u.y) > ab.range && ab.kind !== 'rally') return false;
  let used = false;
  if (ab.kind === 'strike' || ab.kind === 'stun' || ab.kind === 'mark') {
    if (!target || target.side === u.side) return false;
    if (ab.kind === 'mark') {
      target.marked = 2; floater(tileCx(x), tileCy(y) - 40, '👁 MARKED +4', '#cdb4ff', true);
      log(`${u.name} marks ${target.name} — every hit lands +4 harder.`);
    } else {
      S.beams.push({ x1: tileCx(u.x), y1: tileCy(u.y) - 18, x2: tileCx(x), y2: tileCy(y) - 18, color: '#cdb4ff', born: S.t });
      const dealt = damage(target, ab.power, u, { ignoreCover: true, stun: ab.kind === 'stun' });
      log(`${u.icon} ${u.name}'s ${ab.name} hits ${target.name} for ${dealt}.`);
    }
    used = true;
  } else if (ab.kind === 'blast') {
    const aroundSelf = ab.range <= 1;
    const cx = aroundSelf ? u.x : x, cy = aroundSelf ? u.y : y;
    burst(tileCx(cx), tileCy(cy) - 10, '#ffb703', 34);
    let hits = 0;
    for (const t of foes()) {
      if (Math.abs(t.x - cx) <= 1 && Math.abs(t.y - cy) <= 1) {
        damage(t, ab.power, u, { burn: ab.id === 'fireball' }); hits++;
      }
    }
    log(`${u.icon} ${u.name}'s ${ab.name} catches ${hits} foe${hits === 1 ? '' : 's'}.`);
    sfx.magic(); used = true;
  } else if (ab.kind === 'heal' || ab.kind === 'ward') {
    if (!target || target.side !== u.side) return false;
    if (ab.kind === 'heal') heal(target, ab.power, u);
    else {
      target.shield += ab.power;
      floater(tileCx(x), tileCy(y) - 40, '🛡 +' + ab.power, '#9be7ff', true);
      log(`${u.name} wards ${target.name} (+${ab.power} shield).`); sfx.shield();
    }
    used = true;
  } else if (ab.kind === 'dash') {
    if (target || terrainAt(x, y).blocked) return false;
    const { tiles } = reachable(u, ab.power);
    if (!tiles.has(key(x, y))) return false;
    burst(tileCx(u.x), tileCy(u.y) - 10, '#b8f1ff', 18);
    u.x = x; u.y = y; S.cursor = { x, y };
    burst(tileCx(x), tileCy(y) - 10, '#b8f1ff', 18);
    log(`${u.icon} ${u.name} mist-steps across the field.`);
    sfx.magic(); used = true;
  } else if (ab.kind === 'rally') {
    for (const h of heroes()) { heal(h, ab.power, null); h.shield += 4; }
    log(`🚩 ${u.name} raises the banner — the squad rallies!`);
    sfx.turn(); used = true;
  }
  if (!used) return false;
  ab.cdLeft = ab.cd;
  S.mode = 'move'; S.ability = null;
  planIntents();
  if (!free) spendAp(u, 1); else checkEnd();
  return true;
}

// ------------------------------------------------------------------ enemy AI
function planIntents() {
  for (const f of foes()) {
    if (f.stun > 0) { f.intent = { icon: '💫', label: 'stunned' }; continue; }
    if (f.role === 'Patch Surgeon') {
      const hurt = foes().filter((o) => o.hp < o.maxHp).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      f.intent = hurt ? { icon: '✚', label: 'mend ' + hurt.name.split(' ')[0] } : { icon: '➤', label: 'advance' };
      continue;
    }
    const targets = attackTargets(f);
    if (targets.length) {
      const t = targets.sort((a, b) => a.hp - b.hp)[0];
      f.intent = { icon: '⚔', label: `${f.dmg} → ${t.name}` };
    } else f.intent = { icon: '➤', label: 'advance' };
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function enemyPhase() {
  if (S.phase !== 'player' || S.screen !== 'battle' || S.busy) return;
  S.phase = 'enemy'; S.busy = true; S.mode = 'move'; S.ability = null;
  log(`— Enemy phase · round ${S.round} —`);
  sfx.enemyTurn();
  await sleep(SHOT ? 0 : 550);
  for (const f of foes().slice()) {
    if (S.screen !== 'battle') break;
    if (f.hp <= 0) continue;
    if (f.burn > 0) { f.burn--; damage(f, 3, null, { noCrit: true, noHigh: true }); log(`🔥 ${f.name} burns for 3.`); if (checkEnd()) break; }
    if (f.stun > 0) { f.stun = 0; floater(tileCx(f.x), tileCy(f.y) - 40, '💫 STUNNED', '#cdb4ff'); await sleep(SHOT ? 0 : 420); continue; }
    await enemyAct(f);
    await sleep(SHOT ? 0 : 380);
    if (checkEnd()) break;
  }
  if (S.screen === 'battle') {
    S.round++; S.phase = 'player';
    for (const h of heroes()) {
      h.ap = h.maxAp;
      for (const ab of h.abilities) ab.cdLeft = Math.max(0, ab.cdLeft - 1);
      if (terrainAt(h.x, h.y).shrine && h.hp < h.maxHp) heal(h, 4, null);
      if (h.burn > 0) { h.burn--; damage(h, 3, null, { noCrit: true, noHigh: true }); }
    }
    for (const f of foes()) if (f.marked > 0) f.marked--;
    const first = heroes()[0];
    if (first) { S.selected = first.id; S.cursor = { x: first.x, y: first.y }; }
    log(`— Round ${S.round}: your move, Warden. —`);
    showBanner('ROUND ' + S.round, 'Your move');
    sfx.turn(); planIntents();
  }
  S.busy = false;
}
async function enemyAct(f) {
  // Medic first: mend the most wounded ally in reach, else move toward them.
  if (f.role === 'Patch Surgeon') {
    const hurt = foes().filter((o) => o !== f && o.hp < o.maxHp).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (hurt && dist(f, hurt) <= 2) { heal(hurt, 9, f); return; }
    if (hurt) { moveToward(f, hurt); if (dist(f, hurt) <= 2) { heal(hurt, 9, f); return; } }
  }
  let targets = attackTargets(f);
  if (!targets.length) {
    const prey = heroes().sort((a, b) => dist(f, a) - dist(f, b) || a.hp - b.hp)[0];
    if (prey) moveToward(f, prey);
    targets = attackTargets(f);
    await sleep(SHOT ? 0 : 300);
  }
  if (targets.length && heroes().length) {
    const t = targets.sort((a, b) => a.hp - b.hp)[0];
    // Boss and brute sometimes unleash a heavier special.
    const special = (f.boss || f.role === 'Hull Brute') && rng() < 0.35;
    S.beams.push({ x1: tileCx(f.x), y1: tileCy(f.y) - 18, x2: tileCx(t.x), y2: tileCy(t.y) - 18, color: '#ff8fa3', born: S.t });
    if (f.range > 1) sfx.shoot();
    const dealt = damage(t, f.dmg + (special ? 4 : 0), f, { stun: special && f.role === 'Hull Brute' });
    log(`${f.icon} ${f.name}${special ? ' unleashes a heavy blow on' : ' hits'} ${t.name} for ${dealt}.`);
    if (f.role === 'Gloam Hexer' && t.hp > 0) t.burn = Math.max(t.burn, 1);
  }
  planIntents();
}
function moveToward(f, prey) {
  const { tiles } = reachable(f);
  let bestTile = null, bestScore = Infinity;
  for (const k of tiles.keys()) {
    const [x, y] = k.split(',').map(Number);
    const d = Math.abs(x - prey.x) + Math.abs(y - prey.y);
    const inRange = d <= effRange({ ...f, x, y }) ? -10 : 0;
    const coverBonus = f.range > 1 ? -terrainAt(x, y).cover : 0;
    const score = d + inRange + coverBonus + rng() * 0.4;
    if (score < bestScore) { bestScore = score; bestTile = { x, y }; }
  }
  if (bestTile && (bestTile.x !== f.x || bestTile.y !== f.y)) {
    burst(tileCx(f.x), tileCy(f.y) - 6, '#8a97a8', 6);
    f.x = bestTile.x; f.y = bestTile.y;
    sfx.move();
  }
}

// ------------------------------------------------------------------ drawing
function button(x, y, w, h, label, action, opts = {}) {
  S.buttons.push({ x, y, w, h, action, disabled: !!opts.disabled });
  const hover = S.hover && S.hover.x >= x && S.hover.x <= x + w && S.hover.y >= y && S.hover.y <= y + h;
  ctx.fillStyle = opts.disabled ? 'rgba(70,80,95,.55)' : (opts.fill || (hover ? '#2b4a67' : '#1d3448'));
  rr(x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = opts.stroke || (hover && !opts.disabled ? '#ffd166' : 'rgba(255,209,102,.45)');
  ctx.lineWidth = hover && !opts.disabled ? 2 : 1.2; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, opts.size || 13.5, opts.disabled ? '#8a97a8' : (opts.color || '#f3ead8'), 'center', 700);
}
function hpBar(x, y, w, u, h = 6) {
  ctx.fillStyle = 'rgba(5,10,18,.75)'; rr(x - 1, y - 1, w + 2, h + 2, 3); ctx.fill();
  const frac = clamp(u.hp / u.maxHp, 0, 1);
  ctx.fillStyle = u.side === 'hero' ? (frac > 0.35 ? '#43d17c' : '#ffb703') : (frac > 0.35 ? '#ef476f' : '#ff8fa3');
  if (frac > 0) { rr(x, y, Math.max(4, w * frac), h, 3); ctx.fill(); }
  if (u.shield > 0) { ctx.fillStyle = '#9be7ff'; rr(x, y - 4, Math.min(w, u.shield * 2.2), 3, 2); ctx.fill(); }
}

function drawBackground() {
  const th = mission().theme;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Distant tide-light sparkles + a low moon/sun, deterministic per mission.
  let s = 1234 + S.mission * 777;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  ctx.fillStyle = 'rgba(255,240,200,.5)';
  for (let i = 0; i < 70; i++) { const x = rand() * W, y = rand() * 52; ctx.fillRect(x, y, 2, 2); }
  const mg = ctx.createRadialGradient(1210, 26, 4, 1210, 26, 46);
  mg.addColorStop(0, 'rgba(255,233,168,.95)'); mg.addColorStop(0.35, 'rgba(255,209,102,.55)'); mg.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(1210, 26, 46, 0, Math.PI * 2); ctx.fill();
}

function drawTile(x, y) {
  const th = mission().theme;
  const px = OX + x * TILE, py = OY + y * TILE;
  const ch = terrainChar(x, y);
  ctx.fillStyle = (x + y) % 2 ? th.tileA : th.tileB;
  if (ch === 'W') ctx.fillStyle = th.water;
  if (ch === 'H') ctx.fillStyle = (x + y) % 2 ? '#c9a86a' : '#bb9a5c';
  if (ch === 'S') ctx.fillStyle = '#3d6e8f';
  ctx.fillRect(px, py, TILE, TILE);
  // Painterly speckle, stable per tile.
  let s = (x * 73856093) ^ (y * 19349663) ^ (S.mission * 83492791);
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  ctx.fillStyle = 'rgba(255,255,255,.07)';
  for (let i = 0; i < 4; i++) ctx.fillRect(px + 4 + rand() * 42, py + 4 + rand() * 42, 3, 2);
  ctx.strokeStyle = 'rgba(6,16,26,.35)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  const cx = px + TILE / 2, cy = py + TILE / 2;
  if (ch === 'F') { // tidewood trees
    for (const [dx, dy, sc] of [[-11, 6, 0.8], [9, 2, 1], [0, -8, 0.65]]) {
      ctx.fillStyle = '#4a3220'; ctx.fillRect(cx + dx - 2, cy + dy + 6 * sc, 4, 8 * sc);
      ctx.fillStyle = '#14532d';
      ctx.beginPath(); ctx.moveTo(cx + dx, cy + dy - 18 * sc); ctx.lineTo(cx + dx - 11 * sc, cy + dy + 8 * sc); ctx.lineTo(cx + dx + 11 * sc, cy + dy + 8 * sc); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1e7a46';
      ctx.beginPath(); ctx.moveTo(cx + dx, cy + dy - 18 * sc); ctx.lineTo(cx + dx - 6 * sc, cy + dy + 2 * sc); ctx.lineTo(cx + dx + 7 * sc, cy + dy + 2 * sc); ctx.closePath(); ctx.fill();
    }
  } else if (ch === 'C') { // supply crates = cover
    for (const [dx, dy, sz] of [[-13, 2, 22], [4, -8, 18]]) {
      ctx.fillStyle = '#a9743f'; ctx.fillRect(cx + dx, cy + dy, sz, sz);
      ctx.strokeStyle = '#6e451f'; ctx.lineWidth = 2; ctx.strokeRect(cx + dx, cy + dy, sz, sz);
      ctx.beginPath(); ctx.moveTo(cx + dx, cy + dy); ctx.lineTo(cx + dx + sz, cy + dy + sz);
      ctx.moveTo(cx + dx + sz, cy + dy); ctx.lineTo(cx + dx, cy + dy + sz); ctx.stroke();
    }
    text('🛡', px + TILE - 10, py + 11, 11, '#ffe9a8', 'center');
  } else if (ch === 'H') {
    ctx.fillStyle = 'rgba(90,60,20,.45)'; ctx.fillRect(px, py + TILE - 9, TILE, 9);
    ctx.fillStyle = '#8a6a35';
    ctx.beginPath(); ctx.moveTo(cx - 12, cy + 10); ctx.lineTo(cx, cy - 12); ctx.lineTo(cx + 12, cy + 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f5e6c4';
    ctx.beginPath(); ctx.moveTo(cx - 5, cy - 3); ctx.lineTo(cx, cy - 12); ctx.lineTo(cx + 5, cy - 3); ctx.closePath(); ctx.fill();
    text('▲', px + 10, py + 11, 10, '#fff3d6', 'center', 800);
  } else if (ch === 'W') {
    ctx.strokeStyle = 'rgba(210,245,255,.75)'; ctx.lineWidth = 2;
    for (const dy of [-11, 1, 13]) {
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) ctx.lineTo(px + 7 + i * 10, cy + dy + Math.sin(i * 1.7 + x) * 2.4);
      ctx.stroke();
    }
  } else if (ch === 'R') {
    ctx.fillStyle = '#5b6675';
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy + 15); ctx.lineTo(cx - 12, cy - 8); ctx.lineTo(cx - 2, cy - 17);
    ctx.lineTo(cx + 11, cy - 10); ctx.lineTo(cx + 18, cy + 15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7d8a9c';
    ctx.beginPath(); ctx.moveTo(cx - 2, cy - 17); ctx.lineTo(cx + 11, cy - 10); ctx.lineTo(cx + 4, cy + 8); ctx.lineTo(cx - 7, cy + 2); ctx.closePath(); ctx.fill();
  } else if (ch === 'S') {
    const pulse = SHOT ? 0.6 : 0.45 + Math.sin(S.t * 2.4) * 0.2;
    ctx.strokeStyle = `rgba(155,231,255,${pulse + 0.3})`; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.stroke();
    text('✚', cx, cy + 1, 15, '#d8f7ff', 'center', 800);
  }
}

function drawHighlights() {
  const u = sel();
  if (S.screen !== 'battle' || S.phase !== 'player' || !u || S.busy) return;
  const pulse = SHOT ? 0.40 : 0.34 + Math.sin(S.t * 4) * 0.08;
  if (S.mode === 'move' && u.ap > 0) {
    const { tiles } = reachable(u);
    for (const k of tiles.keys()) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = `rgba(64,224,255,${pulse})`;
      ctx.fillRect(OX + x * TILE + 2, OY + y * TILE + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(220,250,255,.9)';
      ctx.beginPath(); ctx.arc(tileCx(x), tileCy(y), 3, 0, Math.PI * 2); ctx.fill();
    }
    // Path preview to the hovered / cursor tile.
    const t = S.hoverTile || S.cursor;
    const path = t && pathTo(u, t.x, t.y);
    if (path) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.setLineDash([2, 6]); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tileCx(u.x), tileCy(u.y));
      for (const p of path) ctx.lineTo(tileCx(p.x), tileCy(p.y));
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  if ((S.mode === 'move' || S.mode === 'attack') && u.ap > 0) {
    for (const t of attackTargets(u)) {
      ctx.strokeStyle = '#ff4757'; ctx.lineWidth = 3;
      rr(OX + t.x * TILE + 3, OY + t.y * TILE + 3, TILE - 6, TILE - 6, 7); ctx.stroke();
      text('⚔' + u.dmg, tileCx(t.x), OY + t.y * TILE - 2, 12, '#ffccd2', 'center', 800);
    }
  }
  if (S.mode === 'ability' && S.ability) {
    const ab = S.ability;
    const tiles = ab.kind === 'dash'
      ? [...reachable(u, ab.power).tiles.keys()].map((k) => { const [x, y] = k.split(',').map(Number); return { x, y }; })
      : abilityTiles(u, ab);
    for (const { x, y } of tiles) {
      ctx.fillStyle = 'rgba(205,180,255,.30)';
      ctx.fillRect(OX + x * TILE + 2, OY + y * TILE + 2, TILE - 4, TILE - 4);
    }
    const t = S.hoverTile || S.cursor;
    if (t && ab.kind === 'blast' && ab.range > 1) {
      ctx.fillStyle = 'rgba(255,150,60,.45)'; ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 2.5;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = t.x + dx, y = t.y + dy;
        if (!inBoard(x, y)) continue;
        ctx.fillRect(OX + x * TILE + 2, OY + y * TILE + 2, TILE - 4, TILE - 4);
        ctx.strokeRect(OX + x * TILE + 2, OY + y * TILE + 2, TILE - 4, TILE - 4);
      }
    }
  }
  // Cursor frame
  ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 2;
  const c = S.hoverTile || S.cursor;
  if (c && inBoard(c.x, c.y)) {
    const px = OX + c.x * TILE, py = OY + c.y * TILE, L = 13;
    ctx.beginPath();
    for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
      ctx.moveTo(px + sx * TILE + dx * 2, py + sy * TILE + dy * (L + 2));
      ctx.lineTo(px + sx * TILE + dx * 2, py + sy * TILE + dy * 2);
      ctx.lineTo(px + sx * TILE + dx * (L + 2), py + sy * TILE + dy * 2);
    }
    ctx.stroke();
  }
}

function drawWeapon(u, cx, cy, s, flip) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(flip * s, s); ctx.lineCap = 'round';
  const steel = '#dfe8f2', gold = '#ffd166', wood = '#7a4a21';
  if (u.weapon === 'sword' || u.weapon === 'cutlass') {
    ctx.strokeStyle = steel; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(10, 2); ctx.lineTo(26, -20); ctx.stroke();
    ctx.strokeStyle = gold; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(6, -2); ctx.lineTo(14, 6); ctx.stroke();
  } else if (u.weapon === 'dagger') {
    ctx.strokeStyle = steel; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(10, 4); ctx.lineTo(21, -8); ctx.stroke();
  } else if (u.weapon === 'shield') {
    ctx.fillStyle = '#b96a2b'; ctx.strokeStyle = gold; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(8, -14); ctx.lineTo(24, -10); ctx.lineTo(24, 8); ctx.quadraticCurveTo(16, 20, 8, 14); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(16, 0, 4, 0, Math.PI * 2); ctx.fill();
  } else if (u.weapon === 'bow') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(14, -4, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(19, -20); ctx.lineTo(19, 12); ctx.stroke();
    ctx.strokeStyle = steel; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(4, -4); ctx.lineTo(24, -4); ctx.stroke();
  } else if (u.weapon === 'crossbow') {
    ctx.strokeStyle = wood; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(26, -2); ctx.stroke();
    ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(24, -13); ctx.lineTo(24, 9); ctx.stroke();
  } else if (u.weapon === 'staff' || u.weapon === 'orb') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(14, 16); ctx.lineTo(18, -22); ctx.stroke();
    const glow = ctx.createRadialGradient(18, -26, 1, 18, -26, 11);
    glow.addColorStop(0, '#fff3d6'); glow.addColorStop(0.4, u.color); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(18, -26, 11, 0, Math.PI * 2); ctx.fill();
  } else if (u.weapon === 'axe') {
    ctx.strokeStyle = wood; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(10, 14); ctx.lineTo(20, -18); ctx.stroke();
    ctx.fillStyle = steel;
    ctx.beginPath(); ctx.moveTo(20, -20); ctx.quadraticCurveTo(34, -14, 30, 0); ctx.quadraticCurveTo(24, -6, 19, -6); ctx.closePath(); ctx.fill();
  } else if (u.weapon === 'saw') {
    ctx.strokeStyle = steel; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(10, 6); ctx.lineTo(25, -6); ctx.stroke();
    text('✚', 18, -14, 13, '#ff4757', 'center', 800);
  }
  ctx.restore();
}

function drawFigure(u, cx, cy, s = 1, opts = {}) {
  const bob = SHOT || opts.still ? 0 : Math.sin(S.t * 2.6 + u.x * 1.3 + u.y) * 1.6;
  const flip = u.side === 'hero' ? 1 : -1;
  const done = u.side === 'hero' && u.ap === 0 && S.screen === 'battle' && S.phase === 'player';
  ctx.save(); ctx.translate(cx, cy + bob); ctx.scale(s, s);
  if (done) ctx.globalAlpha = 0.55;
  // shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(0, 21, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? '#2ec4b6' : '#ff5d5d'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.ellipse(0, 20, 18, 6.5, 0, 0, Math.PI * 2); ctx.stroke();
  // legs + boots
  ctx.strokeStyle = '#26313f'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-4, 6); ctx.lineTo(-7, 19); ctx.moveTo(5, 6); ctx.lineTo(9, 19); ctx.stroke();
  // torso armour with sash
  ctx.fillStyle = u.color;
  rr(-11, -13, 22, 22, 7); ctx.fill();
  ctx.fillStyle = u.dark; rr(-11, 2, 22, 7, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-9, -11); ctx.lineTo(9, 4); ctx.stroke();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(0, -4, 3.4, 0, Math.PI * 2); ctx.fill();
  // arms
  ctx.strokeStyle = u.dark; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-9, -8); ctx.lineTo(-15, 4); ctx.moveTo(9, -8); ctx.lineTo(14, 1); ctx.stroke();
  drawWeapon(u, 2, -2, 1, flip);
  // head
  ctx.fillStyle = u.skin; ctx.beginPath(); ctx.arc(0, -22, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1c2733';
  ctx.beginPath(); ctx.arc(flip * 3.4, -22, 1.5, 0, Math.PI * 2); ctx.fill();
  // hair / headgear per kind
  ctx.fillStyle = u.hair;
  if (u.hairStyle === 'bun') {
    ctx.beginPath(); ctx.arc(0, -27, 9, Math.PI, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-8, -31, 4.6, 0, Math.PI * 2); ctx.fill();
  } else if (u.hairStyle === 'beard') {
    ctx.beginPath(); ctx.arc(0, -27, 9, Math.PI, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -15, 7.5, 6, 0, 0, Math.PI); ctx.fill();
  } else if (u.hairStyle === 'long') {
    ctx.beginPath(); ctx.ellipse(-7, -18, 5, 13, 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -27, 9.4, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  } else if (u.hairStyle === 'hood') {
    ctx.strokeStyle = u.dark; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, -22, 11, Math.PI * 0.8, Math.PI * 2.2); ctx.stroke();
    ctx.fillStyle = u.dark;
    ctx.beginPath(); ctx.moveTo(-11, -26); ctx.lineTo(0, -40); ctx.lineTo(11, -26); ctx.closePath(); ctx.fill();
  } else if (u.hairStyle === 'mohawk') {
    ctx.fillRect(-2.4, -38, 4.8, 12);
  } else if (u.hairStyle === 'cap') {
    ctx.beginPath(); ctx.arc(0, -26, 9.6, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(flip > 0 ? 2 : -15, -27, 13, 3.4);
  } else if (u.hairStyle === 'tricorn') {
    ctx.beginPath(); ctx.ellipse(0, -29, 15, 5.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(0, -31, 3, 0, Math.PI * 2); ctx.fill();
  }
  if (u.flash && S.t - u.flash < 0.22 && !SHOT) {
    ctx.globalAlpha = 0.55; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, -8, 24, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = done ? 0.55 : 1;
  }
  ctx.restore();
}

function drawUnits() {
  const sorted = S.units.filter((u) => u.hp > 0).sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    const cx = tileCx(u.x), cy = tileCy(u.y);
    if (u.id === S.selected && S.screen === 'battle') {
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
      const px = OX + u.x * TILE, py = OY + u.y * TILE;
      rr(px + 2, py + 2, TILE - 4, TILE - 4, 8); ctx.stroke();
      text('▼', cx, py - 7 + (SHOT ? 0 : Math.sin(S.t * 4) * 2), 13, '#ffd166', 'center', 800);
    }
    drawFigure(u, cx, cy + 2, u.boss ? 1.18 : 1);
    hpBar(cx - 19, cy - 40, 38, u, 5.5);
    text(`${u.hp}`, cx + 25, cy - 37, 10.5, '#ffffff', 'left', 800);
    if (u.side === 'hero') {
      for (let i = 0; i < u.maxAp; i++) {
        ctx.fillStyle = i < u.ap ? '#ffd166' : 'rgba(255,255,255,.25)';
        ctx.beginPath(); ctx.arc(cx - 8 + i * 16, cy + 27, 4.6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 1; ctx.stroke();
      }
    }
    const badges = [];
    if (u.shield > 0) badges.push('🛡' + u.shield);
    if (u.burn > 0) badges.push('🔥');
    if (u.marked > 0) badges.push('👁');
    if (u.stun > 0) badges.push('💫');
    if (badges.length) text(badges.join(' '), cx - 24, cy - 24, 10.5, '#ffffff', 'left', 700);
    if (u.side === 'foe' && u.intent && S.screen === 'battle') {
      const label = u.intent.icon + ' ' + u.intent.label;
      ctx.font = '700 10.5px "Segoe UI", system-ui, sans-serif';
      const w = ctx.measureText(label).width + 12;
      ctx.fillStyle = 'rgba(24,10,16,.82)';
      rr(cx - w / 2, cy - 62, w, 17, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(255,120,130,.65)'; ctx.lineWidth = 1; ctx.stroke();
      text(label, cx, cy - 53, 10.5, '#ffd9dd', 'center', 700);
    }
  }
}

function drawEffects() {
  for (const b of S.beams) {
    const age = S.t - b.born; if (age > 0.45) continue;
    ctx.strokeStyle = b.color; ctx.globalAlpha = 1 - age / 0.45; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  S.beams = S.beams.filter((b) => S.t - b.born <= 0.45);
  for (const p of S.particles) {
    const age = S.t - p.born; if (age > p.life) continue;
    ctx.globalAlpha = 1 - age / p.life; ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x + p.vx * age, p.y + p.vy * age + 130 * age * age, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  S.particles = S.particles.filter((p) => S.t - p.born <= p.life);
  for (const f of S.floaters) {
    const age = SHOT ? 0.25 : S.t - f.born; if (age > 1.25) continue;
    ctx.globalAlpha = age > 0.9 ? 1 - (age - 0.9) / 0.35 : 1;
    ctx.font = `800 ${f.big ? 19 : 15}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,10,18,.85)';
    const y = f.y - age * 34;
    ctx.strokeText(f.str, f.x, y);
    ctx.fillStyle = f.color; ctx.fillText(f.str, f.x, y);
  }
  ctx.globalAlpha = 1;
  if (!SHOT) S.floaters = S.floaters.filter((f) => S.t - f.born <= 1.25);
}

function drawPortrait(u, x, y, w, h) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, u.dark); g.addColorStop(1, '#101c2b');
  ctx.fillStyle = g; rr(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = u.color; ctx.lineWidth = 2; ctx.stroke();
  ctx.save(); rr(x, y, w, h, 10); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,.10)';
  ctx.beginPath(); ctx.arc(x + w / 2, y + h * 0.42, w * 0.42, 0, Math.PI * 2); ctx.fill();
  drawFigure(u, x + w / 2, y + h * 0.62, Math.min(w, h) / 52, { still: true });
  ctx.restore();
  text(u.icon, x + 13, y + 13, 15, '#ffffff', 'center');
}

function drawTopBar() {
  ctx.fillStyle = 'rgba(7,14,24,.88)'; ctx.fillRect(0, 0, W, 50);
  ctx.fillStyle = '#ffd166'; ctx.fillRect(0, 50, W, 2);
  text('⚑ TIDEFALL BANNER', 16, 25, 19, '#ffe9a8', 'left', 800);
  text(mission().name + '  ·  Round ' + S.round, 252, 25, 13.5, '#cfd8e3', 'left', 700);
  // Turn order strip: every living unit by speed.
  const order = S.units.filter((u) => u.hp > 0).sort((a, b) => b.speed - a.speed);
  text('TURN ORDER', 468, 11, 9, '#8fa3b8', 'left', 800);
  order.forEach((u, i) => {
    const x = 468 + i * 34, y = 32;
    ctx.fillStyle = u.color; ctx.beginPath(); ctx.arc(x + 13, y, 12.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = u.id === S.selected ? '#ffffff' : (u.side === 'hero' ? '#2ec4b6' : '#ff5d5d');
    ctx.lineWidth = u.id === S.selected ? 3 : 1.6; ctx.stroke();
    text(u.name[0], x + 13, y + 1, 12, '#101c2b', 'center', 800);
    if (u.side === 'hero' && u.ap === 0) { ctx.fillStyle = 'rgba(10,16,26,.55)'; ctx.beginPath(); ctx.arc(x + 13, y, 12.5, 0, Math.PI * 2); ctx.fill(); }
  });
  const phaseLabel = S.screen !== 'battle' ? '' : S.phase === 'player' ? '🟢 YOUR TURN' : '🔴 ENEMY TURN';
  text(phaseLabel, 880, 25, 14, S.phase === 'player' ? '#7bf1a8' : '#ff8fa3', 'left', 800);
  button(1010, 9, 118, 33, '⏭ END TURN', () => enemyPhase(), {
    disabled: S.screen !== 'battle' || S.phase !== 'player' || S.busy,
    fill: '#7a4a12', stroke: '#ffd166', color: '#ffe9a8',
  });
  button(1136, 9, 40, 33, isMuted() ? '🔇' : '🔊', () => { setMuted(!isMuted()); }, { size: 15 });
  button(1184, 9, 40, 33, '↻', () => { if (S.screen !== 'title') startMission(S.mission); }, { size: 17 });
  button(1232, 9, 40, 33, '?', () => { S.showHelp = !S.showHelp; }, { size: 16 });
}

function drawPanel() {
  const x = PANEL_X, y = OY;
  ctx.fillStyle = 'rgba(10,20,34,.92)'; rr(x, y, PANEL_W, 414, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  const u = sel() || heroes()[0];
  if (!u) return;
  drawPortrait(u, x + 12, y + 12, 86, 86);
  text(u.name.toUpperCase(), x + 110, y + 24, 21, '#ffe9a8', 'left', 800);
  text(u.role + '  ·  speed ' + u.speed, x + 110, y + 45, 12.5, '#9be7ff', 'left', 700);
  hpBar(x + 110, y + 58, 210, u, 11);
  text(`${u.hp} / ${u.maxHp} HP` + (u.shield ? `  🛡${u.shield}` : ''), x + 330, y + 63, 12.5, '#ffffff', 'left', 700);
  text(`👣 move ${u.move}    ⚔ dmg ${u.dmg}    🎯 range ${effRange(u)}    AP`, x + 110, y + 84, 13, '#cfd8e3', 'left', 700);
  for (let i = 0; i < u.maxAp; i++) {
    ctx.fillStyle = i < u.ap ? '#ffd166' : 'rgba(255,255,255,.22)';
    ctx.beginPath(); ctx.arc(x + 392 + i * 24, y + 84, 8, 0, Math.PI * 2); ctx.fill();
    text('⚡', x + 392 + i * 24, y + 85, 10, '#7a4a12', 'center', 800);
  }
  // Ability cards
  text('ABILITIES  (keys 1–3)', x + 12, y + 116, 11, '#8fa3b8', 'left', 800);
  u.abilities.forEach((ab, i) => {
    const cx = x + 12 + i * 148, cy = y + 128, cw = 140, ch = 96;
    const active = S.mode === 'ability' && S.ability === ab;
    const ready = ab.cdLeft === 0 && (ab.kind === 'dash' || u.ap > 0) && S.phase === 'player' && !S.busy;
    S.buttons.push({
      x: cx, y: cy, w: cw, h: ch, disabled: !ready,
      action: () => { S.mode = 'ability'; S.ability = ab; log(`${ab.icon} ${ab.name}: choose a target (Esc to cancel).`); sfx.select(); },
    });
    ctx.fillStyle = active ? '#4a3670' : ready ? '#1d3448' : 'rgba(50,60,75,.6)';
    rr(cx, cy, cw, ch, 10); ctx.fill();
    ctx.strokeStyle = active ? '#cdb4ff' : ready ? 'rgba(255,209,102,.65)' : 'rgba(140,155,175,.35)';
    ctx.lineWidth = active ? 2.6 : 1.4; ctx.stroke();
    text(ab.icon, cx + 20, cy + 20, 19, '#ffffff', 'center');
    text(ab.name, cx + 38, cy + 20, 12.5, ready || active ? '#ffe9a8' : '#8a97a8', 'left', 800);
    wrap(ab.desc, cx + 10, cy + 42, cw - 18, 10.8, ready || active ? '#d7e1ec' : '#8494a8', 13);
    if (ab.cdLeft > 0) {
      ctx.fillStyle = 'rgba(8,12,20,.55)'; rr(cx, cy, cw, ch, 10); ctx.fill();
      text('⏳ ' + ab.cdLeft + ' rounds', cx + cw / 2, cy + ch / 2, 15, '#ffd9dd', 'center', 800);
    } else {
      text('READY · ' + (ab.kind === 'dash' ? 'free' : '1 AP'), cx + cw - 8, cy + ch - 11, 9.5, '#7bf1a8', 'right', 800);
    }
  });
  // Mode buttons
  const by = y + 234;
  button(x + 12, by, 140, 36, '👣 MOVE', () => { S.mode = 'move'; S.ability = null; sfx.click(); },
    { disabled: S.phase !== 'player' || S.busy, fill: S.mode === 'move' ? '#14586b' : undefined, stroke: S.mode === 'move' ? '#40e0ff' : undefined });
  button(x + 160, by, 140, 36, '⚔ ATTACK', () => { S.mode = 'attack'; S.ability = null; sfx.click(); },
    { disabled: S.phase !== 'player' || S.busy || u.ap < 1, fill: S.mode === 'attack' ? '#6b1f2a' : undefined, stroke: S.mode === 'attack' ? '#ff5d5d' : undefined });
  button(x + 308, by, 140, 36, '⏸ WAIT', () => { log(`${u.name} holds position.`); spendAp(u, u.ap); },
    { disabled: S.phase !== 'player' || S.busy || u.ap < 1 });
  // Objective / inspect box
  const iy = y + 280;
  ctx.fillStyle = 'rgba(255,255,255,.05)'; rr(x + 12, iy, PANEL_W - 24, 52, 9); ctx.fill();
  const c = S.hoverTile || S.cursor;
  const inspected = c && inBoard(c.x, c.y) ? unitAt(c.x, c.y) : null;
  if (inspected && inspected.side === 'foe') {
    text(`${inspected.icon} ${inspected.name} — ${inspected.hp}/${inspected.maxHp} HP · ⚔${inspected.dmg} · 🎯${effRange(inspected)} · 👣${inspected.move}`,
      x + 22, iy + 15, 12.5, '#ffd9dd', 'left', 800);
    text(`Intent: ${inspected.intent ? inspected.intent.icon + ' ' + inspected.intent.label : '—'}   ·   Terrain: ${terrainAt(c.x, c.y).name} (${terrainAt(c.x, c.y).note})`,
      x + 22, iy + 36, 11.5, '#cfd8e3', 'left', 600);
  } else if (c && inBoard(c.x, c.y)) {
    text(`🎯 ${mission().objective}`, x + 22, iy + 15, 12, '#ffe9a8', 'left', 700);
    const t = terrainAt(c.x, c.y);
    text(`${terrainChar(c.x, c.y) === '.' ? 'Open ground' : t.name}: ${t.note}   ·   Foes left: ${foes().length}`,
      x + 22, iy + 36, 11.5, '#cfd8e3', 'left', 600);
  }
  // Squad strip (click to select)
  const sy = y + 342;
  text('SQUAD — click or Tab to select', x + 12, sy, 10.5, '#8fa3b8', 'left', 800);
  S.units.filter((h) => h.side === 'hero').forEach((h, i) => {
    const cx = x + 12 + i * 112, cy = sy + 10, cw = 104, ch = 52;
    S.buttons.push({
      x: cx, y: cy, w: cw, h: ch, disabled: h.hp <= 0,
      action: () => { S.selected = h.id; S.mode = 'move'; S.ability = null; S.cursor = { x: h.x, y: h.y }; sfx.select(); },
    });
    ctx.fillStyle = h.id === S.selected ? '#2b4a67' : 'rgba(255,255,255,.05)';
    rr(cx, cy, cw, ch, 9); ctx.fill();
    ctx.strokeStyle = h.id === S.selected ? '#ffd166' : 'rgba(255,255,255,.16)'; ctx.lineWidth = h.id === S.selected ? 2.2 : 1.1; ctx.stroke();
    if (h.hp > 0) drawFigure(h, cx + 24, cy + 30, 0.62, { still: true });
    else text('☠', cx + 24, cy + 27, 20, '#8a97a8', 'center');
    text(h.name, cx + 46, cy + 15, 12.5, h.hp > 0 ? '#f3ead8' : '#8a97a8', 'left', 800);
    hpBar(cx + 46, cy + 27, 48, h, 5.5);
    text(h.hp > 0 ? '⚡'.repeat(h.ap) + '·'.repeat(h.maxAp - h.ap) : 'down', cx + 46, cy + 42, 10.5, '#ffd166', 'left', 700);
  });
}

function drawLogBar() {
  ctx.fillStyle = 'rgba(7,14,24,.9)'; rr(OX, 430, COLS * TILE, 42, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  const last = S.log.slice(-2);
  last.forEach((line, i) => text(line, OX + 12, 443 + i * 17, 12, i === last.length - 1 ? '#f3ead8' : '#93a7bc', 'left', 600));
  text('Click tile/foe · Tab hero · 1–3 ability · E end turn · WASD+Enter · Esc cancel',
    OX + COLS * TILE - 12, 451, 10.5, '#72869c', 'right', 600);
}

function drawBanner() {
  if (!S.banner) return;
  const age = SHOT ? 9 : S.t - S.banner.born;
  if (age > 2.2) { S.banner = null; return; }
  const alpha = age < 0.25 ? age / 0.25 : age > 1.7 ? 1 - (age - 1.7) / 0.5 : 1;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(7,14,24,.78)'; rr(190, 196, 430, 86, 14); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.stroke();
  text(S.banner.title, 405, 226, 27, '#ffe9a8', 'center', 800);
  text(S.banner.sub, 405, 256, 14.5, '#cfd8e3', 'center', 600);
  ctx.globalAlpha = 1;
}

function drawTitle() {
  const g = ctx.createLinearGradient(0, 0, 760, 0);
  g.addColorStop(0, 'rgba(5,11,20,.94)'); g.addColorStop(0.75, 'rgba(5,11,20,.82)'); g.addColorStop(1, 'rgba(5,11,20,.15)');
  ctx.fillStyle = g; ctx.fillRect(0, 50, 820, 430);
  text('⚑', 66, 118, 44, '#ffd166', 'center');
  text('TIDEFALL', 104, 104, 52, '#ffe9a8', 'left', 800);
  text('BANNER', 106, 148, 52, '#2ec4b6', 'left', 800);
  wrap('Four tide-wardens. Three maps. One rust fleet to break. Move on a living grid — '
    + 'take the high ground, hug the crates, read every enemy intent, and spend 2 AP per hero like it matters. It does.',
    106, 188, 520, 14, '#d7e1ec', 19);
  // Hero roster
  HEROES.forEach((h, i) => {
    const fake = makeUnit(h, 'hero', 0, 0, i);
    drawPortrait(fake, 106 + i * 96, 232, 84, 84);
    text(h.name, 148 + i * 96, 330, 13, '#ffe9a8', 'center', 800);
    text(h.role, 148 + i * 96, 346, 10.5, '#9be7ff', 'center', 700);
  });
  // Mission cards
  MISSIONS.forEach((m, i) => {
    const cx = 106 + i * 222, cy = 366, cw = 210, ch = 92;
    S.buttons.push({ x: cx, y: cy, w: cw, h: ch, action: () => { S.carryHp = null; S.stats = { dealt: 0, taken: 0, kills: 0, rounds: 0 }; startMission(i); sfx.turn(); } });
    const hover = S.hover && S.hover.x >= cx && S.hover.x <= cx + cw && S.hover.y >= cy && S.hover.y <= cy + ch;
    ctx.fillStyle = hover ? 'rgba(43,74,103,.95)' : 'rgba(16,32,50,.92)';
    rr(cx, cy, cw, ch, 12); ctx.fill();
    ctx.strokeStyle = hover ? '#ffd166' : m.theme.accent; ctx.lineWidth = hover ? 2.6 : 1.6; ctx.stroke();
    text(m.name, cx + 14, cy + 22, 14.5, '#ffe9a8', 'left', 800);
    wrap(m.objective, cx + 14, cy + 44, cw - 26, 11.5, '#cfd8e3', 15);
    text(i === 0 ? '▶ START CAMPAIGN' : '▶ PLAY MISSION', cx + 14, cy + ch - 14, 11.5, '#7bf1a8', 'left', 800);
  });
  text('Mouse + keyboard · cover, high ground, shrines · enemy intents shown · no downloads, plays offline',
    106, 468, 10.5, '#72869c', 'left', 600);
}

function drawEnd() {
  ctx.fillStyle = 'rgba(5,11,20,.72)'; ctx.fillRect(0, 50, COLS * TILE + 28, 430);
  const win = S.screen === 'victory' || S.screen === 'campaign';
  const cx = 405;
  text(win ? (S.screen === 'campaign' ? '🏆 THE RUST TIDE BREAKS' : '⚑ VICTORY') : '☠ THE BANNER FALLS',
    cx, 128, 38, win ? '#ffe9a8' : '#ff8fa3', 'center', 800);
  const lines = S.screen === 'campaign'
    ? ['Captain Vex is beaten and the tide-gates are free.', 'Saltmere sings again — because four wardens held the line.']
    : S.screen === 'victory'
      ? [mission().name + ' is yours. The squad patches up (+50% HP)', 'and sails for the next fight.']
      : ['The corsairs keep the landing… this time.', 'Reposition, use cover and high ground, and try again.'];
  lines.forEach((l, i) => text(l, cx, 166 + i * 22, 14.5, '#d7e1ec', 'center', 600));
  // Surviving heroes on parade
  heroes().forEach((h, i) => {
    const x = cx - (heroes().length - 1) * 55 + i * 110;
    drawPortrait(h, x - 42, 202, 84, 84);
    text(`${h.name} ${h.hp}/${h.maxHp}`, x, 300, 12, '#ffe9a8', 'center', 700);
  });
  const stats = `Rounds ${S.stats.rounds || S.round}   ·   Damage dealt ${S.stats.dealt}   ·   Taken ${S.stats.taken}   ·   Foes defeated ${S.stats.kills}`;
  text(stats, cx, 332, 14, '#9be7ff', 'center', 700);
  if (S.screen === 'victory') {
    button(cx - 230, 360, 220, 46, '▶ NEXT MISSION', () => startMission(S.mission + 1, true), { fill: '#14532d', stroke: '#7bf1a8', size: 15 });
    button(cx + 10, 360, 220, 46, '↻ REPLAY MISSION', () => startMission(S.mission), { size: 15 });
  } else if (S.screen === 'campaign') {
    button(cx - 230, 360, 220, 46, '▶ NEW CAMPAIGN', () => { S.carryHp = null; S.stats = { dealt: 0, taken: 0, kills: 0, rounds: 0 }; startMission(0); }, { fill: '#14532d', stroke: '#7bf1a8', size: 15 });
    button(cx + 10, 360, 220, 46, '⌂ TITLE', () => { S.screen = 'title'; startMission(0); S.screen = 'title'; }, { size: 15 });
  } else {
    button(cx - 230, 360, 220, 46, '↻ TRY AGAIN (R)', () => startMission(S.mission), { fill: '#6b1f2a', stroke: '#ff8fa3', size: 15 });
    button(cx + 10, 360, 220, 46, '⌂ TITLE', () => { startMission(0); S.screen = 'title'; }, { size: 15 });
  }
}

function drawHelp() {
  if (!S.showHelp) return;
  ctx.fillStyle = 'rgba(5,11,20,.88)'; rr(300, 84, 680, 330, 16); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.stroke();
  text('HOW TO PLAY', 640, 116, 24, '#ffe9a8', 'center', 800);
  const rows = [
    ['Goal', 'Defeat every foe on the map. Clear all 3 missions to break the rust tide.'],
    ['Action points', 'Each hero has 2 AP: move, attack, or use an ability (Mist Step is free).'],
    ['Movement', 'Cyan tiles are reachable. Tidewood, shallows and high ground cost 2.'],
    ['Cover 🛡', 'Crates (−3) and tidewood (−2) blunt ranged attacks. Melee ignores cover.'],
    ['High ground ▲', '+1 range and +2 damage when you strike from above.'],
    ['Flanking', '+2 damage when an ally also stands beside your target. Crits deal ×1.6.'],
    ['Intents', 'The bubble over each foe shows its plan: ⚔ damage, ➤ advance, ✚ mend.'],
    ['Shrines ✚', 'Start your turn on a shrine to heal 4. Cooldowns tick each round.'],
    ['Keys', 'Tab select hero · 1–3 abilities · E end turn · WASD/arrows + Enter · Esc cancel · R restart'],
  ];
  rows.forEach(([a, b], i) => {
    text(a, 336, 152 + i * 28, 13.5, '#9be7ff', 'left', 800);
    text(b, 486, 152 + i * 28, 13, '#e6edf5', 'left', 500);
  });
  button(560, 368, 160, 36, 'CLOSE', () => { S.showHelp = false; });
}

function render() {
  S.buttons = [];
  drawBackground();
  // Board frame
  ctx.fillStyle = mission().theme.edge;
  rr(OX - 6, OY - 6, COLS * TILE + 12, ROWS * TILE + 12, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,.55)'; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(x, y);
  drawHighlights();
  drawUnits();
  drawEffects();
  drawPanel();
  if (S.screen !== 'title') drawLogBar();
  if (S.screen === 'title') drawTitle();
  if (S.screen === 'victory' || S.screen === 'defeat' || S.screen === 'campaign') drawEnd();
  drawBanner();
  drawTopBar();
  drawHelp();
}

// -------------------------------------------------------------------- input
function fitCanvas() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = Math.floor(W * scale) + 'px';
  canvas.style.height = Math.floor(H * scale) + 'px';
}
addEventListener('resize', fitCanvas); fitCanvas();

function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
canvas.addEventListener('mousemove', (e) => {
  S.hover = pointerPos(e);
  const tx = Math.floor((S.hover.x - OX) / TILE), ty = Math.floor((S.hover.y - OY) / TILE);
  S.hoverTile = inBoard(tx, ty) ? { x: tx, y: ty } : null;
});
canvas.addEventListener('click', (e) => {
  const p = pointerPos(e);
  for (const b of S.buttons.slice().reverse()) {
    if (!b.disabled && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.action(); return; }
  }
  if (S.screen !== 'battle' || S.phase !== 'player' || S.busy) return;
  const tx = Math.floor((p.x - OX) / TILE), ty = Math.floor((p.y - OY) / TILE);
  if (!inBoard(tx, ty)) return;
  S.cursor = { x: tx, y: ty };
  clickTile(tx, ty);
});
function clickTile(tx, ty) {
  const u = sel(); if (!u) return;
  const target = unitAt(tx, ty);
  if (S.mode === 'ability' && S.ability) { doAbility(u, S.ability, tx, ty); return; }
  if (target && target.side === 'hero') {
    S.selected = target.id; S.mode = 'move'; sfx.select(); return;
  }
  if (target && target.side === 'foe') {
    if (u.ap > 0 && dist(u, target) <= effRange(u)) doAttack(u, target);
    else { log(`${target.name} is out of ${u.name}'s range (${effRange(u)}). Move closer or pick another hero.`); sfx.click(); }
    return;
  }
  if (S.mode === 'attack') { S.mode = 'move'; return; }
  if (u.ap > 0) doMove(u, tx, ty);
}
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'tab') {
    e.preventDefault();
    const list = heroes(); if (!list.length) return;
    const i = list.findIndex((h) => h.id === S.selected);
    const next = list[(i + 1) % list.length];
    S.selected = next.id; S.mode = 'move'; S.ability = null; S.cursor = { x: next.x, y: next.y }; sfx.select();
  } else if (k === 'e' || k === ' ') { e.preventDefault(); if (S.screen === 'battle') enemyPhase(); }
  else if (k === 'escape') { S.mode = 'move'; S.ability = null; S.showHelp = false; }
  else if (k === 'r') { if (S.screen !== 'title') startMission(S.mission); }
  else if (k === 'm') setMuted(!isMuted());
  else if (['1', '2', '3'].includes(k)) {
    const u = sel(); const ab = u && u.abilities[Number(k) - 1];
    if (ab && ab.cdLeft === 0) { S.mode = 'ability'; S.ability = ab; sfx.select(); }
  } else if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
    e.preventDefault();
    const d = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] }[k];
    S.cursor = { x: clamp(S.cursor.x + d[0], 0, COLS - 1), y: clamp(S.cursor.y + d[1], 0, ROWS - 1) };
    S.hoverTile = { ...S.cursor };
  } else if (k === 'enter') {
    if (S.screen === 'title') { startMission(0); return; }
    if (S.screen === 'battle' && S.phase === 'player' && !S.busy) clickTile(S.cursor.x, S.cursor.y);
  }
});

// ------------------------------------------------------- screenshot staging
function stageShot(name) {
  seed = Number(params.get('seed') || 7) >>> 0;
  if (name === 'cover') {
    startMission(0); S.screen = 'title'; S.banner = null;
    // A lively backdrop battle behind the title.
    const pos = [[9, 2], [10, 4], [8, 5], [10, 3]];
    heroes().forEach((h, i) => { h.x = pos[i][0]; h.y = pos[i][1]; });
    foes().forEach((f, i) => { f.x = 10 + (i % 3); f.y = [1, 3, 5, 2, 4, 6][i]; });
    planIntents();
  } else if (name === 'battle') {
    startMission(0); S.banner = null; S.round = 3;
    const hp = [22, 36, 24, 19];
    heroes().forEach((h, i) => { h.hp = hp[i]; });
    const pos = [[6, 3], [6, 4], [4, 5], [5, 4]];
    heroes().forEach((h, i) => { h.x = pos[i][0]; h.y = pos[i][1]; });
    const fpos = [[7, 3], [11, 0], [8, 2], [10, 5], [9, 5], [11, 6]];
    foes().forEach((f, i) => { f.x = fpos[i][0]; f.y = fpos[i][1]; });
    foes()[0].hp = 9; foes()[0].marked = 2; foes()[2].hp = 12;
    heroes()[1].shield = 8; heroes()[0].ap = 2; heroes()[3].ap = 1;
    S.selected = heroes()[0].id; S.mode = 'move';
    S.cursor = { x: 6, y: 1 }; S.hoverTile = { x: 6, y: 1 };
    S.log = ['⚔ Kaia hits Rust Raider for 11. Flanked!', '👁 Sera marks the raider — every hit lands +4 harder.'];
    floater(tileCx(7), tileCy(3) - 58, 'CRIT −11', '#ffe45e', true);
    planIntents();
  } else if (name === 'ability') {
    startMission(1); S.banner = null; S.round = 4;
    const pos = [[6, 5], [7, 4], [5, 3], [6, 2]];
    heroes().forEach((h, i) => { h.x = pos[i][0]; h.y = pos[i][1]; });
    heroes()[0].hp = 18; heroes()[1].hp = 31; heroes()[2].hp = 21; heroes()[3].hp = 25;
    const fpos = [[10, 3], [12, 1], [10, 5], [12, 4], [11, 2], [10, 6], [13, 6]];
    foes().forEach((f, i) => { f.x = fpos[i][0]; f.y = fpos[i][1]; });
    foes()[0].hp = 24; foes()[4].hp = 7;
    const sera = heroes()[2];
    sera.abilities[0].cdLeft = 1; // Piercing Shot cooling down
    S.selected = sera.id; S.mode = 'ability'; S.ability = sera.abilities[1]; // Arrow Rain
    S.cursor = { x: 10, y: 4 }; S.hoverTile = { x: 10, y: 4 };
    S.log = ['☔ Sera calls Arrow Rain — 6 damage in a 3×3 area.', '🛡 Bram wards Kaia (+10 shield). The brute intends ⚔10.'];
    heroes()[0].shield = 10;
    planIntents();
  } else if (name === 'victory') {
    startMission(2); S.banner = null; S.round = 6;
    const pos = [[9, 2], [10, 3], [8, 5], [9, 4]];
    heroes().forEach((h, i) => { h.x = pos[i][0]; h.y = pos[i][1]; });
    heroes()[0].hp = 14; heroes()[1].hp = 27; heroes()[2].hp = 18; heroes()[3].hp = 9;
    foes().forEach((f) => { f.hp = 0; });
    S.stats = { dealt: 214, taken: 96, kills: 20, rounds: 11 };
    S.log = ['☠ Captain Vex is defeated by Kaia.', '⚑ The dreadnought strikes its rust colours.'];
    checkEnd();
  }
}

// -------------------------------------------------------------------- boot
startMission(0);
S.screen = 'title'; S.banner = null;
if (SHOT) stageShot(SHOT);
window.__game = { S, startMission, enemyPhase, doMove, doAttack, doAbility, heroes, foes, sel, clickTile };
let last = performance.now();
function frame(now) {
  if (!SHOT) S.t = now / 1000;
  else S.t = 10; // frozen, deterministic screenshot time
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
