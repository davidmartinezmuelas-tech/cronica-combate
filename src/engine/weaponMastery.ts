import type { PlayerData, WeaponData } from '../data/player';
import { classLevel, type CharWeapon, type Character } from './character';
import { norm } from './util';

/**
 * Maestría con armas (reglas 2024): bárbaro, guerrero, paladín, explorador y pícaro eligen con qué tipos de arma usan
 * su propiedad de maestría (Derribar, Rozar…). Se cambia una elección tras un descanso largo.
 */
export const MASTERY_KEY = 'weapon.mastery';

/** Armas con maestría por nivel de clase: [nivel, cuántas]. El bárbaro solo elige armas cuerpo a cuerpo. */
const TABLES: Record<string, { at: [number, number][]; melee?: boolean }> = {
  barbarian: { at: [[1, 2], [4, 3], [10, 4]], melee: true },
  fighter: { at: [[1, 3], [4, 4], [10, 5], [16, 6]] },
  paladin: { at: [[1, 2]] },
  ranger: { at: [[1, 2]] },
  rogue: { at: [[1, 2]] },
};

const countAt = (id: string, level: number) => (TABLES[id]?.at || []).reduce((n, [lv, k]) => (level >= lv ? k : n), 0);

/** Cuántas armas con maestría tiene el personaje (con varias clases con el rasgo, la mayor). */
export function masteryCount(c: Character): number {
  return Math.max(0, ...Object.keys(TABLES).map((id) => countAt(id, classLevel(c, id))));
}

/** Tipos de arma entre los que puede elegir (todos con propiedad de maestría; solo cuerpo a cuerpo si su única clase con el rasgo es bárbaro). */
export function masteryChoices(c: Character, data: PlayerData | null): WeaponData[] {
  const ids = Object.keys(TABLES).filter((id) => countAt(id, classLevel(c, id)) > 0);
  if (!ids.length) return [];
  const meleeOnly = ids.every((id) => TABLES[id].melee);
  return (data?.weapons || []).filter((w) => w.mastery && (!meleeOnly || w.kind === 'melee')).sort((a, b) => a.n.localeCompare(b.n, 'es'));
}

/** Las armas con maestría elegidas (como mucho las que le tocan). */
export const chosenMastery = (c: Character): string[] => (c.choices?.[MASTERY_KEY] || []).slice(0, masteryCount(c));

/** Tipo de arma del SRD de un arma de la hoja: por su nombre, o el más largo con el que empieza («Espada larga +1»). */
export function weaponKindOf(name: string, data: PlayerData | null): WeaponData | undefined {
  const n = norm(name);
  return (data?.weapons || []).filter((w) => n === norm(w.n) || n.startsWith(norm(w.n) + ' ')).sort((a, b) => b.n.length - a.n.length)[0];
}

/** La propiedad de maestría del arma si el personaje tiene elegido ese tipo de arma; si no, ''. */
export function masteryOf(c: Character, w: Pick<CharWeapon, 'name'>, data: PlayerData | null): string {
  const k = weaponKindOf(w.name, data);
  return k && chosenMastery(c).includes(k.n) ? k.mastery : '';
}
