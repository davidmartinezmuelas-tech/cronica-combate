import { DMG_TYPES } from '../data/constants';
import { SKILL_ABIL, type Abil, type ClassData, type PlayerData } from '../data/player';
import type { LibSubclass } from './bookImport';
import type { DiceResource } from './subclassActions';
import type { Character } from './character';
import { libCastingRule, type CastingRule } from './homebrew';
import { norm } from './util';

/**
 * Elecciones de subclase (maniobras, habilidades, opciones de un rasgo…). Aquí solo va la regla: qué subclase,
 * cuántas a cada nivel y de dónde salen las opciones. Los textos de las opciones salen del SRD o de la biblioteca
 * propia del usuario (su libro), nunca del repositorio.
 */
export interface ChoiceOption { n: string; d: string }

export type ChoiceFrom =
  | { skills: 'class' | 'any' } // habilidades: de la lista de la clase o cualquiera
  | { list: string[] } // lista fija de términos de juego (tipos de daño, terrenos…)
  | { feature: string[] } // las opciones que describe un rasgo de la subclase («**Nombre.** texto»)
  | { section: string } // un apartado de opciones del libro («Opciones de maniobras»)
  | { text: true } // texto libre
  | { invocations: true } // invocaciones sobrenaturales del brujo (SRD), con su nivel y la invocación que exigen
  | { spells: { classes: string[]; school?: string; minLevel: number; maxLevel?: number } }; // conjuros de esas listas (y escuela), hasta el nivel que puede lanzar

export interface ChoiceDef {
  id: string;
  cls: string;
  subs: string[]; // nombres de la subclase (SRD, libro en español y en inglés)
  label: string;
  at: Record<number, number>; // nivel -> cuántas en total
  rest?: 'sr' | 'lr'; // se puede cambiar tras un descanso: también se elige desde la hoja
  from: ChoiceFrom;
  res?: DiceResource; // las opciones gastan dados de este recurso y se tiran desde la hoja
  prepared?: boolean; // conjuros elegidos que siempre tiene preparados (si no, gratis en su libro de conjuros)
  grant?: boolean; // conjuros que da un rasgo (Arcano místico): no van a la lista de la clase, se lanzan sin espacio desde «Conjuros»
}

const DAMAGE = DMG_TYPES;

export const CHOICES: ChoiceDef[] = [
  { id: 'battle-master.maneuvers', cls: 'fighter', subs: ['Maestro del combate', 'Battle Master'], label: 'Maniobras', at: { 3: 3, 7: 5, 10: 7, 15: 9 }, from: { section: 'maniobras' },
    res: { key: 'Dados de supremacía', n: 'Dados de supremacía', per: 'sr', count: { 3: 4, 7: 5, 15: 6 }, die: { 3: 8, 10: 10, 18: 12 }, dc: ['str', 'dex'] } },
  { id: 'battle-master.skill', cls: 'fighter', subs: ['Maestro del combate', 'Battle Master'], label: 'Estudioso de la guerra: habilidad', at: { 3: 1 }, from: { skills: 'class' } },
  { id: 'battle-master.tool', cls: 'fighter', subs: ['Maestro del combate', 'Battle Master'], label: 'Estudioso de la guerra: herramientas de artesano', at: { 3: 1 }, from: { text: true } },
  { id: 'lore.skills', cls: 'bard', subs: ['Colegio del conocimiento', 'Colegio del Saber', 'College of Lore'], label: 'Competencias adicionales', at: { 3: 3 }, from: { skills: 'any' } },
  { id: 'beast-master.beast', cls: 'ranger', subs: ['Señor de las bestias', 'Beast Master'], label: 'Bestia primigenia', at: { 3: 1 }, from: { list: ['Bestia de tierra firme', 'Bestia de los mares', 'Bestia del cielo'] } },
  { id: 'hunter.prey', cls: 'ranger', subs: ['Cazador', 'Hunter'], label: 'Presa del cazador', at: { 3: 1 }, rest: 'sr', from: { feature: ['El cazador y la presa', 'Presa del cazador'] } },
  { id: 'hunter.tactics', cls: 'ranger', subs: ['Cazador', 'Hunter'], label: 'Tácticas defensivas', at: { 7: 1 }, rest: 'sr', from: { feature: ['Tácticas defensivas'] } },
  { id: 'wild-heart.aspect', cls: 'barbarian', subs: ['Senda del corazón salvaje', 'Path of the Wild Heart'], label: 'Aspecto de lo salvaje', at: { 6: 1 }, rest: 'lr', from: { feature: ['Aspecto de lo salvaje'] } },
  { id: 'land.terrain', cls: 'druid', subs: ['Círculo de la tierra', 'Circle of the Land'], label: 'Tipo de terreno', at: { 3: 1 }, rest: 'lr', from: { list: ['Árido', 'Polar', 'Templado', 'Tropical'] } },
  { id: 'draconic.affinity', cls: 'sorcerer', subs: ['Hechicería dracónica', 'Draconic Sorcery'], label: 'Afinidad elemental', at: { 6: 1 }, from: { list: ['ácido', 'frío', 'fuego', 'relámpago', 'veneno'] } },
  ...([['Abjurador', 'Abjurer', 'abjuracion'], ['Adivino', 'Diviner', 'adivinacion'], ['Evocador', 'Evoker', 'evocacion'], ['Ilusionista', 'Illusionist', 'ilusi']] as const).map(([es, en, school]): ChoiceDef => ({
    id: 'school.' + school, cls: 'wizard', subs: [es, en], label: 'Conjuros de tu escuela (gratis en tu libro)', at: { 3: 2, 5: 3, 7: 4, 9: 5, 11: 6, 13: 7, 15: 8, 17: 9 },
    from: { spells: { classes: ['wizard'], school, minLevel: 1 } },
  })),
  { id: 'lore.discoveries', cls: 'bard', subs: ['Colegio del conocimiento', 'Colegio del Saber', 'College of Lore'], label: 'Descubrimientos mágicos', at: { 6: 2 }, prepared: true, from: { spells: { classes: ['cleric', 'druid', 'wizard'], minLevel: 0 } } },
  ...([[6, 11], [7, 13], [8, 15], [9, 17]] as const).map(([lv, at]): ChoiceDef => ({
    id: 'warlock.arcanum' + lv, cls: 'warlock', subs: [], label: 'Arcano místico (nivel ' + lv + ')', at: { [at]: 1 }, grant: true,
    from: { spells: { classes: ['warlock'], minLevel: lv, maxLevel: lv } },
  })),
  // Maestría de conjuros (mago 18), Conjuros característicos (mago 20) e Intervención divina (clérigo 10): conjuros que se lanzan sin espacio
  { id: 'wizard.mastery1', cls: 'wizard', subs: [], label: 'Maestría de conjuros: nivel 1 (de tiempo de lanzamiento una acción)', at: { 18: 1 }, grant: true, from: { spells: { classes: ['wizard'], minLevel: 1, maxLevel: 1 } } },
  { id: 'wizard.mastery2', cls: 'wizard', subs: [], label: 'Maestría de conjuros: nivel 2 (de tiempo de lanzamiento una acción)', at: { 18: 1 }, grant: true, from: { spells: { classes: ['wizard'], minLevel: 2, maxLevel: 2 } } },
  { id: 'wizard.signature', cls: 'wizard', subs: [], label: 'Conjuros característicos (nivel 3)', at: { 20: 2 }, grant: true, from: { spells: { classes: ['wizard'], minLevel: 3, maxLevel: 3 } } },
  { id: 'cleric.intervention', cls: 'cleric', subs: [], label: 'Intervención divina (conjuro de clérigo de nivel 5 o inferior)', at: { 10: 1 }, grant: true, from: { spells: { classes: ['cleric'], minLevel: 1, maxLevel: 5 } } },
  { id: 'cleric.order', cls: 'cleric', subs: [], label: 'Orden divina', at: { 1: 1 }, from: { list: ['Protector', 'Taumaturgo'] } },
  { id: 'druid.order', cls: 'druid', subs: [], label: 'Orden primordial', at: { 1: 1 }, from: { list: ['Mago', 'Guardián'] } },
  { id: 'cleric.blessed', cls: 'cleric', subs: [], label: 'Golpes benditos', at: { 7: 1 }, from: { list: ['Golpe divino', 'Lanzamiento de conjuros potente'] } },
  { id: 'druid.fury', cls: 'druid', subs: [], label: 'Furia elemental', at: { 7: 1 }, from: { list: ['Golpe primordial', 'Lanzamiento de conjuros potente'] } },
  { id: 'warlock.invocations', cls: 'warlock', subs: [], label: 'Invocaciones arcanas', at: { 1: 1, 2: 3, 5: 5, 7: 6, 9: 7, 12: 8, 15: 9, 18: 10 }, from: { invocations: true } },
  { id: 'fiend.resistance', cls: 'warlock', subs: ['Patrón infernal', 'Fiend Patron'], label: 'Resistencia infernal', at: { 10: 1 }, rest: 'sr', from: { list: DAMAGE.filter((t) => t !== 'fuerza') } },
];

/** Cuántas opciones lleva a su nivel (0 si aún no tiene la elección). */
export function choiceCount(def: ChoiceDef, level: number): number {
  let n = 0;
  for (const [lv, v] of Object.entries(def.at)) if (parseInt(lv, 10) <= level) n = v;
  return n;
}

/** Elecciones que tiene el personaje con su clase, subclase y nivel. */
export function activeChoices(c: Pick<Character, 'classId' | 'subclass' | 'level'>): ChoiceDef[] {
  const sub = norm(c.subclass || '');
  // `subs` vacío: elección de la clase (Golpes benditos, Furia elemental)
  return CHOICES.filter((d) => d.cls === c.classId && (!d.subs.length || (sub && d.subs.some((s) => norm(s) === sub))) && choiceCount(d, c.level) > 0);
}

/** Nivel en que la clase pide elegir subclase: el de la del SRD o el que puso quien escribió la clase propia. */
export const subLvOf = (cls: ClassData | undefined): number | null => cls?.sub?.lv ?? cls?.subLv ?? null;

/** Rasgos y apartados de la subclase elegida: la del SRD o la de la biblioteca propia. */
export interface SubclassText { f: { n: string; d: string }[]; x: { n: string; d: string }[] }
export function subclassText(c: Pick<Character, 'classId' | 'subclass'>, cls: ClassData | undefined, libSubs: LibSubclass[]): SubclassText | null {
  if (cls?.sub && norm(c.subclass) === norm(cls.sub.n)) return { f: cls.sub.f, x: [] };
  const lib = libSubs.find((s) => s.cls === c.classId && norm(s.n) === norm(c.subclass));
  return lib ? { f: lib.f, x: lib.x || [] } : null;
}

/** Armaduras con las que da competencia la subclase en sus rasgos («Ganas competencia con armadura pesada»): solo informativo. */
export function subclassArmor(text: SubclassText | null): ('lgt' | 'med' | 'hvy' | 'shl')[] {
  const out = new Set<'lgt' | 'med' | 'hvy' | 'shl'>();
  for (const f of text?.f || []) {
    for (const m of norm(f.d).matchAll(/competencia[^.]{0,40}\barmaduras? (pesadas?|intermedias?|medias?|ligeras?)/g)) out.add(m[1].startsWith('pes') ? 'hvy' : m[1].startsWith('lig') ? 'lgt' : 'med');
  }
  return [...out];
}

/**
 * Opciones con nombre de un texto: párrafos que empiezan por «**Nombre.**» (SRD) o «Nombre. » (libro). Un párrafo que
 * no empieza así continúa la opción anterior. Si el texto avisa de que van en orden alfabético, un párrafo que lo
 * rompe (una frase corta como «Tira el dado.») también es continuación.
 */
export function optionItems(text: string): ChoiceOption[] {
  const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const alpha = /orden alfab[ée]tico/i.test(text);
  const cands = paras.map((p) => {
    const m = /^\*\*(.+?)\.?\*\*\.?\s*([\s\S]*)$/.exec(p) || /^([A-ZÁÉÍÓÚÑ][^.\n]{1,40})\.\s+([\s\S]+)$/.exec(p);
    return m ? { n: m[1].replace(/\.$/, '').trim(), d: m[2].trim() } : null;
  });
  if (alpha) {
    const names = cands.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
    names.forEach((i, k) => {
      const prev = names[k - 1], next = names[k + 1];
      const cmp = (a: number, b: number) => norm(cands[a]!.n).localeCompare(norm(cands[b]!.n), 'es');
      // fuera de orden con la siguiente mientras la anterior y la siguiente sí van en orden: no es una opción
      if (next != null && cmp(i, next) > 0 && (prev == null || cmp(prev, next) <= 0)) cands[i] = null;
    });
  }
  const out: ChoiceOption[] = [];
  paras.forEach((p, i) => {
    const c = cands[i];
    if (c) out.push({ ...c });
    else if (out.length) out[out.length - 1].d += '\n\n' + p;
  });
  return out;
}

/** Opciones entre las que se elige. */
export function choiceOptions(def: ChoiceDef, src: SubclassText | null, data: PlayerData | null, cls: ClassData | undefined): ChoiceOption[] {
  const f = def.from;
  if ('list' in f) return f.list.map((n) => ({ n, d: '' }));
  if ('invocations' in f) return (data?.invocations || []).map((i) => ({ n: i.n, d: (i.lv > 1 || i.req || i.need ? 'Requisito: brujo de nivel ' + i.lv + (i.req ? ', ' + i.req : '') + (i.need && !i.req ? ', invocación ' + i.need : '') + '. ' : '') + i.d.replace(/^Requisito:[^\n]*\n+/, '') }));
  if ('skills' in f) {
    const keys = f.skills === 'class' && cls && !cls.skills.pool.includes('*') ? cls.skills.pool : Object.keys(data?.skills || {});
    return keys.map((k) => ({ n: k, d: data?.skills[k] || k })).sort((a, b) => a.d.localeCompare(b.d, 'es'));
  }
  if ('feature' in f) {
    const ft = src?.f.find((x) => f.feature.some((n) => norm(x.n) === norm(n)));
    return ft ? optionItems(ft.d) : [];
  }
  if ('section' in f) {
    const sec = src?.x.find((x) => norm(x.n).includes(norm(f.section)));
    return sec ? optionItems(sec.d) : [];
  }
  return [];
}

/**
 * Invocaciones que puede elegir a su nivel de brujo: las de su nivel o menos y, si exigen otra invocación (Hoja
 * sedienta exige Pacto de la hoja), solo si ya la tiene. Las ya elegidas se quedan aunque dejen de cumplirse.
 */
export function invocationOptions(options: ChoiceOption[], data: PlayerData | null, level: number, picked: string[]): ChoiceOption[] {
  const byName = new Map((data?.invocations || []).map((i) => [i.n, i]));
  return options.filter((o) => {
    if (picked.some((p) => invBase(p) === o.n)) return true;
    const i = byName.get(o.n);
    return !!i && i.lv <= level && (!i.need || picked.some((p) => norm(invBase(p)) === norm(i.need!)));
  });
}

/** Invocaciones elegidas por el brujo (a su nivel de brujo). */
export const invocationsOf = (c: Pick<Character, 'choices'>) => c.choices?.['warlock.invocations'] || [];
/**
 * Las invocaciones repetibles se eligen más de una vez y cada vez lleva su opción: «Lecciones de los Primeros: Alerta»
 * (una dote de origen distinta) o «Ráfaga agónica: Descarga sobrenatural» (un truco de brujo distinto). `invBase` es el nombre.
 */
export const invBase = (x: string) => x.split(': ')[0];
/** Qué se elige en cada repetición de una invocación repetible. */
export const REPEAT_KIND: Record<string, 'feat' | 'cantrip'> = { 'lecciones de los primeros': 'feat', 'rafaga agonica': 'cantrip', 'rafaga repelente': 'cantrip', 'lanza arcana': 'cantrip' };
export const repeatKind = (name: string) => REPEAT_KIND[norm(invBase(name))] || null;
export const hasInvocation = (c: Pick<Character, 'choices'>, name: string) => invocationsOf(c).some((x) => norm(invBase(x)) === norm(name));
/** La opción de cada vez que se eligió una invocación repetible (vacía si aún no la ha elegido). */
export const invocationParams = (c: Pick<Character, 'choices'>, name: string) => invocationsOf(c).filter((x) => norm(invBase(x)) === norm(name)).map((x) => x.slice(invBase(x).length + 2));
/** ¿La invocación vale para este truco? Con opciones elegidas, solo para esos trucos; sin elegir ninguna (hojas antiguas), para todos. */
export function invocationCovers(c: Pick<Character, 'choices'>, name: string, spellName: string): boolean {
  const ps = invocationParams(c, name);
  if (!ps.length) return false;
  if (ps.every((p) => !p)) return true;
  return ps.some((p) => p && norm(p) === norm(spellName));
}
/** Dotes de origen que dan las Lecciones de los Primeros. */
export const grantedFeats = (c: Pick<Character, 'choices'>): string[] => invocationParams(c, 'Lecciones de los Primeros').filter(Boolean);

/** Nivel de conjuro más alto que puede lanzar un lanzador completo de ese nivel. */
export const fullCasterMaxSpell = (level: number) => Math.min(9, Math.ceil(Math.max(1, level) / 2));

/** Conjuros entre los que se elige: de esas listas de clase (SRD y biblioteca), escuela y nivel que puede lanzar. */
export function spellOptions(from: { classes: string[]; school?: string; minLevel: number; maxLevel?: number }, level: number, data: PlayerData | null, spells: { id: string; n: string; l?: number; esc?: string; classes?: string[] }[]): ChoiceOption[] {
  const ids = new Set(from.classes.flatMap((k) => data?.classes.find((x) => x.id === k)?.spells || []));
  const max = fullCasterMaxSpell(level);
  return spells
    .filter((s) => (ids.has(s.id) || s.classes?.some((k) => from.classes.includes(k))) && (s.l || 0) >= from.minLevel && (s.l || 0) <= Math.min(max, from.maxLevel ?? 9) && (!from.school || norm(s.esc || '').startsWith(from.school)))
    .sort((a, b) => (a.l || 0) - (b.l || 0) || a.n.localeCompare(b.n, 'es'))
    .map((s) => ({ n: s.id, d: s.n + (s.l ? ' (' + s.l + ')' : ' (truco)') }));
}

/**
 * Subclases que lanzan conjuros aunque su clase no los lance (Caballero arcano, Embaucador arcano…). Cada una sigue una
 * regla («CastingRule»: avance de espacios, característica, lista de conjuros y tablas de trucos y preparados). Las del
 * manual vienen aquí; las de la biblioteca (propias o importadas) la llevan en su propio dato.
 */
const THIRD_PREPARED = { 3: 3, 4: 4, 7: 5, 8: 6, 10: 7, 11: 8, 13: 9, 14: 10, 16: 11, 19: 12, 20: 13 };
const BUILTIN_CASTING: { cls: string; subs: string[]; rule: CastingRule }[] = [
  { cls: 'fighter', subs: ['Caballero arcano', 'Eldritch Knight'], rule: { progression: 'third', abil: 'int', list: 'wizard', cantrips: { 3: 2, 10: 3 }, prepared: THIRD_PREPARED } },
  { cls: 'rogue', subs: ['Embaucador arcano', 'Arcane Trickster'], rule: { progression: 'third', abil: 'int', list: 'wizard', cantrips: { 3: 3, 10: 4 }, prepared: THIRD_PREPARED } },
];

/** La regla de lanzamiento de una subclase (la de la biblioteca manda sobre la del manual). */
export const castingRuleOf = (cls: string, sub: string): CastingRule | undefined =>
  libCastingRule(cls, sub) || BUILTIN_CASTING.find((x) => x.cls === cls && x.subs.some((s) => norm(s) === norm(sub)))?.rule;

export function subclassCaster(c: Pick<Character, 'classId' | 'subclass' | 'level'>): { abil: Abil; list: string; progression: CastingRule['progression']; cantrips: number; prepared: number } | null {
  const rule = c.subclass ? castingRuleOf(c.classId, c.subclass) : undefined;
  if (!rule || c.level < (rule.from ?? 3)) return null;
  const at = (t: Record<number, number>) => Object.entries(t).reduce((v, [lv, n]) => (parseInt(lv, 10) <= c.level ? n : v), 0);
  return { abil: rule.abil, list: rule.list, progression: rule.progression, cantrips: at(rule.cantrips), prepared: at(rule.prepared) };
}

/** Habilidades con competencia que dan las elecciones de su subclase (claves de habilidad). */
export function choiceSkills(c: Character): string[] {
  return [...activeChoices(c).filter((d) => 'skills' in d.from).flatMap((d) => (c.choices?.[d.id] || []).slice(0, choiceCount(d, c.level))), ...skilledSkills(c)];
}

/**
 * Orden divina (clérigo) y orden primordial (druida), de nivel 1 (2024). Protector y Guardián: armas marciales y
 * entrenamiento con armadura pesada o intermedia. Taumaturgo y Mago: un truco más de la lista de la clase y, en
 * Arcanos y Religión (o Naturaleza), un bonificador igual a Sabiduría (mínimo +1).
 */
export interface OrderFx { martial: boolean; armor: ('med' | 'hvy')[]; cantrip: Record<string, number>; skills: string[]; notes: string[] }
export function orderFx(c: Pick<Character, 'choices'>, has: (cls: string) => boolean): OrderFx {
  const out: OrderFx = { martial: false, armor: [], cantrip: {}, skills: [], notes: [] };
  const pick = (cls: 'cleric' | 'druid') => (has(cls) ? norm(c.choices?.[cls + '.order']?.[0]) : '');
  const cl = pick('cleric'), dr = pick('druid');
  if (cl === 'protector') { out.martial = true; out.armor.push('hvy'); out.notes.push('Orden divina (Protector)'); }
  if (cl === 'taumaturgo') { out.cantrip.cleric = 1; out.skills.push('arc', 'rel'); out.notes.push('Orden divina (Taumaturgo)'); }
  if (dr === 'guardian') { out.martial = true; out.armor.push('med'); out.notes.push('Orden primordial (Guardián)'); }
  if (dr === 'mago') { out.cantrip.druid = 1; out.skills.push('arc', 'nat'); out.notes.push('Orden primordial (Mago)'); }
  return out;
}

/** Elecciones de la dote Hábil (repetible): hasta tres habilidades o herramientas cada vez; las claves de habilidad dan competencia. */
export const SKILLED_KEY = 'feat.skilled';
export const skilledPicks = (c: Pick<Character, 'choices'>): string[] => Object.entries(c.choices || {}).filter(([k]) => k === SKILLED_KEY || k.startsWith(SKILLED_KEY + '.')).flatMap(([, v]) => v.slice(0, 3).filter(Boolean));
export const skilledSkills = (c: Pick<Character, 'choices'>): string[] => skilledPicks(c).filter((k) => k in SKILL_ABIL);

/** Nivel de clase con el que se tiene un conjuro de subclase de cierto nivel (2024): lanzadores completos y de pacto 3/5/7/9, semilanzadores 3/5/9/13/17. */
export const subclassSpellLevel = (spellLevel: number, caster: ClassData['caster'] | undefined) =>
  caster === 'half' ? (spellLevel <= 1 ? 3 : 4 * spellLevel - 3) : spellLevel <= 2 ? 3 : 2 * spellLevel - 1;

const words = (t: string) => ' ' + norm(t).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';

/**
 * Conjuros siempre preparados de la subclase (patrón, dominio, juramento, círculo…), sacados de la tabla de su rasgo
 * «Conjuros del …». Los nombres se buscan entre los conjuros conocidos (SRD y biblioteca) y el nivel al que se
 * obtienen sale del nivel del conjuro, porque el OCR estropea a menudo los números de la tabla. En el Círculo de la
 * tierra solo cuenta la tabla del terreno elegido.
 */
export function subclassSpells(c: Pick<Character, 'classId' | 'subclass' | 'level' | 'choices'>, cls: ClassData | undefined, src: SubclassText | null, spells: { id: string; n: string; l?: number }[]): { id: string; at: number }[] {
  // clase propia: los conjuros que dejan preparados sus rasgos, desde su nivel
  const fromClass = (cls?.f || []).filter((f) => f.sp?.length && f.lv <= c.level).flatMap((f) => (f.sp || []).map((x) => { const [id, at] = x.split('|'); return { id, at: at ? parseInt(at, 10) : f.lv }; })).filter((o) => o.at <= c.level);
  return [...fromClass, ...subSpells(c, cls, src, spells)];
}

function subSpells(c: Pick<Character, 'classId' | 'subclass' | 'level' | 'choices'>, cls: ClassData | undefined, src: SubclassText | null, spells: { id: string; n: string; l?: number }[]): { id: string; at: number }[] {
  // subclase propia: los conjuros elegidos en cada rasgo, desde su nivel
  const picked = (src?.f || []) as { lv?: number; sp?: string[] }[];
  // («id|nivel»: con su nivel propio, como los que vienen ya calculados de la sala)
  if (picked.some((f) => f.sp?.length)) return picked.flatMap((f) => (f.sp || []).map((x) => { const [id, at] = x.split('|'); return { id, at: at ? parseInt(at, 10) : f.lv || 1 }; })).filter((o) => o.at <= c.level);
  const ft = src?.f.find((f) => norm(f.n).startsWith('conjuros') && /preparad/i.test(f.d));
  if (!ft) return [];
  // la tabla empieza en «Nivel de brujo…» (o en el primer terreno) y acaba donde vuelve la prosa («También…»)
  const terrains = [...ft.d.matchAll(/terreno (árido|arido|polar|templado|tropical)/gi)];
  const head = terrains.length > 1 ? terrains[0].index! : ft.d.search(/Nivel de (b|c|d|e|h|p|m)\p{L}+/u);
  let text = head >= 0 ? ft.d.slice(head) : ft.d;
  const prose = text.search(/ (También|Además) /);
  if (prose > 0) text = text.slice(0, prose);
  // la tabla no lleva frases: donde empieza una («… Creación. Al llegar al nivel 6, repara tu escudo…») acaba, para que una
  // palabra de la prosa («escudo», «luz») no cuente como conjuro de la subclase
  if (head >= 0 && terrains.length <= 1) { const sentence = text.search(/[.!?]\s+\p{Lu}/u); if (sentence > 0) text = text.slice(0, sentence + 1); }
  if (terrains.length > 1) {
    const pick = norm(c.choices?.['land.terrain']?.[0] || '');
    const i = terrains.findIndex((m) => norm(m[1]) === pick);
    if (i < 0) return [];
    text = ft.d.slice(terrains[i].index, terrains[i + 1]?.index ?? ft.d.length);
  }
  let t = words(text);
  const out: { id: string; at: number }[] = [];
  // los nombres largos primero, y se quitan del texto (así «luz» no sale de «luz del día»)
  for (const s of [...spells].sort((a, b) => b.n.length - a.n.length)) {
    const k = words(s.n);
    if (k.length < 5 || !t.includes(k)) continue;
    t = t.split(k).join(' # ');
    if (!out.some((o) => o.id === s.id)) out.push({ id: s.id, at: subclassSpellLevel(s.l || 0, cls?.caster) });
  }
  // el libro a veces junta o cambia palabras («Muro defuego», «libertad del movimiento»): segunda pasada sin espacios
  const squash = (x: string) => x.replace(/\s+/g, '').replace(/del/g, 'de');
  let q = squash(t);
  for (const s of [...spells].sort((a, b) => b.n.length - a.n.length)) {
    const k = squash(words(s.n));
    if (k.length < 8 || out.some((o) => o.id === s.id) || !q.includes(k)) continue;
    q = q.split(k).join('#');
    out.push({ id: s.id, at: subclassSpellLevel(s.l || 0, cls?.caster) });
  }
  return out.filter((o) => o.at <= c.level);
}

const SRD_CLASSES = ['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard'];

/**
 * Cuándo puede cambiar sus conjuros cada clase (texto del SRD 2024): trucos, uno al subir de nivel (o tras un descanso
 * largo el mago); conjuros, uno al subir de nivel (bardo, hechicero, brujo), todos tras un descanso largo (clérigo,
 * druida, mago) o uno tras un descanso largo (paladín, explorador).
 */
export function spellSwapRules(classId: string, caster?: ClassData['caster']): { cantrip: 'level' | 'rest' | null; spells: { when: 'level' | 'rest'; all: boolean } | null } {
  // clase que no es del manual: cambia uno al subir de nivel si lanza conjuros
  if (caster && caster !== 'none' && !SRD_CLASSES.includes(classId)) return { cantrip: 'level', spells: { when: 'level', all: false } };
  const cantrip = ['bard', 'cleric', 'druid', 'sorcerer', 'warlock'].includes(classId) ? 'level' : classId === 'wizard' ? 'rest' : null;
  const spells = ['bard', 'sorcerer', 'warlock'].includes(classId) ? { when: 'level' as const, all: false }
    : ['cleric', 'druid', 'wizard'].includes(classId) ? { when: 'rest' as const, all: true }
      : ['paladin', 'ranger'].includes(classId) ? { when: 'rest' as const, all: false } : null;
  return { cantrip, spells };
}
