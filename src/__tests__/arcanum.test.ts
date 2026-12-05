import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PlayerData } from '../data/player';
import { blankCharacter, derive, type Character } from '../engine/character';
import { grantedSpells } from '../engine/grantedSpells';
import { activeChoices, spellOptions } from '../engine/subclassChoices';
import { choiceSpells } from '../modes/player/SubclassChoices';

const data = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/jugador_es.json'), 'utf8')) as PlayerData;
const mk = (level: number, choices: Record<string, string[]> = {}): Character => ({ ...blankCharacter(), classId: 'warlock', level, choices });
const ids = (c: Character) => activeChoices(c).filter((d) => d.id.startsWith('warlock.arcanum')).map((d) => d.id);

describe('Arcano místico del brujo', () => {
  it('un conjuro más en los niveles 11, 13, 15 y 17, de nivel 6, 7, 8 y 9', () => {
    expect(ids(mk(10))).toEqual([]);
    expect(ids(mk(11))).toEqual(['warlock.arcanum6']);
    expect(ids(mk(15))).toEqual(['warlock.arcanum6', 'warlock.arcanum7', 'warlock.arcanum8']);
    expect(ids(mk(17))).toHaveLength(4);
  });
  it('cada uno ofrece solo conjuros de brujo de su nivel', () => {
    const spells = [{ id: 'a', n: 'A', l: 5 }, { id: 'b', n: 'B', l: 6 }, { id: 'c', n: 'C', l: 7 }, { id: 'd', n: 'D', l: 6 }].map((s) => ({ ...s, classes: ['warlock'] }));
    expect(spellOptions({ classes: ['warlock'], minLevel: 6, maxLevel: 6 }, 11, data, spells).map((o) => o.n)).toEqual(['b', 'd']);
    expect(spellOptions({ classes: ['warlock'], minLevel: 7, maxLevel: 7 }, 13, data, spells).map((o) => o.n)).toEqual(['c']);
  });
  it('se lanzan una vez por descanso largo sin espacio y no entran en la lista de la clase', () => {
    const c = mk(13, { 'warlock.arcanum6': ['b'], 'warlock.arcanum7': ['c'] });
    expect(choiceSpells(c)).toEqual([]);
    const got = grantedSpells(c, [{ id: 'b', en: 'B' }, { id: 'c', en: 'C' }], derive(c, data).mods);
    expect(got.map((g) => [g.id, g.how, g.src, g.also])).toEqual([['b', 'lr', 'Arcano místico', 'Arcano místico'], ['c', 'lr', 'Arcano místico', 'Arcano místico']]);
    expect(new Set(got.map((g) => g.key)).size).toBe(2);
  });
  it('sin ser brujo no dan nada', () => {
    const c = { ...mk(13, { 'warlock.arcanum6': ['b'] }), classId: 'wizard' };
    expect(grantedSpells(c, [{ id: 'b', en: 'B' }], derive(c, data).mods)).toEqual([]);
  });
});
