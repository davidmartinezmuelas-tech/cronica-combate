import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PlayerData } from '../data/player';
import { blankCharacter, derive, type Character } from '../engine/character';
import { removeFeatAsi, FEAT_ASI_KEY } from '../engine/featAsi';
import { grantedSpells, MI_KEY } from '../engine/grantedSpells';
import { dropInstance, featCount, instKey, isRepeatable, miCount } from '../engine/repeatFeats';
import { skilledSkills, SKILLED_KEY } from '../engine/subclassChoices';

const data = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/jugador_es.json'), 'utf8')) as PlayerData;
const mk = (over: Partial<Character>): Character => ({ ...blankCharacter(), level: 4, ...over });

describe('dotes repetibles', () => {
  it('se reconocen por su texto: Iniciado en la magia y Hábil sí; Alerta no', () => {
    const rep = data.feats.filter((f) => isRepeatable(f.d)).map((f) => f.n);
    expect(rep).toEqual(expect.arrayContaining(['Iniciado en la magia', 'Hábil']));
    expect(rep).not.toContain('Alerta');
  });
  it('cuenta las veces que se tiene (las elegidas y las de las Lecciones de los Primeros)', () => {
    const c = mk({ feats: ['Hábil', 'Hábil', 'Alerta'], choices: { 'warlock.invocations': ['Lecciones de los Primeros: Hábil'] } });
    expect(featCount(c, 'Hábil')).toBe(3);
    expect(miCount(mk({ feats: ['Iniciado en la magia', 'Iniciado en la magia'] }))).toBe(2);
  });
  it('quitar una repetición hace subir las elecciones de las siguientes', () => {
    const ch = { [instKey(MI_KEY, 0)]: ['cleric'], [instKey(MI_KEY, 1)]: ['wizard'], [instKey(MI_KEY, 2)]: ['druid'] };
    const out = dropInstance(ch, MI_KEY, 1, 3);
    expect(out[MI_KEY]).toEqual(['cleric']);
    expect(out[instKey(MI_KEY, 1)]).toEqual(['druid']);
    expect(out[instKey(MI_KEY, 2)]).toBeUndefined();
  });
  it('quitar una mejora de característica de una dote repetida deshace solo la última', () => {
    const c = { abil: { ...blankCharacter().abil, str: 12 }, saveExtra: [], choices: { [FEAT_ASI_KEY]: ['Atleta|str|0', 'Atleta|str|0'] } };
    const r = removeFeatAsi(c, 'Atleta', true);
    expect(r.abil?.str).toBe(11);
    expect(r.choices?.[FEAT_ASI_KEY]).toEqual(['Atleta|str|0']);
  });
  it('dos Iniciado en la magia dan los conjuros de cada lista', () => {
    const c = mk({
      feats: ['Iniciado en la magia', 'Iniciado en la magia'],
      choices: { [MI_KEY]: ['cleric', 'wis', 'a', 'b', 'c'], [instKey(MI_KEY, 1)]: ['wizard', 'int', 'd', 'e', 'f'] },
    });
    const list = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id }));
    const got = grantedSpells(c, list, derive(c, data).mods).map((g) => g.id);
    expect(got.sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });
  it('Hábil: las habilidades elegidas (de todas las repeticiones) dan competencia y las herramientas no', () => {
    const c = mk({ feats: ['Hábil', 'Hábil'], choices: { [SKILLED_KEY]: ['ath', 'ste', 'Herramientas de ladrón'], [instKey(SKILLED_KEY, 1)]: ['arc', '', ''] } });
    expect(skilledSkills(c)).toEqual(['ath', 'ste', 'arc']);
    const d = derive(c, data);
    expect(d.skills.arc.prof).toBe(true);
    expect(d.skills.ath.prof).toBe(true);
    expect(d.skills.his.prof).toBe(false);
  });
});
