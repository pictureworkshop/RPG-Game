// Bazy przedmiotów, afiksy i przedmioty unikatowe

export const SLOTS = ['weapon', 'offhand', 'helm', 'chest', 'gloves', 'boots', 'belt', 'amulet', 'ring1', 'ring2'];
export const SLOT_NAMES = {
  weapon: 'Broń', offhand: 'Druga ręka', helm: 'Hełm', chest: 'Zbroja', gloves: 'Rękawice', boots: 'Buty',
  belt: 'Pas', amulet: 'Amulet', ring1: 'Pierścień', ring2: 'Pierścień', ring: 'Pierścień',
};

// tier = 0..5 (zależnie od poziomu przedmiotu)
export const BASES = {
  // --- bronie jednoręczne
  sword: { slot: 'weapon', type: 'Miecz', hands: 1, attr: 'str', melee: true, dmg: [6, 11], aps: 1.45, crit: 5, icon: '🗡',
    tiers: ['Krótki miecz', 'Pałasz', 'Długi miecz', 'Miecz rycerski', 'Runiczny miecz', 'Ostrze Otchłani'] },
  axe: { slot: 'weapon', type: 'Topór', hands: 1, attr: 'str', melee: true, dmg: [6, 12], aps: 1.3, crit: 5, icon: '🪓',
    tiers: ['Toporek', 'Topór bojowy', 'Topór rzeźnika', 'Topór wojenny', 'Runiczny topór', 'Topór Otchłani'] },
  mace: { slot: 'weapon', type: 'Buława', hands: 1, attr: 'str', melee: true, dmg: [7, 11], aps: 1.25, crit: 5, icon: '⚒', implicit: { stunChance: 5 },
    tiers: ['Pałka', 'Buława', 'Morgenstern', 'Buława rycerska', 'Runiczna buława', 'Buława Otchłani'] },
  // --- bronie dwuręczne
  axe2h: { slot: 'weapon', type: 'Topór dwuręczny', hands: 2, attr: 'str', melee: true, dmg: [12, 22], aps: 1.05, crit: 5, icon: '🪓',
    tiers: ['Siekiera drwala', 'Topór dwuręczny', 'Berdysz', 'Topór kata', 'Runiczny berdysz', 'Żniwiarz Otchłani'] },
  mace2h: { slot: 'weapon', type: 'Młot dwuręczny', hands: 2, attr: 'str', melee: true, dmg: [14, 22], aps: 0.95, crit: 5, icon: '⚒', implicit: { stunChance: 10 },
    tiers: ['Maczuga', 'Młot bojowy', 'Młot wojenny', 'Młot tytana', 'Runiczny młot', 'Kafar Otchłani'] },
  bow: { slot: 'weapon', type: 'Łuk', hands: 2, attr: 'dex', ranged: true, dmg: [6, 12], aps: 1.35, crit: 6, icon: '🏹', allowOff: ['quiver'],
    tiers: ['Krótki łuk', 'Łuk myśliwski', 'Długi łuk', 'Łuk refleksyjny', 'Elfi łuk', 'Łuk Gwiazd'] },
  wand: { slot: 'weapon', type: 'Różdżka', hands: 1, attr: 'int', caster: true, spell: [3, 6], dmg: [3, 6], aps: 1.4, crit: 7, icon: '⚚', implicit: { castSpeed: 6 },
    tiers: ['Różdżka', 'Kościana różdżka', 'Kryształowa różdżka', 'Różdżka maga', 'Runiczna różdżka', 'Różdżka Otchłani'] },
  staff: { slot: 'weapon', type: 'Kostur', hands: 2, attr: 'int', caster: true, spell: [5, 10], dmg: [6, 11], aps: 1.15, crit: 7, icon: '⚕', implicitT: (t) => ({ spellPct: 10 + t * 4 }),
    tiers: ['Kij', 'Kostur', 'Kostur mędrca', 'Kostur arcymaga', 'Runiczny kostur', 'Kostur Otchłani'] },
  // --- druga ręka
  shield: { slot: 'offhand', type: 'Tarcza', attr: 'str', def: { armor: 14 }, icon: '🛡', implicitT: (t) => ({ block: 15 + t }),
    tiers: ['Puklerz', 'Tarcza', 'Tarcza latawcowa', 'Pawęż', 'Runiczna tarcza', 'Tarcza Otchłani'] },
  quiver: { slot: 'offhand', type: 'Kołczan', attr: 'dex', icon: '➶', implicitT: (t) => ({ projPct: 8 + t * 3 }),
    tiers: ['Kołczan', 'Skórzany kołczan', 'Kołczan łowcy', 'Kołczan strażnika', 'Runiczny kołczan', 'Kołczan Gwiazd'] },
  focus: { slot: 'offhand', type: 'Fokus', attr: 'int', icon: '🔮', implicitT: (t) => ({ mana: 15 + t * 10, spellPct: 6 + t * 2 }),
    tiers: ['Kamień skupienia', 'Kryształowa kula', 'Oko maga', 'Kula wyroczni', 'Runiczny fokus', 'Fokus Otchłani'] },
  // --- hełmy
  helm_heavy: { slot: 'helm', type: 'Hełm', attr: 'str', def: { armor: 16 }, icon: '⛑',
    tiers: ['Kapalin', 'Hełm garnczkowy', 'Przyłbica', 'Hełm rycerski', 'Runiczny hełm', 'Hełm Otchłani'] },
  helm_light: { slot: 'helm', type: 'Kaptur', attr: 'dex', def: { evasion: 18 }, icon: '⛑',
    tiers: ['Kaptur', 'Skórzana czapka', 'Kaptur łowcy', 'Maska cienia', 'Runiczny kaptur', 'Kaptur Gwiazd'] },
  helm_cloth: { slot: 'helm', type: 'Diadem', attr: 'int', def: { armor: 5, evasion: 5 }, icon: '👑', implicitT: (t) => ({ mana: 10 + t * 8 }),
    tiers: ['Opaska', 'Diadem', 'Tiara', 'Korona maga', 'Runiczny diadem', 'Korona Otchłani'] },
  // --- zbroje
  chest_heavy: { slot: 'chest', type: 'Zbroja płytowa', attr: 'str', def: { armor: 32 }, icon: '🥋',
    tiers: ['Kolczuga', 'Zbroja łuskowa', 'Napierśnik', 'Zbroja płytowa', 'Runiczna zbroja', 'Pancerz Otchłani'] },
  chest_light: { slot: 'chest', type: 'Zbroja skórzana', attr: 'dex', def: { evasion: 36 }, icon: '🥋',
    tiers: ['Przeszywanica', 'Skórznia', 'Kurta łowcy', 'Brygantyna', 'Runiczna skórznia', 'Pancerz Cienia'] },
  chest_cloth: { slot: 'chest', type: 'Szata', attr: 'int', def: { armor: 10, evasion: 10 }, icon: '👘', implicitT: (t) => ({ mana: 20 + t * 12 }),
    tiers: ['Lniana szata', 'Szata adepta', 'Szata maga', 'Szata czarnoksiężnika', 'Runiczna szata', 'Szata Otchłani'] },
  // --- rękawice
  gloves_heavy: { slot: 'gloves', type: 'Rękawice', attr: 'str', def: { armor: 10 }, icon: '🧤',
    tiers: ['Rękawice kolcze', 'Karwasze', 'Rękawice płytowe', 'Rękawice rycerskie', 'Runiczne rękawice', 'Rękawice Otchłani'] },
  gloves_light: { slot: 'gloves', type: 'Rękawice', attr: 'dex', def: { evasion: 12 }, icon: '🧤',
    tiers: ['Skórzane rękawice', 'Rękawice łucznika', 'Rękawice łowcy', 'Rękawice cienia', 'Runiczne rękawiczki', 'Rękawice Gwiazd'] },
  gloves_cloth: { slot: 'gloves', type: 'Rękawiczki', attr: 'int', def: { armor: 4, evasion: 4 }, icon: '🧤', implicitT: (t) => ({ mana: 8 + t * 5 }),
    tiers: ['Lniane rękawiczki', 'Jedwabne rękawiczki', 'Rękawiczki maga', 'Rękawiczki arcymaga', 'Runiczne rękawiczki', 'Rękawiczki Otchłani'] },
  // --- buty
  boots_heavy: { slot: 'boots', type: 'Buty', attr: 'str', def: { armor: 10 }, icon: '🥾',
    tiers: ['Buty kolcze', 'Nagolenniki', 'Buty płytowe', 'Buty rycerskie', 'Runiczne buty', 'Buty Otchłani'] },
  boots_light: { slot: 'boots', type: 'Buty', attr: 'dex', def: { evasion: 12 }, icon: '🥾',
    tiers: ['Skórzane buty', 'Buty zwiadowcy', 'Buty łowcy', 'Buty cienia', 'Runiczne buty', 'Buty Gwiazd'] },
  boots_cloth: { slot: 'boots', type: 'Trzewiki', attr: 'int', def: { armor: 4, evasion: 4 }, icon: '🥾', implicitT: (t) => ({ manaRegen: 1 + t }),
    tiers: ['Sandały', 'Trzewiki', 'Trzewiki maga', 'Trzewiki arcymaga', 'Runiczne trzewiki', 'Trzewiki Otchłani'] },
  // --- biżuteria
  belt: { slot: 'belt', type: 'Pas', icon: '➰', implicitT: (t) => ({ life: 10 + t * 10 }),
    tiers: ['Sznur', 'Skórzany pas', 'Ćwiekowany pas', 'Pas wojownika', 'Runiczny pas', 'Pas Otchłani'] },
  amulet: { slot: 'amulet', type: 'Amulet', icon: '📿', implicitT: (t) => ({ allAttr: 2 + t * 2 }),
    tiers: ['Amulet z kości', 'Amulet z bursztynu', 'Amulet z jadeitu', 'Amulet z lazurytu', 'Amulet z onyksu', 'Amulet Otchłani'] },
  ring: { slot: 'ring', type: 'Pierścień', icon: '💍', implicitT: (t) => ({ resAll: 3 + t * 2 }),
    tiers: ['Miedziany pierścień', 'Srebrny pierścień', 'Złoty pierścień', 'Rubinowy pierścień', 'Szafirowy pierścień', 'Pierścień Otchłani'] },
};

export const BASE_WEIGHTS = {
  sword: 6, axe: 5, mace: 4, axe2h: 6, mace2h: 4, bow: 7, wand: 6, staff: 6,
  shield: 5, quiver: 5, focus: 5,
  helm_heavy: 4, helm_light: 4, helm_cloth: 4,
  chest_heavy: 4, chest_light: 4, chest_cloth: 4,
  gloves_heavy: 3, gloves_light: 3, gloves_cloth: 3,
  boots_heavy: 3, boots_light: 3, boots_cloth: 3,
  belt: 6, amulet: 5, ring: 9,
};

// grupy slotów dla afiksów
const ARM = ['helm', 'chest', 'gloves', 'boots'];
const JEW = ['amulet', 'ring'];
const ALL = ['weapon', 'offhand', 'helm', 'chest', 'gloves', 'boots', 'belt', 'amulet', 'ring'];

// tiers: [minPoziomPrzedmiotu, min, max]  (dla zakresów: wartość v -> [v/2, v])
// only: ograniczenie do typu broni ('melee','ranged','caster','attack')
export const AFFIXES = [
  // ------- PREFIKSY
  { id: 'life', pre: true, stat: 'life', name: 'Dębu', slots: [...ARM, 'belt', 'offhand', ...JEW], w: 10,
    tiers: [[1, 8, 18], [10, 19, 32], [20, 33, 50], [30, 51, 72], [42, 73, 98], [55, 99, 130]] },
  { id: 'mana', pre: true, stat: 'mana', name: 'Mędrca', slots: ['helm', 'chest', 'gloves', 'amulet', 'ring', 'offhand', 'weapon'], only: 'caster|any', w: 6,
    tiers: [[1, 10, 20], [12, 21, 35], [25, 36, 55], [40, 56, 80], [55, 81, 110]] },
  { id: 'physPct', pre: true, stat: 'physPct', name: 'Okrucieństwa', slots: ['weapon'], only: 'attack', w: 10,
    tiers: [[1, 15, 30], [10, 31, 50], [22, 51, 75], [35, 76, 105], [50, 106, 140]] },
  { id: 'addPhys', pre: true, stat: 'addPhys', range: true, name: 'Ostrości', slots: ['weapon', 'gloves', 'ring', 'offhand'], only: 'attack|nonweapon', w: 8,
    tiers: [[1, 2, 4], [10, 5, 9], [20, 10, 16], [32, 17, 25], [45, 26, 38], [58, 39, 52]] },
  { id: 'addFire', pre: true, stat: 'addFire', range: true, name: 'Płomieni', slots: ['weapon', 'gloves', 'ring', 'offhand'], only: 'attack|nonweapon', w: 6,
    tiers: [[1, 3, 6], [12, 7, 13], [24, 14, 24], [36, 25, 38], [50, 39, 56]] },
  { id: 'addCold', pre: true, stat: 'addCold', range: true, name: 'Szronu', slots: ['weapon', 'gloves', 'ring', 'offhand'], only: 'attack|nonweapon', w: 6,
    tiers: [[1, 3, 6], [12, 7, 13], [24, 14, 24], [36, 25, 38], [50, 39, 56]] },
  { id: 'addLight', pre: true, stat: 'addLight', range: true, name: 'Iskier', slots: ['weapon', 'gloves', 'ring', 'offhand'], only: 'attack|nonweapon', w: 6,
    tiers: [[1, 2, 8], [12, 4, 16], [24, 8, 28], [36, 12, 42], [50, 18, 62]] },
  { id: 'addSpell', pre: true, stat: 'addSpell', range: true, name: 'Mocy', slots: ['weapon', 'offhand', 'amulet'], only: 'caster|nonweapon', w: 8,
    tiers: [[1, 2, 5], [10, 6, 10], [20, 11, 17], [32, 18, 27], [45, 28, 40], [58, 41, 55]] },
  { id: 'spellPct', pre: true, stat: 'spellPct', name: 'Czarnoksiężnika', slots: ['weapon', 'offhand', 'amulet'], only: 'caster|nonweapon', w: 9,
    tiers: [[1, 10, 19], [14, 20, 32], [28, 33, 48], [42, 49, 66], [56, 67, 85]] },
  { id: 'firePct', pre: true, stat: 'firePct', name: 'Żaru', slots: ['weapon', 'amulet', 'offhand', 'ring'], w: 5,
    tiers: [[1, 8, 15], [15, 16, 26], [30, 27, 40], [48, 41, 55]] },
  { id: 'coldPct', pre: true, stat: 'coldPct', name: 'Zimy', slots: ['weapon', 'amulet', 'offhand', 'ring'], w: 5,
    tiers: [[1, 8, 15], [15, 16, 26], [30, 27, 40], [48, 41, 55]] },
  { id: 'lightPct', pre: true, stat: 'lightPct', name: 'Gromu', slots: ['weapon', 'amulet', 'offhand', 'ring'], w: 5,
    tiers: [[1, 8, 15], [15, 16, 26], [30, 27, 40], [48, 41, 55]] },
  { id: 'arcanePct', pre: true, stat: 'arcanePct', name: 'Arkanów', slots: ['weapon', 'amulet', 'offhand', 'ring'], w: 4,
    tiers: [[1, 8, 15], [15, 16, 26], [30, 27, 40], [48, 41, 55]] },
  { id: 'armor', pre: true, stat: 'armor', name: 'Twierdzy', slots: [...ARM, 'offhand', 'belt'], w: 7,
    tiers: [[1, 6, 15], [10, 16, 35], [22, 36, 70], [35, 71, 120], [50, 121, 190]] },
  { id: 'armorPct', pre: true, stat: 'armorPct', name: 'Żelaza', slots: [...ARM, 'offhand'], w: 7,
    tiers: [[1, 10, 20], [14, 21, 38], [30, 39, 60], [48, 61, 90]] },
  { id: 'evasion', pre: true, stat: 'evasion', name: 'Wiatru', slots: [...ARM, 'offhand'], w: 7,
    tiers: [[1, 8, 18], [10, 19, 40], [22, 41, 80], [35, 81, 135], [50, 136, 210]] },
  { id: 'evasionPct', pre: true, stat: 'evasionPct', name: 'Cienia', slots: [...ARM, 'offhand'], w: 7,
    tiers: [[1, 10, 20], [14, 21, 38], [30, 39, 60], [48, 61, 90]] },
  { id: 'critMult', pre: true, stat: 'critMult', name: 'Zabójcy', slots: ['weapon', 'amulet', 'gloves', 'ring'], w: 5,
    tiers: [[5, 8, 14], [20, 15, 24], [38, 25, 35], [55, 36, 48]] },
  { id: 'meleePct', pre: true, stat: 'meleePct', name: 'Gladiatora', slots: ['weapon', 'gloves', 'amulet', 'offhand'], only: 'melee|nonweapon', w: 5,
    tiers: [[1, 8, 15], [18, 16, 26], [35, 27, 40], [52, 41, 55]] },
  { id: 'projPct', pre: true, stat: 'projPct', name: 'Łowcy', slots: ['weapon', 'gloves', 'amulet', 'offhand'], only: 'ranged|nonweapon', w: 5,
    tiers: [[1, 8, 15], [18, 16, 26], [35, 27, 40], [52, 41, 55]] },
  { id: 'elemPct', pre: true, stat: 'elemPct', name: 'Żywiołów', slots: ['amulet', 'weapon'], w: 3,
    tiers: [[10, 10, 18], [30, 19, 30], [50, 31, 42]] },
  { id: 'lifePct', pre: true, stat: 'lifePct', name: 'Tytana', slots: ['chest', 'belt', 'amulet', 'offhand'], w: 4,
    tiers: [[12, 4, 6], [28, 7, 9], [45, 10, 13]] },

  // ------- SUFIKSY
  { id: 'str', stat: 'str', name: 'Niedźwiedzia', slots: ALL, w: 8, tiers: [[1, 5, 10], [12, 11, 18], [25, 19, 27], [40, 28, 38], [55, 39, 50]] },
  { id: 'dex', stat: 'dex', name: 'Lisa', slots: ALL, w: 8, tiers: [[1, 5, 10], [12, 11, 18], [25, 19, 27], [40, 28, 38], [55, 39, 50]] },
  { id: 'int', stat: 'int', name: 'Sowy', slots: ALL, w: 8, tiers: [[1, 5, 10], [12, 11, 18], [25, 19, 27], [40, 28, 38], [55, 39, 50]] },
  { id: 'vit', stat: 'vit', name: 'Wołu', slots: ALL, w: 8, tiers: [[1, 5, 10], [12, 11, 18], [25, 19, 27], [40, 28, 38], [55, 39, 50]] },
  { id: 'allAttr', stat: 'allAttr', name: 'Smoka', slots: ['amulet', 'ring'], w: 2, tiers: [[15, 4, 8], [35, 9, 14], [55, 15, 20]] },
  { id: 'resFire', stat: 'resFire', name: 'Salamandry', slots: [...ARM, 'belt', 'offhand', ...JEW], w: 8, tiers: [[1, 6, 12], [14, 13, 22], [28, 23, 32], [45, 33, 42]] },
  { id: 'resCold', stat: 'resCold', name: 'Mamuta', slots: [...ARM, 'belt', 'offhand', ...JEW], w: 8, tiers: [[1, 6, 12], [14, 13, 22], [28, 23, 32], [45, 33, 42]] },
  { id: 'resLight', stat: 'resLight', name: 'Uziemienia', slots: [...ARM, 'belt', 'offhand', ...JEW], w: 8, tiers: [[1, 6, 12], [14, 13, 22], [28, 23, 32], [45, 33, 42]] },
  { id: 'resAll', stat: 'resAll', name: 'Pryzmatu', slots: ['chest', 'offhand', 'amulet', 'ring'], w: 3, tiers: [[12, 4, 7], [30, 8, 12], [50, 13, 17]] },
  { id: 'atkSpeed', stat: 'atkSpeed', name: 'Szybkości', slots: ['weapon', 'gloves', 'ring', 'offhand'], only: 'attack|nonweapon', w: 6,
    tiers: [[1, 4, 7], [15, 8, 11], [30, 12, 16], [48, 17, 22]] },
  { id: 'castSpeed', stat: 'castSpeed', name: 'Wymowy', slots: ['weapon', 'offhand', 'amulet', 'ring', 'gloves'], only: 'caster|nonweapon', w: 6,
    tiers: [[1, 4, 7], [15, 8, 11], [30, 12, 16], [48, 17, 22]] },
  { id: 'critPct', stat: 'critPct', name: 'Precyzji', slots: ['weapon', 'helm', 'amulet', 'ring', 'offhand'], w: 6,
    tiers: [[1, 10, 20], [16, 21, 35], [32, 36, 52], [50, 53, 75]] },
  { id: 'moveSpeed', stat: 'moveSpeed', name: 'Wędrowca', slots: ['boots'], w: 10, tiers: [[1, 5, 8], [16, 9, 13], [32, 14, 18], [50, 19, 25]] },
  { id: 'lifeRegen', stat: 'lifeRegen', name: 'Odnowy', slots: [...ARM, 'belt', ...JEW, 'offhand'], w: 5, tiers: [[1, 1, 3], [14, 3, 6], [30, 6, 11], [48, 11, 18]] },
  { id: 'manaRegen', stat: 'manaRegen', name: 'Medytacji', slots: ['helm', 'chest', 'amulet', 'ring', 'offhand', 'weapon'], w: 5, tiers: [[1, 1, 2], [16, 2, 4], [34, 4, 6], [52, 6, 9]] },
  { id: 'lifeLeech', stat: 'lifeLeech', name: 'Wampira', slots: ['weapon', 'gloves', 'ring', 'amulet'], w: 4, tiers: [[8, 0.3, 0.6], [26, 0.6, 1.1], [46, 1.1, 1.8]] },
  { id: 'lifeOnHit', stat: 'lifeOnHit', name: 'Pijawki', slots: ['weapon', 'gloves', 'ring', 'offhand'], w: 4, tiers: [[1, 1, 3], [18, 3, 6], [36, 6, 10], [54, 10, 15]] },
  { id: 'lifeOnKill', stat: 'lifeOnKill', name: 'Drapieżcy', slots: ['weapon', 'gloves', 'ring', 'belt'], w: 4, tiers: [[1, 3, 8], [18, 8, 15], [36, 15, 25], [54, 25, 40]] },
  { id: 'manaOnKill', stat: 'manaOnKill', name: 'Duszy', slots: ['weapon', 'ring', 'amulet', 'offhand'], w: 3, tiers: [[1, 2, 4], [20, 4, 7], [40, 7, 12]] },
  { id: 'goldFind', stat: 'goldFind', name: 'Chciwości', slots: ['amulet', 'ring', 'helm', 'boots', 'gloves'], w: 3, tiers: [[1, 10, 20], [25, 21, 35], [50, 36, 50]] },
  { id: 'magicFind', stat: 'magicFind', name: 'Fortuny', slots: ['amulet', 'ring', 'helm', 'boots'], w: 2, tiers: [[5, 6, 12], [28, 13, 20], [52, 21, 30]] },
  { id: 'block', stat: 'block', name: 'Strażnika', slots: ['offhand'], onlyBase: 'shield', w: 6, tiers: [[1, 3, 5], [20, 5, 7], [40, 7, 9]] },
  { id: 'thorns', stat: 'thorns', name: 'Jeżozwierza', slots: ['chest', 'offhand', 'helm'], w: 4, tiers: [[1, 3, 8], [16, 8, 18], [34, 18, 35], [52, 35, 60]] },
  { id: 'cdr', stat: 'cdr', name: 'Czasu', slots: ['helm', 'amulet', 'gloves'], w: 3, tiers: [[18, 3, 6], [38, 6, 9], [55, 9, 12]] },
  { id: 'burnChance', stat: 'burnChance', name: 'Spopielenia', slots: ['weapon', 'gloves', 'amulet', 'offhand'], w: 3, tiers: [[6, 5, 10], [26, 10, 16], [46, 16, 22]] },
  { id: 'chillChance', stat: 'chillChance', name: 'Szronu Wiecznego', slots: ['weapon', 'gloves', 'amulet', 'offhand'], w: 3, tiers: [[6, 5, 10], [26, 10, 16], [46, 16, 22]] },
  { id: 'shockChance', stat: 'shockChance', name: 'Porażenia', slots: ['weapon', 'gloves', 'amulet', 'offhand'], w: 3, tiers: [[6, 5, 10], [26, 10, 16], [46, 16, 22]] },
  { id: 'bleedChance', stat: 'bleedChance', name: 'Rzeźnika', slots: ['weapon', 'gloves', 'amulet', 'offhand'], w: 3, tiers: [[6, 5, 10], [26, 10, 16], [46, 16, 22]] },
  { id: 'skillLevels', stat: 'skillLevels', name: 'Arcymistrza', slots: ['amulet', 'helm', 'weapon'], w: 1, tiers: [[30, 1, 1], [55, 1, 2]] },
  { id: 'potionPct', stat: 'potionPct', name: 'Alchemika', slots: ['belt'], w: 6, tiers: [[1, 10, 20], [22, 21, 35], [45, 36, 50]] },
  { id: 'xpPct', stat: 'xpPct', name: 'Nauki', slots: ['helm', 'amulet'], w: 2, tiers: [[5, 3, 6], [30, 6, 10]] },
];

export const RARE_A = ['Zguba', 'Szpon', 'Kieł', 'Pieśń', 'Klątwa', 'Gniew', 'Szept', 'Żar', 'Cień', 'Wicher', 'Pakt', 'Strażnik', 'Łza', 'Oko', 'Serce', 'Ząb', 'Krzyk', 'Grot', 'Całun', 'Pazur', 'Echo', 'Piętno', 'Ostrze', 'Tchnienie'];
export const RARE_B = ['Burzy', 'Popiołu', 'Kruka', 'Nocy', 'Smoka', 'Otchłani', 'Zimy', 'Krwi', 'Gromu', 'Wilka', 'Upiora', 'Węża', 'Zmierzchu', 'Świtu', 'Gwiazd', 'Ognia', 'Cierni', 'Kości', 'Czaszki', 'Mgły', 'Żalu', 'Wichru', 'Proroka', 'Tytana'];

export const UNIQUES = [
  { name: 'Kieł Starego Wilka', base: 'sword', lvl: 6, mods: { physPct: [60, 90], atkSpeed: [10, 15], lifeLeech: [1, 1.5], moveSpeed: [5, 5] }, flavor: 'Wataha nigdy nie zapomina.' },
  { name: 'Szept Wiatru', base: 'bow', lvl: 14, mods: { projCount: [2, 2], dex: [20, 30], atkSpeed: [10, 14], moveSpeed: [8, 8] }, flavor: 'Nikt nie słyszy strzały, która go zabija.' },
  { name: 'Serce Wulkanu', base: 'amulet', lvl: 20, mods: { firePct: [30, 45], burnChance: [20, 20], resFire: [25, 30], life: [30, 50] }, flavor: 'Wciąż bije. Wciąż płonie.' },
  { name: 'Korona Mroźnego Króla', base: 'helm_cloth', lvl: 25, mods: { coldPct: [30, 40], chillChance: [25, 25], resCold: [30, 35], skillLevels: [1, 1], mana: [40, 60] }, flavor: 'Jego królestwo nie zna wiosny.' },
  { name: 'Krwawnik', base: 'axe2h', lvl: 16, mods: { physPct: [80, 120], bleedChance: [30, 30], lifeLeech: [1.5, 2], rageGen: [20, 25] }, flavor: 'Pije, zanim ty zdążysz.' },
  { name: 'Pierścień Bliźniaczej Iskry', base: 'ring', lvl: 10, mods: { lightPct: [20, 30], shockChance: [15, 15], castSpeed: [8, 10], int: [12, 18] }, flavor: 'Dwie iskry, jeden piorun.' },
  { name: 'Kostur Pradawnego Płomienia', base: 'staff', lvl: 28, mods: { firePct: [45, 60], spellPct: [25, 35], skillLevels: [1, 1], burnChance: [15, 15] }, flavor: 'Płomień starszy niż pierwsze miasta.' },
  { name: 'Buty Wędrowca Świtu', base: 'boots_light', lvl: 4, mods: { moveSpeed: [25, 25], dex: [8, 12], evasionPct: [25, 35], resAll: [8, 12] }, flavor: 'Każda droga zaczyna się o świcie.' },
  { name: 'Pas Tytana', base: 'belt', lvl: 22, mods: { str: [25, 35], lifePct: [8, 12], armor: [80, 120], thorns: [25, 35] }, flavor: 'Dźwigał niebo. Uniesie i ciebie.' },
  { name: 'Tarcza Ostatniego Bastionu', base: 'shield', lvl: 26, mods: { block: [8, 10], armorPct: [70, 100], life: [50, 70], resAll: [12, 16], thorns: [40, 60] }, flavor: 'Mury upadły. Ona nie.' },
  { name: 'Rękawice Rzeźnika', base: 'gloves_heavy', lvl: 12, mods: { meleePct: [25, 35], atkSpeed: [10, 14], lifeOnHit: [6, 10], str: [12, 18] }, flavor: 'Wciąż lepkie.' },
  { name: 'Oko Burzy', base: 'wand', lvl: 20, mods: { lightPct: [35, 50], castSpeed: [12, 16], shockChance: [20, 20], mana: [40, 60] }, flavor: 'W środku burzy panuje cisza.' },
  { name: 'Pancerz Smoczej Łuski', base: 'chest_heavy', lvl: 34, mods: { lifePct: [10, 14], resFire: [35, 45], armorPct: [90, 120], dr: [5, 6] }, flavor: 'Smok nie potrzebował go już.' },
  { name: 'Kołczan Tysiąca Strzał', base: 'quiver', lvl: 18, mods: { projCount: [1, 1], projPct: [25, 35], pierce: [2, 2] }, flavor: 'Nigdy pusty.' },
  { name: 'Szata Arcymaga', base: 'chest_cloth', lvl: 30, mods: { spellPct: [35, 45], manaPct: [20, 30], castSpeed: [8, 12], skillLevels: [1, 1] }, flavor: 'Nosił ją każdy, kto przeżył Akademię.' },
  { name: 'Pięść Góry', base: 'mace2h', lvl: 38, mods: { physPct: [100, 140], stunChance: [25, 25], aoePct: [20, 25], str: [25, 35] }, flavor: 'Góry nie proszą o drogę.' },
];

export const RARITY = {
  normal: { name: 'Zwykły', color: '#c8c8c8' },
  magic: { name: 'Magiczny', color: '#7a9cff' },
  rare: { name: 'Rzadki', color: '#ffe066' },
  unique: { name: 'Unikatowy', color: '#e8862a' },
};
