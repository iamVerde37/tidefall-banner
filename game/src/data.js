// TIDEFALL BANNER — all of the game's content: heroes, abilities, enemy kinds,
// terrain rules and the three campaign missions. Pure data, no logic.
export const COLS = 15;
export const ROWS = 7;

export const TERRAIN = {
  '.': { name: 'Open ground', cost: 1, cover: 0, note: 'No bonus.' },
  F: { name: 'Tidewood', cost: 2, cover: 2, note: 'Cover −2 ranged damage. Move cost 2.' },
  C: { name: 'Supply crates', cost: 1, cover: 3, note: 'Cover −3 ranged damage.' },
  H: { name: 'High ground', cost: 2, cover: 0, high: true, note: '+1 range, +2 damage from above.' },
  W: { name: 'Shallows', cost: 2, cover: 0, note: 'Wading: move cost 2.' },
  R: { name: 'Reef rock', cost: 99, cover: 0, blocked: true, note: 'Impassable.' },
  S: { name: 'Tide shrine', cost: 1, cover: 0, shrine: true, note: 'Heal 4 HP at the start of your turn.' },
};

// Ability kinds the engine resolves: strike (single target), blast (3x3 area),
// heal, ward (shield), mark, stun, dash (bonus move), rally (all allies).
export const HEROES = [
  {
    id: 'kaia', name: 'Kaia', role: 'Tideblade', icon: '⚔', weapon: 'sword',
    hp: 30, move: 4, range: 1, dmg: 8, speed: 9,
    color: '#2ec4b6', dark: '#147d72', skin: '#e8b08a', hair: '#123a4a', hairStyle: 'bun',
    blurb: 'Duelist of the Saltmere guard. Fast, fearless, first through the gate.',
    abilities: [
      { id: 'waveslash', name: 'Wave Slash', icon: '🌊', kind: 'strike', range: 1, power: 12, cd: 2, desc: '12 dmg to an adjacent foe. Ignores cover.' },
      { id: 'miststep', name: 'Mist Step', icon: '💨', kind: 'dash', range: 4, power: 4, cd: 3, desc: 'Dash up to 4 tiles. Costs no AP.' },
      { id: 'rally', name: 'Banner Rally', icon: '🚩', kind: 'rally', range: 0, power: 5, cd: 4, desc: 'All allies heal 5 and gain 4 shield.' },
    ],
  },
  {
    id: 'bram', name: 'Bram', role: 'Bulwark', icon: '🛡', weapon: 'shield',
    hp: 44, move: 3, range: 1, dmg: 7, speed: 5,
    color: '#f4a259', dark: '#b96a2b', skin: '#c98a5e', hair: '#4a2c14', hairStyle: 'beard',
    blurb: 'A walking harbour wall. Enemies break on him like weather.',
    abilities: [
      { id: 'slam', name: 'Shield Slam', icon: '💥', kind: 'stun', range: 1, power: 6, cd: 3, desc: '6 dmg and STUN an adjacent foe.' },
      { id: 'quake', name: 'Quake Stomp', icon: '🌋', kind: 'blast', range: 1, power: 7, cd: 4, desc: '7 dmg to every foe around Bram.' },
      { id: 'aegis', name: 'Aegis Wall', icon: '🧱', kind: 'ward', range: 3, power: 10, cd: 3, desc: 'Give an ally (or Bram) 10 shield.' },
    ],
  },
  {
    id: 'sera', name: 'Sera', role: 'Stormbow', icon: '🏹', weapon: 'bow',
    hp: 24, move: 4, range: 4, dmg: 7, speed: 8,
    color: '#9b7ede', dark: '#6547a8', skin: '#f0c8a0', hair: '#e8e3f5', hairStyle: 'long',
    blurb: 'Counts heartbeats between arrows. The storm aims with her.',
    abilities: [
      { id: 'pierce', name: 'Piercing Shot', icon: '🎯', kind: 'strike', range: 5, power: 11, cd: 2, desc: '11 dmg at range 5. Ignores cover.' },
      { id: 'rain', name: 'Arrow Rain', icon: '☔', kind: 'blast', range: 4, power: 6, cd: 4, desc: '6 dmg in a 3×3 area at range 4.' },
      { id: 'mark', name: 'Mark Prey', icon: '👁', kind: 'mark', range: 5, power: 0, cd: 2, desc: 'Marked foe takes +4 from every hit.' },
    ],
  },
  {
    id: 'nox', name: 'Nox', role: 'Ember Adept', icon: '🔥', weapon: 'staff',
    hp: 25, move: 3, range: 3, dmg: 8, speed: 7,
    color: '#ef476f', dark: '#b02a4c', skin: '#8a5a3b', hair: '#1c1c28', hairStyle: 'hood',
    blurb: 'Keeps a coal of the first lighthouse burning in her staff.',
    abilities: [
      { id: 'fireball', name: 'Cinderburst', icon: '☄', kind: 'blast', range: 4, power: 9, cd: 3, desc: '9 dmg in a 3×3 area, sets foes burning.' },
      { id: 'mend', name: 'Ember Mend', icon: '✚', kind: 'heal', range: 3, power: 12, cd: 3, desc: 'Heal an ally for 12 HP.' },
      { id: 'hex', name: 'Gloam Hex', icon: '🌑', kind: 'stun', range: 3, power: 4, cd: 4, desc: '4 dmg and STUN at range 3.' },
    ],
  },
];

export const ENEMY_KINDS = {
  raider: { name: 'Rust Raider', icon: '🗡', weapon: 'dagger', hp: 18, move: 4, range: 1, dmg: 6, speed: 6, color: '#e4572e', dark: '#9c3517', skin: '#d9a066', hair: '#2b2b2b', hairStyle: 'mohawk' },
  crossbow: { name: 'Bolt Sniper', icon: '🎯', weapon: 'crossbow', hp: 14, move: 3, range: 4, dmg: 6, speed: 6, color: '#c1666b', dark: '#7e3b40', skin: '#e8b08a', hair: '#5a3a1a', hairStyle: 'cap' },
  brute: { name: 'Hull Brute', icon: '⚓', weapon: 'axe', hp: 38, move: 3, range: 1, dmg: 10, speed: 3, color: '#8d6e63', dark: '#5d4037', skin: '#b07a4f', hair: '#111111', hairStyle: 'bald' },
  hexer: { name: 'Gloam Hexer', icon: '🔮', weapon: 'orb', hp: 16, move: 3, range: 3, dmg: 7, speed: 7, color: '#7b5ea7', dark: '#4a3670', skin: '#cbb8e8', hair: '#241433', hairStyle: 'hood' },
  medic: { name: 'Patch Surgeon', icon: '✚', weapon: 'saw', hp: 16, move: 4, range: 2, dmg: 4, speed: 8, color: '#d9d9d9', dark: '#8a8a8a', skin: '#f0c8a0', hair: '#777777', hairStyle: 'cap' },
  captain: { name: 'Captain Vex', icon: '☠', weapon: 'cutlass', hp: 52, move: 4, range: 1, dmg: 11, speed: 8, color: '#ffd166', dark: '#c78f1b', skin: '#e8b08a', hair: '#3a2410', hairStyle: 'tricorn', boss: true },
};

export const MISSIONS = [
  {
    id: 'saltmere', name: 'I · Saltmere Landing', place: 'The tide-gates at dawn',
    objective: 'Defeat every rust corsair holding the landing.',
    theme: { sky: ['#0d2b3e', '#14586b'], tileA: '#2e7d6b', tileB: '#276b5c', edge: '#17473d', accent: '#2ec4b6', water: '#1b7f9e' },
    map: [
      '..F....C....F..',
      '....R...W...C..',
      '.C..H...W.F....',
      '......F.W...R..',
      '..H...C.W..F...',
      '....F...W....C.',
      '.F....H....F...',
    ],
    heroes: [[1, 1], [1, 3], [0, 5], [2, 5]],
    enemies: [['raider', 11, 1], ['crossbow', 13, 0], ['raider', 12, 3], ['hexer', 13, 5], ['raider', 10, 5], ['crossbow', 12, 6]],
  },
  {
    id: 'embersteps', name: 'II · The Ember Steps', place: 'A shrine stair at sunset',
    objective: 'Climb the steps. Break the corsair line around the shrine.',
    theme: { sky: ['#2b1535', '#7a2e4d'], tileA: '#8a5a44', tileB: '#7a4e3a', edge: '#4d2c20', accent: '#ffb703', water: '#b3543f' },
    map: [
      '..H....R....H..',
      '.F..C.....C..F.',
      '....HH.S.HH....',
      '.C..HH...HH..C.',
      '....F..R..F....',
      '..C....W....C..',
      '.F...H.W.H...F.',
    ],
    heroes: [[1, 6], [2, 5], [0, 4], [1, 3]],
    enemies: [['brute', 11, 3], ['crossbow', 13, 1], ['raider', 10, 5], ['medic', 13, 4], ['hexer', 12, 2], ['raider', 11, 6], ['crossbow', 14, 6]],
  },
  {
    id: 'vex', name: 'III · Vex\'s Dreadnought', place: 'The rust flagship, storm rising',
    objective: 'Defeat Captain Vex and her crew. End the rust tide.',
    theme: { sky: ['#101528', '#27355e'], tileA: '#4a5568', tileB: '#3f4a5c', edge: '#232c3d', accent: '#ffd166', water: '#1d4e6b' },
    map: [
      '.C....R.R....C.',
      '...F..H.H..F...',
      '..R...C.C...R..',
      '.H....S.S....H.',
      '..R...C.C...R..',
      '...F..W.W..F...',
      '.C....R.R....C.',
    ],
    heroes: [[1, 1], [1, 3], [0, 5], [2, 3]],
    enemies: [['captain', 12, 3], ['brute', 11, 1], ['hexer', 13, 5], ['crossbow', 14, 0], ['raider', 10, 5], ['medic', 13, 2], ['raider', 11, 6]],
  },
];
