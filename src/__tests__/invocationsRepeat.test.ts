import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PlayerData } from '../data/player';
import { blankCharacter, derive, type Character } from '../engine/character';
import { choiceOptions, grantedFeats, hasInvocation, invBase, invocationCovers, invocationOptions, invocationParams, repeatKind, CHOICES } from '../engine/subclassChoices';

const data = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/jugador_es.json'), 'utf8')) as PlayerData;
const warlock = (inv: string[]): Character => ({ ...blankCharacter(), classId: 'warlock', level: 5, choices: { 'warlock.invocations': inv } });

describe('invocaciones repetibles del brujo', () => {
  it('cada repetición lleva su opción y el nombre base sigue siendo el de la invocación', () => {
    const c = warlock(['Lecciones de los Primeros: Alerta', 'Lecciones de los Primeros: Hábil', 'Pacto de la hoja']);
    expect(invBase('Lecciones de los Primeros: Alerta')).toBe('Lecciones de los Primeros');
    expect(hasInvocation(c, 'Lecciones de los Primeros')).toBe(true);
    expect(hasInvocation(c, 'Pacto de la hoja')).toBe(true);
    expect(invocationParams(c, 'Lecciones de los Primeros')).toEqual(['Alerta', 'Hábil']);
    expect(grantedFeats(c)).toEqual(['Alerta', 'Hábil']);
    expect(repeatKind('Ráfaga agónica: Descarga sobrenatural')).toBe('cantrip');
    expect(repeatKind('Pacto de la hoja')).toBeNull();
  });
  it('las repetibles se siguen ofreciendo aunque ya estén elegidas, y los requisitos miran el nombre base', () => {
    const def = CHOICES.find((x) => x.id === 'warlock.invocations')!;
    const all = choiceOptions(def, null, data, undefined);
    const picked = ['Lecciones de los Primeros: Alerta', 'Pacto de la hoja'];
    const names = invocationOptions(all, data, 5, picked).map((o) => o.n);
    expect(names).toContain('Lecciones de los Primeros');
    expect(names).toContain('Hoja sedienta'); // exige Pacto de la hoja
  });
  it('Ráfaga agónica solo vale para el truco elegido (o para todos si no se eligió ninguno)', () => {
    expect(invocationCovers(warlock(['Ráfaga agónica: Descarga sobrenatural']), 'Ráfaga agónica', 'Descarga sobrenatural')).toBe(true);
    expect(invocationCovers(warlock(['Ráfaga agónica: Descarga sobrenatural']), 'Ráfaga agónica', 'Toque helado')).toBe(false);
    expect(invocationCovers(warlock(['Ráfaga agónica']), 'Ráfaga agónica', 'Toque helado')).toBe(true);
    expect(invocationCovers(warlock([]), 'Ráfaga agónica', 'Toque helado')).toBe(false);
  });
  it('la dote de origen de las Lecciones aplica sus efectos (Duro: PG; Alerta: iniciativa)', () => {
    const base = derive(warlock([]), data);
    const alert = derive(warlock(['Lecciones de los Primeros: Alerta']), data);
    expect(alert.init).toBeGreaterThan(base.init);
  });
});
