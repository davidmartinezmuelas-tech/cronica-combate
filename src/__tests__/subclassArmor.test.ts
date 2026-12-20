import { describe, expect, it } from 'vitest';
import { subclassArmor } from '../engine/subclassChoices';

const t = (...d: string[]) => ({ f: d.map((x, i) => ({ n: 'R' + i, d: x })), x: [] });

describe('armaduras que da la subclase', () => {
  it('lee la competencia con armadura de los rasgos', () => {
    expect(subclassArmor(t('Ganas competencia con armadura pesada.'))).toEqual(['hvy']);
    expect(subclassArmor(t('Tienes competencia con la armadura intermedia y con armadura pesada.', 'Otra cosa.'))).toEqual(['hvy']);
    expect(subclassArmor(t('Ganas competencia con armaduras intermedias.'))).toEqual(['med']);
  });
  it('no inventa nada', () => {
    expect(subclassArmor(null)).toEqual([]);
    expect(subclassArmor(t('Mientras lleves armadura pesada tu CA sube 1.'))).toEqual([]);
  });
});
