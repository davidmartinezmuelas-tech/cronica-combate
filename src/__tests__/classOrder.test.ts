import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PlayerData } from '../data/player';
import { blankCharacter, derive, weaponFromData, type Character } from '../engine/character';
import { casterPreps } from '../engine/spellPrep';
import { orderFx } from '../engine/subclassChoices';

const data = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/jugador_es.json'), 'utf8')) as PlayerData;
const abil = { ...blankCharacter().abil, wis: 16 };
const mk = (classId: string, order: string | null, over: Partial<Character> = {}): Character => ({
  ...blankCharacter(), classId, level: 1, abil, ...(order ? { choices: { [classId + '.order']: [order] } } : {}), ...over,
});
const sword = () => ({ ...weaponFromData(data.weapons.find((w) => w.n === 'Espada larga')!, undefined), prof: false });

describe('orden divina y orden primordial', () => {
  it('cada orden da lo suyo y solo si tiene la clase', () => {
    const has = (id: string) => id === 'cleric';
    expect(orderFx({ choices: { 'cleric.order': ['Protector'] } }, has)).toMatchObject({ martial: true, armor: ['hvy'], cantrip: {}, skills: [] });
    expect(orderFx({ choices: { 'cleric.order': ['Taumaturgo'] } }, has)).toMatchObject({ martial: false, cantrip: { cleric: 1 }, skills: ['arc', 'rel'] });
    expect(orderFx({ choices: { 'druid.order': ['Guardián'] } }, (id) => id === 'druid')).toMatchObject({ martial: true, armor: ['med'] });
    expect(orderFx({ choices: { 'druid.order': ['Mago'] } }, (id) => id === 'druid')).toMatchObject({ cantrip: { druid: 1 }, skills: ['arc', 'nat'] });
    expect(orderFx({ choices: { 'druid.order': ['Mago'] } }, has)).toMatchObject({ martial: false, cantrip: {}, skills: [] });
    expect(orderFx({}, has)).toMatchObject({ martial: false, armor: [], skills: [] });
  });
  it('Taumaturgo y Mago: Sabiduría (mínimo +1) en Arcanos y Religión o Naturaleza', () => {
    const base = derive(mk('cleric', null), data).skills;
    const t = derive(mk('cleric', 'Taumaturgo'), data).skills;
    expect(t.arc.bonus - base.arc.bonus).toBe(3);
    expect(t.rel.bonus - base.rel.bonus).toBe(3);
    expect(t.nat.bonus - base.nat.bonus).toBe(0);
    const weak = { ...blankCharacter().abil, wis: 8 };
    expect(derive(mk('cleric', 'Taumaturgo', { abil: weak }), data).skills.arc.bonus - derive(mk('cleric', null, { abil: weak }), data).skills.arc.bonus).toBe(1);
    const m = derive(mk('druid', 'Mago'), data).skills;
    const mb = derive(mk('druid', null), data).skills;
    expect([m.arc.bonus - mb.arc.bonus, m.nat.bonus - mb.nat.bonus, m.rel.bonus - mb.rel.bonus]).toEqual([3, 3, 0]);
  });
  it('Protector y Guardián: competencia con las armas marciales (también «Espada larga +1»)', () => {
    const w = sword();
    const atk = (cls: string, order: string | null, name = w.name) => derive(mk(cls, order, { weapons: [{ ...w, name }] }), data).attacks[0].atk;
    expect(atk('cleric', 'Protector') - atk('cleric', null)).toBe(2);
    expect(atk('cleric', 'Protector', 'Espada larga +1') - atk('cleric', null, 'Espada larga +1')).toBe(2);
    expect(atk('druid', 'Guardián') - atk('druid', null)).toBe(2);
    expect(atk('cleric', 'Taumaturgo') - atk('cleric', null)).toBe(0);
    const dagger = { ...weaponFromData(data.weapons.find((x) => x.n === 'Daga')!, undefined), prof: false };
    expect(derive(mk('cleric', 'Protector', { weapons: [dagger] }), data).attacks[0].atk).toBe(derive(mk('cleric', null, { weapons: [dagger] }), data).attacks[0].atk);
  });
  it('Taumaturgo y Mago: un truco más de la lista de su clase', () => {
    const n = (c: Character, id: string) => casterPreps(c, data, []).find((p) => p.id === id)?.cantrips;
    expect((n(mk('cleric', 'Taumaturgo'), 'cleric') ?? 0) - (n(mk('cleric', null), 'cleric') ?? 0)).toBe(1);
    expect((n(mk('druid', 'Mago'), 'druid') ?? 0) - (n(mk('druid', null), 'druid') ?? 0)).toBe(1);
    expect(n(mk('cleric', 'Protector'), 'cleric')).toBe(n(mk('cleric', null), 'cleric'));
  });
});
