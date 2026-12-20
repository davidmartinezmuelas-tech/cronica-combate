import { ABILS, type Abil } from '../data/player';

/** Qué cambia un objeto mágico en la hoja. Cada efecto se aplica solo mientras el objeto esté puesto (y sintonizado si lo pide). */
export type ModKey = 'ac' | 'saves' | 'speed' | 'hp' | 'init' | 'spellDc' | 'spellAtk' | 'abilSet' | 'abilAdd' | 'resist' | 'checks' | 'wBonus' | 'wExtra' | 'adv';

export interface ItemMod {
  k: ModKey;
  v?: number; // cantidad (o el valor fijo de la característica)
  abil?: Abil; // en abilSet y abilAdd
  type?: string; // en resist y wExtra: el tipo de daño
  dice?: string; // en wExtra: el daño adicional (1d6)
  when?: 'noArmor'; // solo cuenta sin armadura ni escudo (Brazales de defensa)
}

export const MOD_LABEL: Record<ModKey, string> = {
  ac: 'Clase de armadura', saves: 'Todas las salvaciones', speed: 'Velocidad (pies)', hp: 'PG máximos', init: 'Iniciativa',
  spellDc: 'CD de tus conjuros', spellAtk: 'Ataque de tus conjuros', abilSet: 'Característica fija', abilAdd: 'Sube una característica (máx. 30)', resist: 'Resistencia al daño',
  checks: 'Todas las pruebas de característica', wBonus: 'Bonificador al ataque y daño del arma', wExtra: 'Daño adicional del arma',
  adv: 'Ventaja en pruebas, salvaciones y ataques de conjuro de una característica',
};

export type ItemKind = 'armor' | 'weapon' | 'ring' | 'wondrous' | 'potion' | 'staff' | 'other';
export const KIND_LABEL: Record<ItemKind, string> = { armor: 'Armadura o escudo', weapon: 'Arma', ring: 'Anillo', wondrous: 'Objeto maravilloso', potion: 'Poción o consumible', staff: 'Vara, bastón o varita', other: 'Otro' };
export const RARITIES = ['común', 'poco común', 'raro', 'muy raro', 'legendario', 'artefacto', 'varía'];

/** Variantes de un objeto: cada una cambia el nombre, los efectos y a veces la rareza. */
export interface ItemPick { label: string; base: string; sel?: number; opts: { n: string; rarity?: string; mods: ItemMod[] }[] }

export interface MagicItem {
  id: string;
  n: string;
  kind: ItemKind;
  rarity: string;
  attune: boolean; // requiere sintonización
  attuned: boolean; // está sintonizado
  worn: boolean; // lo llevas puesto o empuñado
  d: string; // texto del objeto
  mods: ItemMod[];
  charges?: { max: number; per: 'lr' | 'sr' | '' }; // cargas o usos; '' = no se recargan (una poción)
  roll?: string; // lo que tira al usarlo (2d4+2): se gasta una carga
  weapon?: string; // id del arma de la hoja a la que ligan los efectos del arma (wBonus, wExtra)
  pick?: ItemPick; // objeto con variantes (Cinturón de fuerza de gigante, Anillo de resistencia): se elige cuál es al añadirlo
  book?: boolean; // viene del libro del usuario (biblioteca): su texto no sale del dispositivo
  spells?: { id: string; cost: number }[]; // conjuros que lanza el objeto: cada lanzamiento gasta `cost` cargas
  onHit?: { dice: string; type?: string; cost: number }; // daño extra al impactar que se marca en la ventana de daño del arma: gasta `cost` cargas
}

/** Objeto de la biblioteca (importado del libro del usuario): la plantilla de un objeto, sin estar puesto ni sintonizado. */
export type LibItem = Omit<MagicItem, 'worn' | 'attuned'> & { dEn?: string; es?: boolean }; // dEn: el texto original en inglés, si se ha traducido; es: ya está en español

/** Máximo de objetos sintonizados a la vez. */
export const ATTUNE_MAX = 3;

/** Clave de los usos gastados de un objeto en la hoja. */
export const itemKey = (i: Pick<MagicItem, 'id'>) => 'item.' + i.id;

/** El objeto está en vigor: puesto y, si lo pide, sintonizado. */
export const isActive = (i: MagicItem) => i.worn && (!i.attune || i.attuned);

export const attunedCount = (items: MagicItem[] | undefined) => (items || []).filter((i) => i.attune && i.attuned).length;

export interface ItemFx {
  ac: number;
  saves: number;
  speed: number;
  hp: number;
  init: number;
  spellDc: number;
  spellAtk: number;
  abilSet: Partial<Record<Abil, number>>;
  abilAdd: Partial<Record<Abil, number>>;
  resist: { type: string; why: string }[];
  checks: number;
  adv: Partial<Record<Abil, string>>; // ventaja en pruebas, salvaciones y ataques de conjuro de esa característica (con el objeto que la da)
  weapons: Record<string, { bonus: number; extra: { dmg: string; type: string }[]; why: string[] }>;
}

/** Lo que suman juntos los objetos en vigor (los bonificadores se acumulan; una característica fija toma el mayor valor). */
export function itemEffects(items: MagicItem[] | undefined, noArmor = false): ItemFx {
  const fx: ItemFx = { ac: 0, saves: 0, speed: 0, hp: 0, init: 0, spellDc: 0, spellAtk: 0, abilSet: {}, abilAdd: {}, resist: [], checks: 0, adv: {}, weapons: {} };
  for (const it of items || []) {
    if (!isActive(it)) continue;
    for (const m of it.mods) {
      if (m.when === 'noArmor' && !noArmor) continue;
      const v = Number(m.v) || 0;
      if (m.k === 'wBonus' || m.k === 'wExtra') {
        if (!it.weapon) continue;
        const w = (fx.weapons[it.weapon] ||= { bonus: 0, extra: [], why: [] });
        if (m.k === 'wBonus') w.bonus += v; else if (m.dice?.trim()) w.extra.push({ dmg: m.dice.trim(), type: m.type || '' });
        if (!w.why.includes(it.n)) w.why.push(it.n);
        continue;
      }
      if (m.k === 'adv') { if (m.abil && !fx.adv[m.abil]) fx.adv[m.abil] = it.n; continue; }
      if (m.k === 'abilSet' && m.abil) fx.abilSet[m.abil] = Math.max(fx.abilSet[m.abil] || 0, v);
      else if (m.k === 'abilAdd' && m.abil) fx.abilAdd[m.abil] = (fx.abilAdd[m.abil] || 0) + v;
      else if (m.k === 'resist') { if (m.type) fx.resist.push({ type: m.type, why: it.n }); }
      else if (m.k in fx) (fx as unknown as Record<string, number>)[m.k] += v;
    }
  }
  return fx;
}

/** Las puntuaciones con los objetos: primero las fijas (solo suben), luego los aumentos, con tope 30. */
export function itemAbilities(abil: Record<Abil, number>, fx: ItemFx): Record<Abil, number> {
  return Object.fromEntries(ABILS.map((a) => {
    let v = abil[a];
    if (fx.abilSet[a]) v = Math.max(v, fx.abilSet[a]!);
    if (fx.abilAdd[a]) v = Math.max(v, Math.min(30, v + fx.abilAdd[a]!));
    return [a, v];
  })) as Record<Abil, number>;
}

const ABIL_ES: Record<Abil, string> = { str: 'Fuerza', dex: 'Destreza', con: 'Constitución', int: 'Inteligencia', wis: 'Sabiduría', cha: 'Carisma' };
const sgn = (n: number) => (n >= 0 ? '+' : '') + n;

/** Una línea legible de un efecto («+1 a la CA», «Fuerza 19», «resistencia: fuego»). */
export function modText(m: ItemMod): string {
  const v = Number(m.v) || 0;
  switch (m.k) {
    case 'ac': return sgn(v) + ' a la CA';
    case 'saves': return sgn(v) + ' a todas las salvaciones';
    case 'speed': return sgn(v) + ' pies de velocidad';
    case 'hp': return sgn(v) + ' PG máximos';
    case 'init': return sgn(v) + ' a la iniciativa';
    case 'spellDc': return sgn(v) + ' a la CD de conjuros';
    case 'spellAtk': return sgn(v) + ' al ataque de conjuros';
    case 'abilSet': return (m.abil ? ABIL_ES[m.abil] : 'Característica') + ' ' + v;
    case 'abilAdd': return (m.abil ? ABIL_ES[m.abil] : 'Característica') + ' ' + sgn(v);
    case 'resist': return 'resistencia: ' + (m.type || '—');
    case 'checks': return sgn(v) + ' a las pruebas de característica';
    case 'wBonus': return sgn(v) + ' al ataque y al daño del arma';
    case 'adv': return 'ventaja en pruebas, salvaciones y ataques de conjuro de ' + (m.abil ? ABIL_ES[m.abil] : 'una característica');
    case 'wExtra': return '+' + (m.dice || '?') + (m.type ? ' ' + m.type : '') + ' al daño del arma';
  }
}

/** Objetos de ejemplo para empezar (se pueden editar): reglas habituales, sin texto del libro. */
export const ITEM_PRESETS: Omit<MagicItem, 'id' | 'worn' | 'attuned'>[] = [
  { n: 'Anillo de protección', kind: 'ring', rarity: 'raro', attune: true, d: '+1 a la CA y a las tiradas de salvación.', mods: [{ k: 'ac', v: 1 }, { k: 'saves', v: 1 }] },
  { n: 'Capa de protección', kind: 'wondrous', rarity: 'poco común', attune: true, d: '+1 a la CA y a las tiradas de salvación.', mods: [{ k: 'ac', v: 1 }, { k: 'saves', v: 1 }] },
  { n: 'Piedra de la buena suerte', kind: 'wondrous', rarity: 'poco común', attune: true, d: '+1 a las pruebas de característica y a las tiradas de salvación.', mods: [{ k: 'saves', v: 1 }, { k: 'checks', v: 1 }] },
  { n: 'Brazales de defensa', kind: 'wondrous', rarity: 'raro', attune: true, d: '+2 a la CA si no llevas armadura ni escudo.', mods: [{ k: 'ac', v: 2, when: 'noArmor' }] },
  { n: 'Arma +1', kind: 'weapon', rarity: 'poco común', attune: false, d: '+1 a las tiradas de ataque y daño. Elige el arma de tu hoja.', mods: [{ k: 'wBonus', v: 1 }] },
  { n: 'Espada flamígera', kind: 'weapon', rarity: 'raro', attune: true, d: '+1d6 de daño de fuego con esta arma. Elige el arma de tu hoja.', mods: [{ k: 'wExtra', dice: '1d6', type: 'fuego' }] },
  { n: 'Guanteletes de Fuerza de ogro', kind: 'wondrous', rarity: 'poco común', attune: true, d: 'Tu Fuerza pasa a ser 19 si era menor.', mods: [{ k: 'abilSet', abil: 'str', v: 19 }] },
  { n: 'Cinto de gigante de las colinas', kind: 'wondrous', rarity: 'raro', attune: true, d: 'Tu Fuerza pasa a ser 21 si era menor.', mods: [{ k: 'abilSet', abil: 'str', v: 21 }] },
  { n: 'Diadema de intelecto', kind: 'wondrous', rarity: 'poco común', attune: true, d: 'Tu Inteligencia pasa a ser 19 si era menor.', mods: [{ k: 'abilSet', abil: 'int', v: 19 }] },
  { n: 'Amuleto de salud', kind: 'wondrous', rarity: 'raro', attune: true, d: 'Tu Constitución pasa a ser 19 si era menor.', mods: [{ k: 'abilSet', abil: 'con', v: 19 }] },
  { n: 'Varita del mago de guerra +1', kind: 'staff', rarity: 'poco común', attune: true, d: '+1 a las tiradas de ataque de tus conjuros.', mods: [{ k: 'spellAtk', v: 1 }] },
  { n: 'Cetro del guardián del pacto +1', kind: 'staff', rarity: 'poco común', attune: true, d: '+1 a las tiradas de ataque y a la CD de tus conjuros.', mods: [{ k: 'spellAtk', v: 1 }, { k: 'spellDc', v: 1 }] },
  { n: 'Anillo de resistencia', kind: 'ring', rarity: 'raro', attune: true, d: 'Resistencia a un tipo de daño (elige cuál).', mods: [{ k: 'resist', type: 'fuego' }] },
  { n: 'Amuleto de sangre', kind: 'wondrous', rarity: 'raro', attune: true, d: 'Tiene 3 cargas y recupera 1d3 cargas al amanecer (aquí se recuperan las 3: ajusta a mano). Cuando hagas daño a una criatura, puedes gastar 1 carga para infligirle 2d10 de daño necrótico adicional y obligarla a una salvación de Constitución CD 15. Si falla, gana 1 nivel de Agotamiento. Se marca en la ventana de daño del arma, en la misma tirada (en un crítico se doblan los dados).', mods: [], charges: { max: 3, per: 'lr' }, onHit: { dice: '2d10', type: 'necrótico', cost: 1 } },
  { n: 'Botas de elfo', kind: 'wondrous', rarity: 'poco común', attune: false, d: 'Tus pasos no hacen ruido. Aquí no cambia números.', mods: [] },
  { n: 'Poción de curación', kind: 'potion', rarity: 'común', attune: false, d: 'Recuperas 2d4+2 puntos de golpe al beberla.', mods: [], charges: { max: 1, per: '' }, roll: '2d4+2' },
  { n: 'Poción de curación mayor', kind: 'potion', rarity: 'poco común', attune: false, d: 'Recuperas 4d4+4 puntos de golpe al beberla.', mods: [], charges: { max: 1, per: '' }, roll: '4d4+4' },
];

/** Aplica la variante elegida: el nombre con la variante, sus efectos y su rareza. */
export function applyPick<T extends Pick<MagicItem, 'n' | 'rarity' | 'mods' | 'pick'>>(it: T, sel: number): T {
  const p = it.pick;
  const o = p?.opts[sel];
  if (!p || !o) return it;
  return { ...it, n: p.base + ' (' + o.n + ')', rarity: o.rarity || it.rarity, mods: o.mods.map((m) => ({ ...m })), pick: { ...p, sel } };
}

const norm0 = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/ +/g, ' ').trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Conjuros que lanza un objeto con cargas, leídos de su texto: las filas de su tabla («Bola de fuego 3») o las varitas
 * («gastar hasta 3 cargas para lanzar bola de fuego», que cuesta 1 en su nivel base). Se buscan entre los conjuros que se conocen.
 */
export function detectItemSpells(text: string, spells: { id: string; n: string; en?: string }[], maxCost = 9): { id: string; cost: number }[] {
  const t = ' ' + norm0(text) + ' ';
  const found: { id: string; cost: number; at: number }[] = [];
  for (const sp of [...spells].sort((a, b) => b.n.length - a.n.length)) {
    for (const name of [sp.n, sp.en || ''].filter((x) => x.length > 2)) {
      const n = esc(norm0(name));
      const wand = new RegExp('(?:cargas?|charges?) (?:para|to) (?:lanzar|cast) (?:el conjuro |the spell )?' + n + '(?![a-z])').exec(t);
      // «Bola de fuego (versión de nivel 7) 7»: la aclaración del nivel entre el nombre y el coste se salta
      const row = new RegExp(' ' + n + '(?: (?:level \\d+ version|version de nivel \\d+|de nivel \\d+))? (\\d{1,2})(?![0-9a-z])').exec(t);
      const hit = wand ? { cost: 1, at: wand.index } : row ? { cost: Number(row[1]), at: row.index } : null;
      // un coste que no cabe en las cargas del objeto es un número suelto del texto
      if (hit && hit.cost >= 0 && hit.cost <= maxCost && !found.some((f) => f.id === sp.id)) found.push({ id: sp.id, ...hit });
    }
  }
  return found.sort((a, b) => a.at - b.at).map(({ id, cost }) => ({ id, cost }));
}
