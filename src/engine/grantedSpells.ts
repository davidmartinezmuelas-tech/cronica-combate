import type { Abil } from '../data/player';
import { classLevel, type Character } from './character';
import { instKey, miCount } from './repeatFeats';
import { grantedFeats, hasInvocation } from './subclassChoices';
import { isActive, itemKey } from './magicItems';
import { norm } from './util';

/**
 * Conjuros que dan los rasgos sin ser de la clase (reglas 2024 del SRD): invocaciones del brujo, el linaje o legado de
 * la especie y la dote Iniciado en la magia. Se lanzan sin gastar espacio: a voluntad o una vez por descanso largo.
 */
export type GrantHow = 'will' | 'lr' | 'pb' | 'ritual' | 'charges';
export interface Grant {
  en: string; // conjuro (nombre en inglés del SRD)
  src: string; // de dónde sale (para la etiqueta)
  how: GrantHow | 'known'; // known: truco o conjuro que se conoce (sin uso gratis aparte)
  abil?: Abil; // característica para lanzarlo (si no es la de la clase)
  self?: boolean; // solo sobre ti
  max?: boolean; // Vigor infernal: los PG temporales al máximo, sin tirar
  charge?: { key: string; cost: number; max: number }; // objeto mágico: cada lanzamiento gasta `cost` de sus cargas
  noFx?: boolean; // su efecto ya está en la hoja (Armadura de sombras)
  sr?: boolean; // 'lr' que también se recupera en descanso corto (Conjuros característicos)
  also?: string; // al lanzarlo sin espacio, gasta también un uso de este rasgo de la hoja (Arcano místico)
}

const INVOCATIONS: [string, Omit<Grant, 'src'>][] = [
  ['Armadura de sombras', { en: 'Mage Armor', how: 'will', self: true, noFx: true }],
  ['Máscara de muchas caras', { en: 'Disguise Self', how: 'will' }],
  ['Salto de otro mundo', { en: 'Jump', how: 'will', self: true }],
  ['Vigor infernal', { en: 'False Life', how: 'will', self: true, max: true }],
  ['Visiones brumosas', { en: 'Silent Image', how: 'will' }],
  ['Pacto de la cadena', { en: 'Find Familiar', how: 'will' }],
  ['Don de las profundidades', { en: 'Water Breathing', how: 'lr' }],
  ['Maestro de las formas infinitas', { en: 'Alter Self', how: 'will' }],
  ['Paso ascendente', { en: 'Levitate', how: 'will', self: true }],
  ['Uno con las sombras', { en: 'Invisibility', how: 'will', self: true }],
  ['Susurros de la tumba', { en: 'Speak with Dead', how: 'will' }],
  ['Visiones de reinos lejanos', { en: 'Arcane Eye', how: 'will' }],
];

/** Linaje o legado de la especie: truco desde el nivel 1 y conjuros a nivel 3 y 5 (una vez por descanso largo). */
const SPECIES: Record<string, { n: string; at: [number, string, GrantHow | 'known'][] }> = {
  'elf-drow': { n: 'Linaje drow', at: [[1, 'Dancing Lights', 'known'], [3, 'Faerie Fire', 'lr'], [5, 'Darkness', 'lr']] },
  'elf-high': { n: 'Linaje alto elfo', at: [[1, 'Prestidigitation', 'known'], [3, 'Detect Magic', 'lr'], [5, 'Misty Step', 'lr']] },
  'elf-wood': { n: 'Linaje elfo silvano', at: [[1, 'Druidcraft', 'known'], [3, 'Longstrider', 'lr'], [5, 'Pass without Trace', 'lr']] },
  'gnome-forest': { n: 'Linaje gnomo del bosque', at: [[1, 'Minor Illusion', 'known'], [1, 'Speak with Animals', 'pb']] },
  'gnome-rock': { n: 'Linaje gnomo de las rocas', at: [[1, 'Mending', 'known'], [1, 'Prestidigitation', 'known']] },
  'tiefling-abyssal': { n: 'Legado abisal', at: [[1, 'Thaumaturgy', 'known'], [1, 'Poison Spray', 'known'], [3, 'Ray of Sickness', 'lr'], [5, 'Hold Person', 'lr']] },
  'tiefling-chthonic': { n: 'Legado ctónico', at: [[1, 'Thaumaturgy', 'known'], [1, 'Chill Touch', 'known'], [3, 'False Life', 'lr'], [5, 'Ray of Enfeeblement', 'lr']] },
  'tiefling-infernal': { n: 'Legado infernal', at: [[1, 'Thaumaturgy', 'known'], [1, 'Fire Bolt', 'known'], [3, 'Hellish Rebuke', 'lr'], [5, 'Darkness', 'lr']] },
};

/** ¿La especie da conjuros? (elfo, gnomo, tiflin: con ellos se elige la característica para lanzarlos) */
export const speciesHasSpells = (id: string) => !!SPECIES[id];
export const SPECIES_ABIL_KEY = 'species.abil';

/** Clase de la lista de Iniciado en la magia que fija el trasfondo (Acólito: clérigo; Sabio: mago). */
export const MI_FROM_BACKGROUND: Record<string, string> = { acolyte: 'cleric', sage: 'wizard' };
export const MI_KEY = 'feat.magic-initiate'; // elección: [clase de la lista, característica, truco, truco, conjuro de nivel 1]
export const TOME_KEY = 'warlock.tome'; // Pacto del tomo: [truco, truco, truco, ritual, ritual]

/**
 * Dotes que dan conjuros (reglas 2024): los fijos y los que se eligen (de nivel 1 de ciertas escuelas, o rituales).
 * Se guarda en `choices[key]`: [característica, ...ids elegidos]. Una vez por descanso largo sin espacio y, si tiene,
 * también con espacios; los rituales, como ritual.
 */
export const FEAT_GRANTS: { key: string; names: string[]; fixed: [string, GrantHow | 'known'][]; pick?: { lv: number; schools?: string[]; ritual?: boolean; count: number | 'pb'; how: GrantHow; label: string } }[] = [
  { key: 'feat.fey', names: ['Tocado por las hadas', 'Tocado por los feéricos', 'Toque feérico', 'Fey Touched'], fixed: [['Misty Step', 'lr']], pick: { lv: 1, schools: ['Adivinación', 'Encantamiento'], count: 1, how: 'lr', label: 'Conjuro de nivel 1 de Adivinación o Encantamiento' } },
  { key: 'feat.shadow', names: ['Tocado por las sombras', 'Toque sombrío', 'Shadow Touched'], fixed: [['Invisibility', 'lr']], pick: { lv: 1, schools: ['Ilusión', 'Nigromancia'], count: 1, how: 'lr', label: 'Conjuro de nivel 1 de Ilusión o Nigromancia' } },
  { key: 'feat.telekinetic', names: ['Telequinético', 'Telekinetic'], fixed: [['Mage Hand', 'known']] },
  { key: 'feat.telepathic', names: ['Telépata', 'Telepathic'], fixed: [['Detect Thoughts', 'lr']] },
  { key: 'feat.ritual', names: ['Lanzador de rituales', 'Ritual Caster'], fixed: [], pick: { lv: 1, ritual: true, count: 'pb', how: 'ritual', label: 'Ritual de nivel 1' } },
];
/** Las dotes que dan conjuros que tiene (por su nombre, también si es un rasgo propio con ese nombre). */
export function featGrantsOf(c: Pick<Character, 'feats' | 'customFeats' | 'choices'>) {
  const have = [...c.feats, ...grantedFeats(c), ...c.customFeats.map((f) => f.n)];
  return FEAT_GRANTS.flatMap((g) => { const n = have.find((f) => g.names.some((x) => norm(x) === norm(f))); return n ? [{ ...g, feat: n }] : []; });
}

export const hasMagicInitiate = (c: Pick<Character, 'feats' | 'choices'>) => [...c.feats, ...grantedFeats(c)].some((f) => /^iniciado en la magia|^magic initiate/i.test(f));

/** Los conjuros que dan los rasgos de este personaje (con el id del conjuro en la lista). */
export function grantedSpells(c: Character, list: { id: string; en?: string }[], mods: Record<Abil, number>): (Grant & { id: string; key: string })[] {
  const out: Grant[] = [];
  if (classLevel(c, 'warlock')) for (const [n, g] of INVOCATIONS) if (hasInvocation(c, n)) out.push({ ...g, src: n, abil: 'cha' });
  // Arcano místico (brujo 11, 13, 15 y 17): un conjuro de nivel 6, 7, 8 y 9 que se lanza una vez por descanso largo sin espacio
  if (classLevel(c, 'warlock')) for (const lv of [6, 7, 8, 9]) { const id = c.choices?.['warlock.arcanum' + lv]?.[0]; if (id) out.push({ en: '#' + id, how: 'lr', src: 'Arcano místico', abil: 'cha', also: 'Arcano místico' }); }
  // Maestría de conjuros (mago 18): uno de nivel 1 y otro de nivel 2 a voluntad, en su nivel más bajo
  if (classLevel(c, 'wizard') >= 18) for (const k of ['wizard.mastery1', 'wizard.mastery2']) { const id = c.choices?.[k]?.[0]; if (id) out.push({ en: '#' + id, how: 'will', src: 'Maestría de conjuros', abil: 'int' }); }
  // Conjuros característicos (mago 20): dos de nivel 3, una vez cada uno por descanso corto o largo
  if (classLevel(c, 'wizard') >= 20) for (const id of (c.choices?.['wizard.signature'] || []).slice(0, 2)) if (id) out.push({ en: '#' + id, how: 'lr', sr: true, src: 'Conjuros característicos', abil: 'int', also: 'Conjuros característicos' });
  // Intervención divina (clérigo 10): un conjuro de clérigo de nivel 5 o inferior, sin espacio
  if (classLevel(c, 'cleric') >= 10) { const id = c.choices?.['cleric.intervention']?.[0]; if (id) out.push({ en: '#' + id, how: 'lr', src: 'Intervención divina', abil: 'wis', also: 'Intervención divina' }); }
  // Pacto del tomo: tres trucos y dos rituales de nivel 1 de cualquier clase, que cuentan como de brujo (Carisma)
  const tome = c.choices?.[TOME_KEY];
  if (classLevel(c, 'warlock') && hasInvocation(c, 'Pacto del tomo') && tome?.length) {
    tome.slice(0, 3).filter(Boolean).forEach((id) => out.push({ en: '#' + id, how: 'known', src: 'Pacto del tomo', abil: 'cha' }));
    tome.slice(3, 5).filter(Boolean).forEach((id) => out.push({ en: '#' + id, how: 'ritual', src: 'Pacto del tomo', abil: 'cha' }));
  }
  const sp = SPECIES[c.speciesId];
  if (sp) {
    // característica de lanzamiento: la elegida al escoger la especie; si no, la mejor entre Inteligencia, Sabiduría y Carisma
    const chosen = c.choices?.[SPECIES_ABIL_KEY]?.[0];
    const abil = (['int', 'wis', 'cha'].includes(chosen || '') ? chosen : (['int', 'wis', 'cha'] as Abil[]).reduce((a, b) => (mods[b] > mods[a] ? b : a), 'int')) as Abil;
    for (const [lv, en, how] of sp.at) if (c.level >= lv) out.push({ en, how, src: sp.n, abil });
  }
  // Iniciado en la magia es repetible (con otra lista cada vez): cada repetición con sus elecciones
  for (let i = 0; i < miCount(c); i++) {
    const mi = c.choices?.[instKey(MI_KEY, i)];
    if (!mi?.length) continue;
    const abil = (['int', 'wis', 'cha'].includes(mi[1]) ? mi[1] : 'int') as Abil;
    mi.slice(2, 4).filter(Boolean).forEach((id) => out.push({ en: '#' + id, how: 'known', src: 'Iniciado en la magia', abil }));
    if (mi[4]) out.push({ en: '#' + mi[4], how: 'lr', src: 'Iniciado en la magia', abil });
  }
  // dotes que dan conjuros: los fijos y los elegidos, con la característica elegida (o la mejor)
  for (const g of featGrantsOf(c)) {
    const ch = c.choices?.[g.key] || [];
    const abil = (['int', 'wis', 'cha'].includes(ch[0]) ? ch[0] : (['int', 'wis', 'cha'] as Abil[]).reduce((a, b) => (mods[b] > mods[a] ? b : a), 'int')) as Abil;
    for (const [en, how] of g.fixed) out.push({ en, how, src: g.feat, abil });
    if (g.pick) ch.slice(1).filter(Boolean).forEach((id) => out.push({ en: '#' + id, how: g.pick!.how, src: g.feat, abil }));
  }
  // objetos mágicos en vigor que lanzan conjuros con sus cargas
  for (const it of c.magicItems || []) if (isActive(it) && it.charges) for (const sp of it.spells || []) out.push(sp.cost === 0 ? { en: '#' + sp.id, how: 'will', src: it.n } : { en: '#' + sp.id, how: 'charges', src: it.n, charge: { key: itemKey(it), cost: Math.max(1, sp.cost || 1), max: it.charges.max } });
  // «#id»: elegidos por id (Iniciado en la magia); el resto, por su nombre en inglés
  return out.flatMap((g) => {
    const s = g.en.startsWith('#') ? list.find((x) => x.id === g.en.slice(1)) : list.find((x) => x.en === g.en);
    return s ? [{ ...g, id: s.id, key: 'conjuro: ' + g.src + ' · ' + s.id }] : [];
  });
}
