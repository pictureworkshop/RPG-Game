// Umiejętności aktywne. Każda ma 2 warianty ulepszenia odblokowywane na randze 5.
// Parametry interpretuje silnik w skills.js
// kind: melee | projectile | nova | aoe | leap | dash | blink | buff | chain | spin

export const SKILLS = {
  // ================= WOJOWNIK =================
  w_strike: {
    name: 'Cios Mieczem', icon: '⚔', color: '#b8b8c8', unlock: 1, type: 'attack', tags: ['melee'], kind: 'melee',
    gen: 9, time: 1, mult: 1.15, range: 1.6, arc: 80, el: { phys: 1 }, vis: 'slash',
    desc: 'Szybki cios bronią. Generuje Furię.',
    upgrades: [
      { name: 'Rozcięcie', desc: '+35% szansy na krwawienie', add: { bleed: 0.35 } },
      { name: 'Ciężki Cios', desc: '25% więcej obrażeń, +15% szansy na ogłuszenie', mul: { mult: 1.25 }, add: { stun: 0.15 } },
    ],
  },
  w_cleave: {
    name: 'Rozpłatanie', icon: '☾', color: '#d04040', unlock: 2, type: 'attack', tags: ['melee', 'aoe'], kind: 'melee',
    cost: 12, time: 1.15, mult: 1.4, range: 2.1, arc: 170, el: { phys: 1 }, vis: 'cleave',
    desc: 'Szeroki zamach trafiający wszystkich wrogów przed tobą.',
    upgrades: [
      { name: 'Szeroki Zamach', desc: 'Zasięg +35%, łuk 260°', mul: { range: 1.35 }, set: { arc: 260 } },
      { name: 'Krwawe Ostrze', desc: '+50% szansy na krwawienie, 15% więcej obrażeń', add: { bleed: 0.5 }, mul: { mult: 1.15 } },
    ],
  },
  w_charge: {
    name: 'Szarża Tarczą', icon: '⛨', color: '#c9a94a', unlock: 4, type: 'attack', tags: ['melee', 'movement'], kind: 'dash',
    cost: 10, cd: 4, time: 0.4, mult: 1.2, range: 6.5, width: 1.1, stun: 0.8, el: { phys: 1 }, vis: 'charge',
    desc: 'Szarżujesz w stronę kursora, tratując i ogłuszając wrogów na drodze.',
    upgrades: [
      { name: 'Nieustępliwość', desc: 'Czas odnowienia -40%', mul: { cd: 0.6 } },
      { name: 'Fala Uderzeniowa', desc: 'Na końcu szarży fala uderzeniowa (promień 2.2)', set: { endNova: 2.2 } },
    ],
  },
  w_warcry: {
    name: 'Okrzyk Bojowy', icon: '♜', color: '#e07a20', unlock: 6, type: 'spell', tags: ['buff'], kind: 'buff',
    cd: 15, time: 0.5, gen: 25, duration: 8, buff: { dmgPct: 25, armorPct: 40 }, vis: 'warcry',
    desc: 'Bojowy okrzyk zwiększa twoje obrażenia i pancerz oraz daje 25 Furii.',
    upgrades: [
      { name: 'Okrzyk Wodza', desc: 'Czas trwania +50%, +15% szybkości ataku', mul: { duration: 1.5 }, buffAdd: { atkSpeed: 15 } },
      { name: 'Zastraszenie', desc: 'Pobliscy wrogowie zostają porażeni (+20% otrzymywanych obrażeń) i ogłuszeni', set: { fearRadius: 5 } },
    ],
  },
  w_whirl: {
    name: 'Wir Ostrzy', icon: '✺', color: '#a0a0ff', unlock: 10, type: 'attack', tags: ['melee', 'aoe'], kind: 'spin',
    cost: 25, cd: 0.5, time: 0.25, mult: 0.55, radius: 1.9, duration: 2.0, tick: 0.25, el: { phys: 1 }, vis: 'whirl',
    desc: 'Wirujesz przez 2 s, raniąc wszystko wokół. Możesz się poruszać.',
    upgrades: [
      { name: 'Huragan', desc: 'Czas wirowania +1.5 s', add: { duration: 1.5 } },
      { name: 'Ostrze Burzy', desc: 'Połowa obrażeń zamieniona na błyskawice, +25% szansy na porażenie', set: { el: { phys: 0.5, light: 0.5 } }, add: { shock: 0.25 } },
    ],
  },
  w_slam: {
    name: 'Rozłam Ziemi', icon: '⛰', color: '#a07040', unlock: 15, type: 'attack', tags: ['melee', 'aoe'], kind: 'projectile',
    cost: 28, cd: 2.5, time: 1.2, mult: 2.2, speed: 11, range: 8, radius: 1.0, pierce: 99, count: 1, spread: 0, el: { phys: 1 }, vis: 'quake',
    desc: 'Uderzasz w ziemię, posyłając przed siebie falę rozdzierającą grunt.',
    upgrades: [
      { name: 'Trzy Fale', desc: '+2 fale w wachlarzu', add: { count: 2, spread: 36 } },
      { name: 'Wstrząs', desc: '20% więcej obrażeń, +50% szansy na ogłuszenie', mul: { mult: 1.2 }, add: { stun: 0.5 } },
    ],
  },
  w_bastion: {
    name: 'Ostatni Bastion', icon: '⛉', color: '#ffd870', unlock: 20, type: 'spell', tags: ['buff'], kind: 'buff',
    cd: 30, time: 0.4, duration: 6, buff: { dr: 40, block: 20, lifeRegenPct: 3 }, vis: 'holy',
    desc: 'Na 6 s zyskujesz 40% redukcji obrażeń, +20% bloku i silną regenerację.',
    upgrades: [
      { name: 'Niezłomność', desc: 'Czas trwania +60%', mul: { duration: 1.6 } },
      { name: 'Odwet', desc: 'W trakcie trwania +40% obrażeń', buffAdd: { dmgPct: 40 } },
    ],
  },

  // ================= ORK =================
  o_smash: {
    name: 'Rąbnięcie', icon: '🪓', color: '#9a6a3a', unlock: 1, type: 'attack', tags: ['melee'], kind: 'melee',
    gen: 11, time: 1, mult: 1.1, range: 1.8, arc: 95, el: { phys: 1 }, vis: 'slash',
    desc: 'Potężne uderzenie dwuręczną bronią. Generuje Furię.',
    upgrades: [
      { name: 'Miażdżenie', desc: '+25% szansy na ogłuszenie', add: { stun: 0.25 } },
      { name: 'Rozszarpanie', desc: '+40% szansy na krwawienie', add: { bleed: 0.4 } },
    ],
  },
  o_axe: {
    name: 'Rzut Toporem', icon: '↻', color: '#c08050', unlock: 2, type: 'attack', tags: ['proj'], kind: 'projectile',
    cost: 10, time: 1.0, mult: 1.15, speed: 11, range: 7, pierce: 99, count: 1, spread: 0, returns: true, radius: 0.5, el: { phys: 1 }, vis: 'axe',
    desc: 'Rzucasz topór, który przebija wrogów i wraca do ręki.',
    upgrades: [
      { name: 'Dwa Topory', desc: '+1 topór', add: { count: 1, spread: 22 } },
      { name: 'Ciężki Topór', desc: '40% więcej obrażeń, +20% ogłuszenia', mul: { mult: 1.4 }, add: { stun: 0.2 } },
    ],
  },
  o_leap: {
    name: 'Skok Wojenny', icon: '⤒', color: '#d0a040', unlock: 4, type: 'attack', tags: ['melee', 'aoe', 'movement'], kind: 'leap',
    cost: 15, cd: 5, time: 0.55, mult: 1.6, range: 7, radius: 2.2, stun: 0.5, el: { phys: 1 }, vis: 'quake',
    desc: 'Wyskakujesz w powietrze i spadasz na wrogów, raniąc i ogłuszając ich.',
    upgrades: [
      { name: 'Daleki Skok', desc: 'Zasięg +3, odnowienie -30%', add: { range: 3 }, mul: { cd: 0.7 } },
      { name: 'Lądowanie Tytana', desc: 'Obszar +40%, 20% więcej obrażeń', mul: { radius: 1.4, mult: 1.2 } },
    ],
  },
  o_frenzy: {
    name: 'Krwawy Szał', icon: '♨', color: '#e02020', unlock: 6, type: 'spell', tags: ['buff'], kind: 'buff',
    cd: 18, time: 0.4, duration: 8, buff: { atkSpeed: 25, lifeLeech: 1.5, moveSpeed: 10 }, vis: 'blood',
    desc: 'Wpadasz w szał: szybsze ataki, kradzież życia i szybszy ruch.',
    upgrades: [
      { name: 'Szaleństwo', desc: '+15% szybkości ataku w szale', buffAdd: { atkSpeed: 15 } },
      { name: 'Krwiopijca', desc: '+1.5% kradzieży życia w szale', buffAdd: { lifeLeech: 1.5 } },
    ],
  },
  o_quake: {
    name: 'Trzęsienie Ziemi', icon: '◎', color: '#b08040', unlock: 10, type: 'attack', tags: ['melee', 'aoe'], kind: 'nova',
    cost: 30, cd: 4, time: 1.1, mult: 2.0, radius: 4, stun: 0.3, el: { phys: 1 }, vis: 'quake',
    desc: 'Uderzasz w ziemię, a fala wstrząsu rani wszystko wokół.',
    upgrades: [
      { name: 'Wtórny Wstrząs', desc: 'Druga fala po 0.8 s', set: { after: 0.8 } },
      { name: 'Szczelina', desc: 'Obszar +30%', mul: { radius: 1.3 } },
    ],
  },
  o_roar: {
    name: 'Ryk Wodza', icon: '☠', color: '#80c040', unlock: 15, type: 'spell', tags: ['buff', 'aoe'], kind: 'nova',
    cd: 12, time: 0.5, mult: 0, radius: 6, gen: 30, shock: 1, chill: 1, vis: 'roar',
    desc: 'Ogłuszający ryk poraża i spowalnia wrogów wokół. Daje 30 Furii.',
    upgrades: [
      { name: 'Głos Hordy', desc: '+30 Furii', add: { gen: 30 } },
      { name: 'Paraliżujący Ryk', desc: 'Ogłusza wrogów', add: { stun: 1 } },
    ],
  },
  o_carnage: {
    name: 'Krwawa Rzeź', icon: '✹', color: '#ff3030', unlock: 20, type: 'attack', tags: ['melee', 'aoe'], kind: 'melee',
    cost: 40, cd: 2, time: 1.3, mult: 2.8, range: 2.7, arc: 360, bleed: 0.6, el: { phys: 1 }, vis: 'whirlhit',
    desc: 'Okrężny, niszczycielski zamach raniący wszystko wokół.',
    upgrades: [
      { name: 'Krąg Śmierci', desc: 'Zasięg +30%', mul: { range: 1.3 } },
      { name: 'Rzeźnik', desc: '30% więcej obrażeń', mul: { mult: 1.3 } },
    ],
  },

  // ================= ELF =================
  e_shot: {
    name: 'Strzał', icon: '➶', color: '#c8d8a8', unlock: 1, type: 'attack', tags: ['proj'], kind: 'projectile',
    manaGen: 2, time: 1, mult: 1.0, speed: 17, range: 12, count: 1, spread: 0, pierce: 0, radius: 0.3, el: { phys: 1 }, vis: 'arrow',
    desc: 'Celny strzał z łuku. Odnawia odrobinę many.',
    upgrades: [
      { name: 'Podwójny Strzał', desc: '+1 strzała, 20% mniej obrażeń', add: { count: 1, spread: 8 }, mul: { mult: 0.8 } },
      { name: 'Przebicie', desc: 'Przebija 2 dodatkowych wrogów', add: { pierce: 2 } },
    ],
  },
  e_volley: {
    name: 'Salwa', icon: '⋔', color: '#d0e070', unlock: 2, type: 'attack', tags: ['proj'], kind: 'projectile',
    cost: 8, time: 1.1, mult: 0.8, speed: 16, range: 10, count: 5, spread: 45, pierce: 0, radius: 0.3, el: { phys: 1 }, vis: 'arrow',
    desc: 'Wypuszczasz wachlarz strzał.',
    upgrades: [
      { name: 'Grad Strzał', desc: '+3 strzały', add: { count: 3, spread: 20 } },
      { name: 'Zatrute Groty', desc: '+30% krwawienia, 15% więcej obrażeń', add: { bleed: 0.3 }, mul: { mult: 1.15 } },
    ],
  },
  e_frost: {
    name: 'Strzała Mrozu', icon: '❄', color: '#80d8ff', unlock: 4, type: 'attack', tags: ['proj', 'aoe'], kind: 'projectile',
    cost: 10, time: 1.05, mult: 1.45, speed: 15, range: 12, count: 1, spread: 0, explode: 1.6, chill: 0.7, radius: 0.35, el: { phys: 0.4, cold: 0.6 }, vis: 'frostarrow',
    desc: 'Strzała z lodowym grotem eksploduje, schładzając wrogów.',
    upgrades: [
      { name: 'Lodowy Grot', desc: '+25% szansy na zamrożenie', add: { freeze: 0.25 } },
      { name: 'Odłamki', desc: 'Obszar eksplozji +60%', mul: { explode: 1.6 } },
    ],
  },
  e_step: {
    name: 'Krok Cienia', icon: '☽', color: '#9080ff', unlock: 6, type: 'spell', tags: ['movement', 'buff'], kind: 'blink',
    cost: 6, cd: 3, time: 0.15, range: 5.5, duration: 3, buff: { atkSpeed: 20, dmgPct: 20 }, vis: 'shadow',
    desc: 'Teleportujesz się w stronę kursora i przez 3 s atakujesz szybciej i mocniej.',
    upgrades: [
      { name: 'Zwinność', desc: 'Odnowienie -40%', mul: { cd: 0.6 } },
      { name: 'Łowca', desc: '+30% obrażeń po kroku', buffAdd: { dmgPct: 30 } },
    ],
  },
  e_rain: {
    name: 'Deszcz Strzał', icon: '⇊', color: '#e0e0a0', unlock: 10, type: 'attack', tags: ['aoe', 'proj'], kind: 'aoe',
    cost: 18, cd: 0.5, time: 1.0, mult: 0.42, range: 12, radius: 2.5, duration: 1.6, tick: 0.25, delay: 0.3, el: { phys: 1 }, vis: 'arrowrain',
    desc: 'Na wskazany obszar spada deszcz strzał.',
    upgrades: [
      { name: 'Ulewa', desc: 'Obszar +35%', mul: { radius: 1.35 } },
      { name: 'Płonące Strzały', desc: 'Połowa obrażeń jako ogień, +25% podpalenia', set: { el: { phys: 0.5, fire: 0.5 } }, add: { burn: 0.25 } },
    ],
  },
  e_storm: {
    name: 'Strzała Burzy', icon: 'ϟ', color: '#ffe95a', unlock: 15, type: 'attack', tags: ['proj'], kind: 'projectile',
    cost: 16, time: 1.0, mult: 1.6, speed: 20, range: 12, count: 1, spread: 0, chain: 4, shock: 0.4, radius: 0.35, el: { phys: 0.3, light: 0.7 }, vis: 'stormarrow',
    desc: 'Naładowana strzała przeskakuje między wrogami jak piorun.',
    upgrades: [
      { name: 'Burza', desc: '+3 przeskoki', add: { chain: 3 } },
      { name: 'Piorun', desc: 'Eksploduje przy trafieniu, 20% więcej obrażeń', set: { explode: 1.5 }, mul: { mult: 1.2 } },
    ],
  },
  e_stars: {
    name: 'Spadające Gwiazdy', icon: '✦', color: '#d0a0ff', unlock: 20, type: 'spell', tags: ['aoe', 'spell'], kind: 'aoe',
    cost: 30, cd: 6, time: 0.7, mult: 1, base: [22, 36], range: 12, radius: 1.4, count: 6, scatter: 3, delay: 0.6, el: { arcane: 1 }, vis: 'star',
    desc: 'Przywołujesz deszcz gwiazd, które spadają wokół wskazanego miejsca. Skaluje się jak czar.',
    upgrades: [
      { name: 'Gwiezdna Noc', desc: '+4 gwiazdy', add: { count: 4 } },
      { name: 'Supernowa', desc: 'Obszar gwiazd +40%', mul: { radius: 1.4 } },
    ],
  },

  // ================= CZARODZIEJ =================
  z_bolt: {
    name: 'Pocisk Arkanów', icon: '✧', color: '#c98bff', unlock: 1, type: 'spell', tags: ['proj', 'spell'], kind: 'projectile',
    manaGen: 1, time: 0.55, mult: 1, base: [4, 7], speed: 14, range: 11, count: 1, spread: 0, radius: 0.35, homing: 1.5, el: { arcane: 1 }, vis: 'arcane',
    desc: 'Lekko naprowadzany pocisk czystej magii. Nic nie kosztuje.',
    upgrades: [
      { name: 'Rozszczepienie', desc: '+2 pociski, 30% mniej obrażeń', add: { count: 2, spread: 24 }, mul: { mult: 0.7 } },
      { name: 'Namierzanie', desc: 'Silne naprowadzanie, 10% więcej obrażeń', set: { homing: 5 }, mul: { mult: 1.1 } },
    ],
  },
  z_fireball: {
    name: 'Kula Ognia', icon: '☄', color: '#ff7020', unlock: 2, type: 'spell', tags: ['proj', 'aoe', 'spell'], kind: 'projectile',
    cost: 9, time: 0.75, mult: 1, base: [12, 20], speed: 12, range: 11, count: 1, spread: 0, explode: 1.6, burn: 0.3, radius: 0.4, el: { fire: 1 }, vis: 'fireball',
    desc: 'Kula ognia eksplodująca przy trafieniu. Może podpalić.',
    upgrades: [
      { name: 'Trzy Kule', desc: '+2 kule ognia', add: { count: 2, spread: 26 } },
      { name: 'Wielki Wybuch', desc: 'Eksplozja +50%, 15% więcej obrażeń', mul: { explode: 1.5, mult: 1.15 } },
    ],
  },
  z_ring: {
    name: 'Pierścień Ognia', icon: '◉', color: '#ff5010', unlock: 4, type: 'spell', tags: ['aoe', 'spell'], kind: 'nova',
    cost: 14, cd: 2, time: 0.6, mult: 1, base: [14, 22], radius: 3, burn: 0.5, el: { fire: 1 }, vis: 'firering',
    desc: 'Wybuch płomieni wokół ciebie.',
    upgrades: [
      { name: 'Pożoga', desc: 'Obszar +40%', mul: { radius: 1.4 } },
      { name: 'Płonąca Ziemia', desc: 'Pozostawia płonącą ziemię na 3 s', set: { groundFire: 3 } },
    ],
  },
  z_blink: {
    name: 'Teleportacja', icon: '⟿', color: '#b080ff', unlock: 6, type: 'spell', tags: ['movement'], kind: 'blink',
    cost: 10, cd: 4, time: 0.15, range: 7, vis: 'arcaneblink',
    desc: 'Natychmiast przenosisz się we wskazane miejsce.',
    upgrades: [
      { name: 'Przesunięcie Fazowe', desc: 'Odnowienie -50%', mul: { cd: 0.5 } },
      { name: 'Wybuch Arkanów', desc: 'Po przybyciu eksplozja arkanów', set: { arriveNova: 2.2, base: [12, 20], el: { arcane: 1 } } },
    ],
  },
  z_meteor: {
    name: 'Meteor', icon: '☀', color: '#ff4000', unlock: 10, type: 'spell', tags: ['aoe', 'spell'], kind: 'aoe',
    cost: 28, cd: 1.5, time: 0.8, mult: 1, base: [42, 64], range: 12, radius: 2.6, delay: 0.9, burn: 0.6, groundFire: 2, el: { fire: 1 }, vis: 'meteor',
    desc: 'Przywołujesz meteor, który po chwili uderza, pozostawiając płonącą ziemię.',
    upgrades: [
      { name: 'Deszcz Meteorów', desc: '+2 meteory', add: { count: 2 }, set: { scatter: 3.5 } },
      { name: 'Gigant', desc: 'Obszar +40%, 25% więcej obrażeń', mul: { radius: 1.4, mult: 1.25 } },
    ],
  },
  z_missiles: {
    name: 'Nawałnica Arkanów', icon: '⁂', color: '#e0a0ff', unlock: 15, type: 'spell', tags: ['proj', 'spell'], kind: 'projectile',
    cost: 20, time: 0.8, mult: 1, base: [9, 14], speed: 11, range: 11, count: 6, spread: 120, homing: 6, radius: 0.3, el: { arcane: 1 }, vis: 'arcane',
    desc: 'Rój naprowadzanych pocisków arkanów.',
    upgrades: [
      { name: 'Nawała', desc: '+4 pociski', add: { count: 4 } },
      { name: 'Przeszywające', desc: 'Pociski przebijają 2 wrogów', add: { pierce: 2 } },
    ],
  },
  z_shield: {
    name: 'Tarcza Many', icon: '⬡', color: '#6080ff', unlock: 20, type: 'spell', tags: ['buff'], kind: 'buff',
    cd: 25, time: 0.4, duration: 10, buff: { dr: 25, manaRegenPct: 60, spellPct: 20 }, vis: 'arcaneshield',
    desc: 'Magiczna bariera zmniejsza obrażenia i wzmacnia czary.',
    upgrades: [
      { name: 'Trwała Bariera', desc: 'Czas trwania +60%', mul: { duration: 1.6 } },
      { name: 'Arkanowa Moc', desc: '+30% obrażeń od czarów w trakcie', buffAdd: { spellPct: 30 } },
    ],
  },

  // ================= CZARODZIEJKA =================
  s_spark: {
    name: 'Iskra', icon: '⚡', color: '#fff070', unlock: 1, type: 'spell', tags: ['proj', 'spell'], kind: 'projectile',
    manaGen: 1, time: 0.55, mult: 1, base: [2, 6], speed: 8, range: 7, count: 3, spread: 50, erratic: true, radius: 0.35, shock: 0.1, el: { light: 1 }, vis: 'spark',
    desc: 'Wypuszczasz chaotycznie pełzające iskry. Nic nie kosztuje.',
    upgrades: [
      { name: 'Wyładowanie', desc: '+2 iskry', add: { count: 2 } },
      { name: 'Długie Iskry', desc: 'Zasięg +50%, przebijają 2 wrogów', mul: { range: 1.5 }, add: { pierce: 2 } },
    ],
  },
  s_shard: {
    name: 'Lodowy Pocisk', icon: '❅', color: '#a0e8ff', unlock: 2, type: 'spell', tags: ['proj', 'spell'], kind: 'projectile',
    cost: 7, time: 0.65, mult: 1, base: [10, 16], speed: 15, range: 12, count: 1, spread: 0, pierce: 3, chill: 0.5, radius: 0.35, el: { cold: 1 }, vis: 'ice',
    desc: 'Lodowy odłamek przebijający kilku wrogów i schładzający ich.',
    upgrades: [
      { name: 'Wachlarz Lodu', desc: '+2 pociski', add: { count: 2, spread: 18 } },
      { name: 'Zamrożenie', desc: '+20% zamrożenia, 10% więcej obrażeń', add: { freeze: 0.2 }, mul: { mult: 1.1 } },
    ],
  },
  s_chain: {
    name: 'Łańcuch Błyskawic', icon: 'ϟ', color: '#ffff80', unlock: 4, type: 'spell', tags: ['spell'], kind: 'chain',
    cost: 11, time: 0.6, mult: 1, base: [12, 22], range: 9, chain: 4, chainRange: 5, shock: 0.3, el: { light: 1 }, vis: 'lightning',
    desc: 'Błyskawica przeskakuje między kolejnymi wrogami.',
    upgrades: [
      { name: 'Nawałnica', desc: '+3 przeskoki', add: { chain: 3 } },
      { name: 'Wysokie Napięcie', desc: '30% więcej obrażeń', mul: { mult: 1.3 } },
    ],
  },
  s_nova: {
    name: 'Nova Mrozu', icon: '✲', color: '#80e0ff', unlock: 6, type: 'spell', tags: ['aoe', 'spell'], kind: 'nova',
    cost: 15, cd: 5, time: 0.55, mult: 1, base: [10, 16], radius: 3.5, freeze: 0.6, chill: 1, el: { cold: 1 }, vis: 'frostnova',
    desc: 'Lodowa fala wokół ciebie zamraża wrogów.',
    upgrades: [
      { name: 'Wieczna Zima', desc: 'Obszar +30%', mul: { radius: 1.3 } },
      { name: 'Lodowe Kolce', desc: '50% więcej obrażeń', mul: { mult: 1.5 } },
    ],
  },
  s_blizzard: {
    name: 'Zamieć', icon: '❆', color: '#c0f0ff', unlock: 10, type: 'spell', tags: ['aoe', 'spell'], kind: 'aoe',
    cost: 25, cd: 1, time: 0.7, mult: 1, base: [6, 9], range: 12, radius: 3, duration: 4, tick: 0.3, delay: 0.2, chill: 1, el: { cold: 1 }, vis: 'blizzard',
    desc: 'Szalejąca zamieć rani i spowalnia wrogów na obszarze.',
    upgrades: [
      { name: 'Śnieżyca', desc: 'Obszar +30%', mul: { radius: 1.3 } },
      { name: 'Długa Zima', desc: 'Czas trwania +3 s', add: { duration: 3 } },
    ],
  },
  s_storm: {
    name: 'Skok Burzy', icon: '⌁', color: '#f0f060', unlock: 15, type: 'spell', tags: ['movement', 'aoe', 'spell'], kind: 'blink',
    cost: 12, cd: 3, time: 0.15, range: 7, base: [16, 26], mult: 1, arriveNova: 2, shock: 0.25, el: { light: 1 }, vis: 'lightningblink',
    desc: 'Zamieniasz się w błyskawicę i uderzasz w miejscu przybycia.',
    upgrades: [
      { name: 'Błysk', desc: 'Odnowienie -50%', mul: { cd: 0.5 } },
      { name: 'Grom', desc: 'Obszar +50%, +25% porażenia', mul: { arriveNova: 1.5 }, add: { shock: 0.25 } },
    ],
  },
  s_armor: {
    name: 'Lodowa Zbroja', icon: '❖', color: '#a0d0ff', unlock: 20, type: 'spell', tags: ['buff'], kind: 'buff',
    cd: 20, time: 0.4, duration: 12, buff: { armorPct: 80, dr: 15, coldPct: 25 }, chillAttackers: true, vis: 'icearmor',
    desc: 'Lodowy pancerz chroni cię i schładza atakujących.',
    upgrades: [
      { name: 'Lodowiec', desc: '+15% redukcji obrażeń', buffAdd: { dr: 15 } },
      { name: 'Serce Zimy', desc: '+40% obrażeń od zimna', buffAdd: { coldPct: 40 } },
    ],
  },
};

export const SLOT_KEYS = ['LPM', 'PPM', 'Q', 'E', 'R', 'F'];
