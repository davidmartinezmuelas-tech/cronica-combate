import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PlayerData } from '../data/player';
import { blankCharacter, type Character } from '../engine/character';
import { chosenMastery, masteryChoices, masteryCount, masteryOf, MASTERY_KEY, weaponKindOf } from '../engine/weaponMastery';
import { masteryText } from '../engine/weaponRules';

const data = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/jugador_es.json'), 'utf8')) as PlayerData;
const mk = (over: Partial<Character>): Character => ({ ...blankCharacter(), ...over });

describe('maestría con armas', () => {
  it('cuántas armas según clase y nivel', () => {
    expect(masteryCount(mk({ classId: 'barbarian', level: 1 }))).toBe(2);
    expect(masteryCount(mk({ classId: 'barbarian', level: 4 }))).toBe(3);
    expect(masteryCount(mk({ classId: 'barbarian', level: 10 }))).toBe(4);
    expect(masteryCount(mk({ classId: 'fighter', level: 1 }))).toBe(3);
    expect(masteryCount(mk({ classId: 'fighter', level: 16 }))).toBe(6);
    expect(masteryCount(mk({ classId: 'paladin', level: 5 }))).toBe(2);
    expect(masteryCount(mk({ classId: 'wizard', level: 9 }))).toBe(0);
  });
  it('el bárbaro solo elige armas cuerpo a cuerpo; el guerrero, cualquiera', () => {
    expect(masteryChoices(mk({ classId: 'barbarian', level: 1 }), data).every((w) => w.kind === 'melee')).toBe(true);
    expect(masteryChoices(mk({ classId: 'fighter', level: 1 }), data).some((w) => w.kind === 'ranged')).toBe(true);
    expect(masteryChoices(mk({ classId: 'wizard', level: 1 }), data)).toEqual([]);
  });
  it('solo cuentan las elegidas y no más de las que le tocan', () => {
    const c = mk({ classId: 'barbarian', level: 1, choices: { [MASTERY_KEY]: ['Hacha de batalla', 'Maza', 'Daga'] } });
    expect(chosenMastery(c)).toEqual(['Hacha de batalla', 'Maza']);
  });
  it('el arma de la hoja se reconoce por su nombre aunque lleve algo más («Espada larga +1»), sin confundir Lanza con Lanza de caballería', () => {
    expect(weaponKindOf('Espada larga +1', data)?.n).toBe('Espada larga');
    expect(weaponKindOf('Lanza de caballería', data)?.n).toBe('Lanza de caballería');
    const c = mk({ classId: 'fighter', level: 1, choices: { [MASTERY_KEY]: ['Lanza', 'Espada larga'] } });
    expect(masteryOf(c, { name: 'Lanza' }, data)).toBe('Debilitar');
    expect(masteryOf(c, { name: 'Lanza de caballería' }, data)).toBe('');
    expect(masteryOf(c, { name: 'Espada larga +1' }, data)).toBe('Debilitar');
    expect(masteryOf(c, { name: 'Daga' }, data)).toBe('');
  });
  it('todas las maestrías de los datos tienen su texto', () => {
    for (const m of new Set(data.weapons.map((w) => w.mastery))) expect(masteryText(m), m).not.toBe('');
  });
});
