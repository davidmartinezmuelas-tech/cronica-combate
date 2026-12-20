import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PlayerData } from '../data/player';
import { blankCharacter, derive, type Character } from '../engine/character';
import { itemEffects, modText, type MagicItem } from '../engine/magicItems';

const data = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/jugador_es.json'), 'utf8')) as PlayerData;
const core = (over: Partial<MagicItem> = {}): MagicItem => ({ id: 'i1', n: 'Núcleo Estimulante', kind: 'wondrous', rarity: 'raro', attune: false, attuned: false, worn: true, d: '', mods: [{ k: 'adv', abil: 'wis' }], ...over });
const mk = (items: MagicItem[]): Character => ({ ...blankCharacter(), classId: 'cleric', level: 5, abil: { ...blankCharacter().abil, wis: 16 }, magicItems: items });

describe('ventaja de un objeto mágico en una característica', () => {
  it('sale en pruebas, salvaciones, habilidades y ataque de conjuro de esa característica, y solo de esa', () => {
    const d = derive(mk([core()]), data);
    expect(d.checks.wis.adv).toBe('Núcleo Estimulante');
    expect(d.saves.wis.adv).toBe('Núcleo Estimulante');
    expect(d.skills.prc.adv).toBe('Núcleo Estimulante');
    expect(d.spell?.adv).toBe('Núcleo Estimulante');
    expect(d.casters[0].adv).toBe('Núcleo Estimulante');
    expect(d.checks.str.adv).toBeUndefined();
    expect(d.skills.ath.adv).toBeUndefined();
    expect(d.saves.con.adv).toBeUndefined();
  });
  it('no cambia ningún número', () => {
    const base = derive(mk([]), data);
    const d = derive(mk([core()]), data);
    expect([d.saves.wis.bonus, d.skills.prc.bonus, d.spell?.atk, d.spell?.dc]).toEqual([base.saves.wis.bonus, base.skills.prc.bonus, base.spell?.atk, base.spell?.dc]);
  });
  it('solo con el objeto puesto (y sintonizado si lo pide)', () => {
    expect(derive(mk([core({ worn: false })]), data).saves.wis.adv).toBeUndefined();
    expect(derive(mk([core({ attune: true, attuned: false })]), data).saves.wis.adv).toBeUndefined();
    expect(derive(mk([core({ attune: true, attuned: true })]), data).saves.wis.adv).toBe('Núcleo Estimulante');
  });
  it('se lee en el texto del efecto y no rompe los otros', () => {
    expect(modText({ k: 'adv', abil: 'wis' })).toBe('ventaja en pruebas, salvaciones y ataques de conjuro de Sabiduría');
    const fx = itemEffects([core({ mods: [{ k: 'adv', abil: 'wis' }, { k: 'ac', v: 1 }] })]);
    expect([fx.ac, fx.adv.wis]).toEqual([1, 'Núcleo Estimulante']);
  });
});
