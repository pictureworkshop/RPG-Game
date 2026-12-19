// Typy potworów
// shape: humanoid | beast | spider | blob | brute | wraith | imp | golem | scorpion
// ai: melee | ranged | caster | charger
export const MONSTERS = {
  // --- Dolina (łąki)
  wolf: { name: 'Szary Wilk', shape: 'beast', color: '#7a7470', ai: 'melee', life: 22, dmg: 5, speed: 4.4, range: 1.0, atk: 1.0, size: 0.9, xp: 1 },
  bandit: { name: 'Bandyta', shape: 'humanoid', color: '#8a5a3a', ai: 'melee', life: 32, dmg: 6, speed: 3.0, range: 1.1, atk: 1.2, size: 1, xp: 1.1, weapon: 'sword' },
  bandit_archer: { name: 'Bandyta Łucznik', shape: 'humanoid', color: '#6a6a3a', ai: 'ranged', life: 24, dmg: 5, speed: 2.9, range: 9, atk: 1.6, size: 1, xp: 1.1, weapon: 'bow', proj: { vis: 'arrow', speed: 12, el: 'phys' } },
  slime: { name: 'Szlam', shape: 'blob', color: '#6ab04a', ai: 'melee', life: 40, dmg: 5, speed: 2.0, range: 0.9, atk: 1.3, size: 0.9, xp: 1 },
  boar: { name: 'Dzik', shape: 'beast', color: '#5a4030', ai: 'charger', life: 42, dmg: 8, speed: 3.2, range: 1.0, atk: 1.3, size: 1.05, xp: 1.3, tusks: true },
  // --- Mroczny Las
  ghoul: { name: 'Ghul', shape: 'humanoid', color: '#7a8a6a', ai: 'melee', life: 36, dmg: 7, speed: 3.4, range: 1.0, atk: 1.0, size: 1, xp: 1.1, hunched: true },
  spider: { name: 'Pająk Leśny', shape: 'spider', color: '#3a3040', ai: 'melee', life: 22, dmg: 5, speed: 4.8, range: 0.9, atk: 0.8, size: 0.85, xp: 0.9 },
  skel_archer: { name: 'Szkielet Łucznik', shape: 'humanoid', color: '#d8d0b8', ai: 'ranged', life: 26, dmg: 6, speed: 2.8, range: 9, atk: 1.6, size: 1, xp: 1.1, weapon: 'bow', skeleton: true, proj: { vis: 'arrow', speed: 12, el: 'phys' } },
  cultist: { name: 'Kultysta Cienia', shape: 'humanoid', color: '#4a2a5a', ai: 'caster', life: 28, dmg: 8, speed: 2.8, range: 8, atk: 2.0, size: 1, xp: 1.3, robe: true, proj: { vis: 'shadowbolt', speed: 9, el: 'arcane' } },
  troll: { name: 'Leśny Troll', shape: 'brute', color: '#4a6a4a', ai: 'melee', life: 95, dmg: 13, speed: 2.4, range: 1.5, atk: 1.6, size: 1.5, xp: 2.4 },
  // --- Bagna
  drowner: { name: 'Topielec', shape: 'humanoid', color: '#4a7a7a', ai: 'melee', life: 38, dmg: 7, speed: 3.0, range: 1.0, atk: 1.1, size: 1, xp: 1.1, hunched: true },
  bogslime: { name: 'Trujący Szlam', shape: 'blob', color: '#7a9a2a', ai: 'melee', life: 50, dmg: 6, speed: 2.0, range: 0.9, atk: 1.2, size: 1.0, xp: 1.1, el: 'arcane' },
  witch: { name: 'Wiedźma Bagien', shape: 'humanoid', color: '#3a5a4a', ai: 'caster', life: 30, dmg: 9, speed: 2.7, range: 8, atk: 2.0, size: 1, xp: 1.4, robe: true, proj: { vis: 'ice', speed: 10, el: 'cold' } },
  croc: { name: 'Bagienny Gad', shape: 'beast', color: '#3a5a2a', ai: 'charger', life: 55, dmg: 10, speed: 3.0, range: 1.1, atk: 1.4, size: 1.15, xp: 1.4 },
  leech: { name: 'Wielka Pijawka', shape: 'blob', color: '#5a2a2a', ai: 'melee', life: 26, dmg: 5, speed: 3.6, range: 0.8, atk: 0.8, size: 0.7, xp: 0.8 },
  // --- Pustynia
  scorpion: { name: 'Skorpion', shape: 'spider', color: '#b08040', ai: 'melee', life: 34, dmg: 7, speed: 4.0, range: 1.0, atk: 1.0, size: 1, xp: 1.1, sting: true },
  mummy: { name: 'Mumia', shape: 'humanoid', color: '#c8b890', ai: 'melee', life: 60, dmg: 9, speed: 2.2, range: 1.1, atk: 1.4, size: 1.05, xp: 1.4, wrapped: true },
  sandgolem: { name: 'Piaskowy Golem', shape: 'golem', color: '#c0a060', ai: 'melee', life: 110, dmg: 14, speed: 2.2, range: 1.5, atk: 1.7, size: 1.5, xp: 2.4 },
  nomad: { name: 'Nomada Łucznik', shape: 'humanoid', color: '#a06030', ai: 'ranged', life: 30, dmg: 7, speed: 3.0, range: 9, atk: 1.5, size: 1, xp: 1.2, weapon: 'bow', proj: { vis: 'arrow', speed: 13, el: 'phys' } },
  ifrit: { name: 'Ifryt', shape: 'wraith', color: '#ff7020', ai: 'caster', life: 36, dmg: 10, speed: 3.0, range: 8, atk: 1.8, size: 1.1, xp: 1.5, el: 'fire', proj: { vis: 'fireball', speed: 10, el: 'fire' } },
  // --- Mroźne Szczyty
  icewolf: { name: 'Lodowy Wilk', shape: 'beast', color: '#c8d8e8', ai: 'melee', life: 34, dmg: 7, speed: 4.6, range: 1.0, atk: 0.9, size: 0.95, xp: 1.1, el: 'cold' },
  yeti: { name: 'Yeti', shape: 'brute', color: '#e8e8f0', ai: 'melee', life: 120, dmg: 15, speed: 2.5, range: 1.5, atk: 1.6, size: 1.55, xp: 2.5 },
  icewraith: { name: 'Lodowy Upiór', shape: 'wraith', color: '#a0d0ff', ai: 'caster', life: 34, dmg: 10, speed: 3.2, range: 8, atk: 1.9, size: 1, xp: 1.5, el: 'cold', proj: { vis: 'ice', speed: 11, el: 'cold' } },
  skel_warrior: { name: 'Zamarznięty Rycerz', shape: 'humanoid', color: '#b0c0d0', ai: 'melee', life: 52, dmg: 10, speed: 2.8, range: 1.1, atk: 1.2, size: 1.05, xp: 1.3, weapon: 'sword', skeleton: true },
  icegolem: { name: 'Lodowy Golem', shape: 'golem', color: '#90c0e0', ai: 'melee', life: 120, dmg: 15, speed: 2.0, range: 1.5, atk: 1.8, size: 1.5, xp: 2.5, el: 'cold' },
  // --- Popielne Pustkowia
  imp: { name: 'Diablik', shape: 'imp', color: '#c03020', ai: 'melee', life: 30, dmg: 8, speed: 4.8, range: 0.9, atk: 0.8, size: 0.75, xp: 1, el: 'fire' },
  firegolem: { name: 'Magmowy Golem', shape: 'golem', color: '#5a2a1a', ai: 'melee', life: 130, dmg: 16, speed: 2.1, range: 1.5, atk: 1.7, size: 1.55, xp: 2.6, el: 'fire', glow: '#ff6020' },
  butcher: { name: 'Demon Rzeźnik', shape: 'brute', color: '#8a2a2a', ai: 'charger', life: 120, dmg: 17, speed: 2.8, range: 1.5, atk: 1.5, size: 1.5, xp: 2.6 },
  wraith: { name: 'Upiór Popiołów', shape: 'wraith', color: '#5a5a6a', ai: 'caster', life: 40, dmg: 11, speed: 3.2, range: 8, atk: 1.8, size: 1.05, xp: 1.5, proj: { vis: 'shadowbolt', speed: 10, el: 'arcane' } },
  hellcultist: { name: 'Kultysta Otchłani', shape: 'humanoid', color: '#6a1a1a', ai: 'caster', life: 38, dmg: 12, speed: 2.8, range: 9, atk: 2.2, size: 1, xp: 1.6, robe: true, aoeCaster: true, proj: { vis: 'fireball', speed: 10, el: 'fire' } },
};

// Zestawy potworów dla biomów (index biomu)
export const BIOME_MONSTERS = [
  [['wolf', 4], ['bandit', 4], ['bandit_archer', 3], ['slime', 2], ['boar', 2]],
  [['ghoul', 4], ['spider', 4], ['skel_archer', 3], ['cultist', 2], ['troll', 1], ['wolf', 1]],
  [['drowner', 4], ['bogslime', 3], ['witch', 2], ['croc', 2], ['leech', 3]],
  [['scorpion', 4], ['mummy', 3], ['sandgolem', 1], ['nomad', 3], ['ifrit', 2]],
  [['icewolf', 4], ['yeti', 1], ['icewraith', 2], ['skel_warrior', 4], ['icegolem', 1]],
  [['imp', 4], ['firegolem', 1], ['butcher', 1], ['wraith', 2], ['hellcultist', 3]],
];

// Bossowie świata (pozycje w świecie ustala world.js)
export const BOSSES = [
  { id: 'b_bandit', name: 'Grimmar Rzeźnik, Herszt Bandytów', base: 'bandit', biome: 0, scale: 1.7, color: '#7a3a2a', life: 34, dmg: 1.5, abilities: ['slam', 'charge', 'summon'], summon: 'bandit' },
  { id: 'b_spider', name: 'Arachnea, Matka Pająków', base: 'spider', biome: 1, scale: 2.3, color: '#2a1a30', life: 38, dmg: 1.5, abilities: ['volley', 'summon', 'charge'], summon: 'spider', proj: { vis: 'poison', speed: 9, el: 'arcane' } },
  { id: 'b_witch', name: 'Morwena, Pani Mokradeł', base: 'witch', biome: 2, scale: 1.7, color: '#1a4a3a', life: 40, dmg: 1.6, abilities: ['nova', 'meteor', 'summon'], summon: 'drowner', proj: { vis: 'ice', speed: 9, el: 'cold' }, el: 'cold' },
  { id: 'b_pharaoh', name: 'Sethkar, Przeklęty Faraon', base: 'mummy', biome: 3, scale: 1.9, color: '#d8c070', life: 44, dmg: 1.6, abilities: ['slam', 'volley', 'summon', 'meteor'], summon: 'mummy', proj: { vis: 'fireball', speed: 10, el: 'fire' }, el: 'fire' },
  { id: 'b_titan', name: 'Hrimgar, Lodowy Tytan', base: 'yeti', biome: 4, scale: 1.6, color: '#d0e8ff', life: 48, dmg: 1.7, abilities: ['slam', 'nova', 'charge'], proj: { vis: 'ice', speed: 10, el: 'cold' }, el: 'cold' },
  { id: 'b_ash', name: 'Azgaroth, Pan Popiołów', base: 'butcher', biome: 5, scale: 1.9, color: '#3a0a0a', life: 60, dmg: 1.8, abilities: ['slam', 'meteor', 'nova', 'summon', 'charge'], summon: 'imp', proj: { vis: 'fireball', speed: 11, el: 'fire' }, el: 'fire', glow: '#ff4010' },
];

// Modyfikatory elitarnych potworów
export const MON_MODS = [
  { id: 'fast', name: 'Szybki' },
  { id: 'strong', name: 'Silny' },
  { id: 'armored', name: 'Opancerzony' },
  { id: 'fire', name: 'Ognisty' },
  { id: 'cold', name: 'Lodowy' },
  { id: 'vampiric', name: 'Wampiryczny' },
  { id: 'explosive', name: 'Wybuchowy' },
  { id: 'regen', name: 'Regenerujący' },
];

export const MON_PREFIX = ['Krwawy', 'Mroczny', 'Wściekły', 'Przeklęty', 'Plugawy', 'Okrutny', 'Upiorny', 'Głodny', 'Stary', 'Szalony'];
export const MON_SUFFIX = ['Rozpruwacz', 'Pożeracz', 'Łamacz Kości', 'Wyjec', 'Cień', 'Kat', 'Siewca Zarazy', 'Zwiastun', 'Kieł', 'Łowca'];
