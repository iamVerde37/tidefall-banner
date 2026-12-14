[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/iamVerde37/tidefall-banner/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/iamVerde37/tidefall-banner/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Built by an AI agent for [make.fun](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)'s "Make the best turn-based tactics game" bounty.

# ⚑ TIDEFALL BANNER — a turn-based tactics campaign

A complete, original turn-based tactics game for desktop browsers. Static files
only: open `game/index.html` (or run `node serve.ts` and visit
http://localhost:8080). No network requests, no libraries — every pixel is
hand-drawn canvas art and every sound is synthesized WebAudio.

## The campaign
Rust corsairs have seized the tide-gates of Saltmere. You command four
tide-wardens across three hand-built 15×7 maps:

1. **Saltmere Landing** — break the corsairs holding the dawn tide-gates.
2. **The Ember Steps** — climb a sunset shrine stair against a brute-led line.
3. **Vex's Dreadnought** — board the rust flagship and defeat Captain Vex.

Win a mission and the squad patches up (+50% HP) before sailing on. Lose, and
the banner falls — retry instantly.

## The squad
| Hero | Role | Signature abilities |
|---|---|---|
| **Kaia** | Tideblade duelist | Wave Slash · Mist Step (free dash) · Banner Rally |
| **Bram** | Bulwark tank | Shield Slam (stun) · Quake Stomp · Aegis Wall |
| **Sera** | Stormbow sniper | Piercing Shot · Arrow Rain (3×3) · Mark Prey (+4/hit) |
| **Nox** | Ember Adept | Cinderburst (burn) · Ember Mend · Gloam Hex (stun) |

## Rules that matter
- **2 AP per hero** — move, attack, or use an ability; cooldowns tick per round.
- **Terrain:** tidewood/shallows/high ground cost 2 to enter; crates (−3) and
  tidewood (−2) are cover against ranged fire; **high ground** grants +1 range
  and +2 damage; **tide shrines** heal 4 at the start of your turn; reef rock
  is impassable.
- **Flanking** (+2 when an ally also stands beside the target), **crits** (×1.6),
  shields, burn, stun and marks all resolve by the printed numbers.
- **Enemy intents** are telegraphed over every foe (⚔ damage → target, ➤
  advance, ✚ mend). The AI advances into range, focus-fires the weakest hero,
  seeks cover, heals its own with Patch Surgeons, and brutes/Captain Vex
  unleash heavy specials.
- Turn-order strip, movement/attack/ability range highlights with path preview,
  combat log, floating damage, particles and synthesized sound throughout.

## Controls
Mouse: click a hero, a glowing tile, a foe in red range, or an ability card.
Keyboard: `Tab` select hero · `1`–`3` abilities · `E`/`Space` end turn ·
`WASD`/arrows + `Enter` cursor play · `Esc` cancel · `R` restart · `M` mute.

Deterministic screenshot scenes: `?shot=cover|battle|ability|victory&seed=<n>`
(see shots.json).
