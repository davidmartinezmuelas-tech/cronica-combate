import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PlayerData } from '../data/player';
import { blankCharacter, derive, type Character } from '../engine/character';

const data = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/jugador_es.json'), 'utf8')) as PlayerData;
const mk = (over: Partial<Character>): Character => ({ ...blankCharacter(), classId: 'barbarian', level: 3, abil: { ...blankCharacter().abil, str: 16, dex: 10, cha: 8, wis: 10 }, ...over });

describe('Conocimiento primordial (bárbaro 3)', () => {
  it('en Furia, Acrobacias, Intimidación, Percepción, Sigilo y Supervivencia usan Fuerza si es mejor', () => {
    const calm = derive(mk({}), data).skills;
    const rage = derive(mk({ conds: ['Furia'] }), data).skills;
    expect(rage.itm.bonus - calm.itm.bonus).toBe(3 - -1);
    expect(rage.itm.str).toBe(true);
    expect(rage.acr.bonus - calm.acr.bonus).toBe(3);
    expect(rage.prc.bonus - calm.prc.bonus).toBe(3);
    expect(rage.ath.bonus).toBe(calm.ath.bonus); // ya usa Fuerza
    expect(rage.dec.bonus).toBe(calm.dec.bonus); // no está en la lista
  });
  it('sin Furia, antes del nivel 3 o con una característica mejor que Fuerza, no cambia', () => {
    expect(derive(mk({}), data).skills.itm.str).toBeUndefined();
    expect(derive(mk({ conds: ['Furia'], level: 2 }), data).skills.itm.str).toBeUndefined();
    const dexy = derive(mk({ conds: ['Furia'], abil: { ...blankCharacter().abil, str: 10, dex: 18 } }), data).skills;
    expect(dexy.acr.str).toBeUndefined();
  });
});
