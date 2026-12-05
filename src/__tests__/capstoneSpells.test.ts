import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PlayerData } from '../data/player';
import { blankCharacter, derive, type Character } from '../engine/character';
import { grantedSpells } from '../engine/grantedSpells';
import { casterPreps } from '../engine/spellPrep';
import { activeChoices } from '../engine/subclassChoices';
import { choiceSpells } from '../modes/player/SubclassChoices';

const data = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/jugador_es.json'), 'utf8')) as PlayerData;
const mk = (classId: string, level: number, choices: Record<string, string[]> = {}): Character => ({ ...blankCharacter(), classId, level, choices });
const list = ['a', 'b', 'c', 'd'].map((id) => ({ id, en: id.toUpperCase() }));
const got = (c: Character) => grantedSpells(c, list, derive(c, data).mods);

describe('Maestría de conjuros, Conjuros característicos e Intervención divina', () => {
  it('las elecciones salen a su nivel', () => {
    const ids = (c: Character) => activeChoices(c).map((d) => d.id).filter((i) => /mastery|signature|intervention/.test(i));
    expect(ids(mk('wizard', 17))).toEqual([]);
    expect(ids(mk('wizard', 18))).toEqual(['wizard.mastery1', 'wizard.mastery2']);
    expect(ids(mk('wizard', 20))).toEqual(['wizard.mastery1', 'wizard.mastery2', 'wizard.signature']);
    expect(ids(mk('cleric', 9))).toEqual([]);
    expect(ids(mk('cleric', 10))).toEqual(['cleric.intervention']);
  });
  it('Maestría de conjuros: a voluntad, y no entran en la lista de la clase', () => {
    const c = mk('wizard', 18, { 'wizard.mastery1': ['a'], 'wizard.mastery2': ['b'] });
    expect(choiceSpells(c)).toEqual([]);
    expect(got(c).map((g) => [g.id, g.how, g.src])).toEqual([['a', 'will', 'Maestría de conjuros'], ['b', 'will', 'Maestría de conjuros']]);
    expect(got(mk('wizard', 17, { 'wizard.mastery1': ['a'] }))).toEqual([]);
  });
  it('Conjuros característicos: uno por descanso corto o largo cada uno, ligados al rasgo', () => {
    const g = got(mk('wizard', 20, { 'wizard.signature': ['c', 'd'] }));
    expect(g.map((x) => [x.id, x.how, x.sr, x.also])).toEqual([['c', 'lr', true, 'Conjuros característicos'], ['d', 'lr', true, 'Conjuros característicos']]);
    expect(new Set(g.map((x) => x.key)).size).toBe(2);
  });
  it('Intervención divina: un conjuro de clérigo una vez por descanso largo', () => {
    expect(got(mk('cleric', 10, { 'cleric.intervention': ['a'] })).map((x) => [x.id, x.how, x.sr, x.also])).toEqual([['a', 'lr', undefined, 'Intervención divina']]);
    expect(got(mk('cleric', 9, { 'cleric.intervention': ['a'] }))).toEqual([]);
  });
  it('Secretos mágicos: el bardo de nivel 10 prepara de las listas de clérigo, druida y mago', () => {
    const cleric = data.classes.find((k) => k.id === 'cleric')!.spells.find((id) => !data.classes.find((k) => k.id === 'bard')!.spells.includes(id));
    expect(cleric).toBeTruthy();
    const has = (lv: number) => casterPreps(mk('bard', lv), data, []).find((p) => p.id === 'bard')!.list.has(cleric!);
    expect(has(9)).toBe(false);
    expect(has(10)).toBe(true);
  });
});
