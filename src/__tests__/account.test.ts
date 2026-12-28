import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { blankCharacter, type Character } from '../engine/character';
import type { Encounter, Monster, RosterEntry, Script } from '../data/types';
import { applyItems, diffCharacters, mergeCharacters, mergeItems, splitDeleted } from '../engine/sync';
import { blankRoster } from '../store/persist';
import { useStore } from '../store/useStore';
import { setCloudAdapter, useAccount } from '../store/account';
import { usePlayer } from '../store/player';
import { useLibrary } from '../store/library';
import { fakeCloud } from './fakeCloud';

const pj = (id: string, name: string, updatedAt: number): Character => ({ ...blankCharacter(), id, name, updatedAt });

describe('juntar personajes del dispositivo y de la nube', () => {
  it('gana el que se cambió más tarde; los que solo están en un lado van al otro', () => {
    const { toLocal, toRemote } = mergeCharacters([pj('a', 'A local', 100), pj('b', 'B local', 300), pj('c', 'C', 10)], [pj('a', 'A nube', 200), pj('b', 'B nube', 200), pj('d', 'D', 5)]);
    expect(toLocal.map((c) => c.name)).toEqual(['A nube', 'D']);
    expect(toRemote.map((c) => c.name)).toEqual(['B local', 'C']);
  });
  it('lápidas: el borrado en otro dispositivo quita el personaje local, salvo que se editara después', () => {
    const { keep, gone } = splitDeleted([pj('a', 'A', 100), pj('b', 'B', 500), pj('c', 'C', 1)], { a: 200, b: 300 });
    expect(gone).toEqual(['a']);
    expect(keep.map((c) => c.id)).toEqual(['b', 'c']);
  });
  it('qué cambió entre dos listas', () => {
    const a = pj('a', 'A', 1), b = pj('b', 'B', 1);
    const b2 = { ...b, name: 'B2', updatedAt: 2 };
    expect(diffCharacters([a, b], [a, b2, pj('c', 'C', 1)]).changed.map((c) => c.id)).toEqual(['b', 'c']);
    expect(diffCharacters([a, b], [b]).removed).toEqual(['a']);
  });
});

describe('sincronizar con la cuenta', () => {
  beforeEach(async () => {
    await usePlayer.getState().init();
    usePlayer.setState({ characters: [pj('a', 'A local', 100), pj('c', 'Solo aquí', 10)], activeId: 'a' });
    useAccount.setState({ status: 'off', user: null, error: '', sync: 'idle', syncError: '' });
  });
  afterEach(() => { vi.useRealTimers(); });

  it('al iniciar sesión junta, sube lo que falta, aplica los cambios remotos y sube los locales', async () => {
    const cloud = fakeCloud({ uid: 'u1', email: 'a@b.c', name: null, anon: false });
    cloud.remote.set('a', pj('a', 'A nube', 200));
    cloud.remote.set('d', pj('d', 'De otro dispositivo', 50));
    setCloudAdapter(async () => cloud.adapter);
    await useAccount.getState().start();
    await vi.waitFor(() => expect(useAccount.getState().sync).toBe('ok'));
    expect(usePlayer.getState().characters.map((c) => c.name).sort()).toEqual(['A nube', 'De otro dispositivo', 'Solo aquí']);
    expect(cloud.calls.put).toEqual(['c']);

    // cambio que llega de otro dispositivo
    cloud.emit([pj('d', 'D cambiado', 60)], []);
    expect(usePlayer.getState().characters.find((c) => c.id === 'd')!.name).toBe('D cambiado');
    expect(cloud.calls.put).toEqual(['c']); // no se vuelve a subir lo que acaba de llegar

    // cambio local: se sube (agrupado tras una pausa)
    vi.useFakeTimers();
    usePlayer.getState().update('a', { name: 'A editado' });
    usePlayer.getState().update('a', { level: 2 });
    await vi.advanceTimersByTimeAsync(1500);
    expect(cloud.calls.put).toEqual(['c', 'a']);
    expect(cloud.remote.get('a')!.level).toBe(2);
    // borrado local: se borra en la nube
    usePlayer.getState().remove('c');
    expect(cloud.calls.del).toEqual(['c']);
    // borrado en otro dispositivo
    cloud.emit([], ['d']);
    expect(usePlayer.getState().characters.some((c) => c.id === 'd')).toBe(false);
  });

  it('sin sesión no sincroniza nada', async () => {
    const cloud = fakeCloud(null);
    setCloudAdapter(async () => cloud.adapter);
    await useAccount.getState().start();
    await vi.waitFor(() => expect(useAccount.getState().status).toBe('out'));
    usePlayer.getState().update('a', { name: 'X' });
    expect(cloud.calls.put).toEqual([]);
  });

  it('el máster: criaturas, encuentros y grupo se juntan con la cuenta, se fechan al cambiar y el PDF no sube', async () => {
    const mon = (id: string, n: string, at?: number) => ({ id, n, custom: 1, ab: [10, 10, 10, 10, 10, 10], ...(at ? { at } : {}) }) as unknown as Monster;
    const enc: Encounter = { id: 'e1', name: 'Emboscada', items: [{ monsterId: 'm1', qty: 2, inLair: false }], lair: false };
    const pc: RosterEntry = { ...blankRoster(), id: 'r1', name: 'Jimena', pdf: { id: 'p1', name: 'hoja.pdf', size: 10 } };
    useStore.setState({ loaded: true, custom: [mon('m1', 'Lobo local', 100), mon('m2', 'Solo aquí')], encounters: [enc], roster: [pc] });
    const cloud = fakeCloud({ uid: 'u1', email: 'a@b.c', name: null, anon: false });
    cloud.items.monsters.set('m1', mon('m1', 'Lobo nube', 200));
    cloud.items.monsters.set('m3', mon('m3', 'De otro dispositivo', 50));
    setCloudAdapter(async () => cloud.adapter);
    await useAccount.getState().start();
    await vi.waitFor(() => expect(cloud.items.encounters.has('e1')).toBe(true));
    expect(useStore.getState().custom.map((m) => m.n).sort()).toEqual(['De otro dispositivo', 'Lobo nube', 'Solo aquí']);
    expect([...cloud.items.monsters.keys()].sort()).toEqual(['m1', 'm2', 'm3']);
    // la hoja en PDF se queda en el dispositivo
    expect((cloud.items.roster.get('r1') as RosterEntry).pdf).toBeNull();
    expect(useStore.getState().roster[0].pdf?.id).toBe('p1');

    // cambio local: se fecha y se sube; el eco de la nube no lo pisa
    vi.useFakeTimers();
    useStore.setState({ custom: useStore.getState().custom.map((m) => (m.id === 'm2' ? { ...m, n: 'Editado' } : m)) });
    const stamped = useStore.getState().custom.find((m) => m.id === 'm2')!;
    expect(stamped.at).toBeGreaterThan(0);
    await vi.advanceTimersByTimeAsync(1500);
    expect((cloud.items.monsters.get('m2') as Monster).n).toBe('Editado');
    expect(useStore.getState().custom.find((m) => m.id === 'm2')!.n).toBe('Editado');

    // cambio de otro dispositivo (más reciente): llega, y el grupo conserva su PDF
    cloud.emitItems('roster', [{ ...pc, name: 'Jimena (nivel 5)', pdf: null, at: Date.now() + 1000 } as RosterEntry], []);
    expect(useStore.getState().roster[0].name).toBe('Jimena (nivel 5)');
    expect(useStore.getState().roster[0].pdf?.id).toBe('p1');
    // borrado local y remoto
    useStore.setState({ encounters: [] });
    expect(cloud.items.encounters.has('e1')).toBe(false);
    cloud.emitItems('monsters', [], ['m3']);
    expect(useStore.getState().custom.some((m) => m.id === 'm3')).toBe(false);
  });
  it('el máster: sus guiones suben, bajan y se borran con la cuenta', async () => {
    useStore.setState({ loaded: true, custom: [], encounters: [], roster: [], scripts: [{ id: 'g1', title: 'Solo aquí', text: 'uno', at: 100 }] });
    const cloud = fakeCloud({ uid: 'u1', email: 'a@b.c', name: null, anon: false });
    cloud.items.scripts.set('g2', { id: 'g2', title: 'De otro dispositivo', text: 'dos', at: 50 } as { id: string });
    setCloudAdapter(async () => cloud.adapter);
    await useAccount.getState().start();
    await vi.waitFor(() => expect(cloud.items.scripts.has('g1')).toBe(true));
    expect(useStore.getState().scripts.map((g) => g.title).sort()).toEqual(['De otro dispositivo', 'Solo aquí']);
    // editar aquí lo sube; borrar aquí lo borra de la cuenta
    vi.useFakeTimers();
    useStore.setState({ scripts: useStore.getState().scripts.map((g) => (g.id === 'g1' ? { ...g, text: 'editado' } : g)) });
    await vi.advanceTimersByTimeAsync(1500);
    vi.useRealTimers();
    expect((cloud.items.scripts.get('g1') as unknown as Script).text).toBe('editado');
    useStore.setState({ scripts: useStore.getState().scripts.filter((g) => g.id !== 'g2') });
    expect(cloud.items.scripts.has('g2')).toBe(false);
  });
  it('el jugador: sus subclases y conjuros propios van a la cuenta; lo importado del libro no', async () => {
    const sub = (id: string, n: string, at?: number) => ({ id, n, cls: 'fighter', d: '', f: [], own: true, ...(at ? { at } : {}) });
    const sp = (id: string, n: string, own: boolean) => ({ id, n, l: 1, esc: 'Evocación', classes: [], ct: '', r: '', cmp: '', du: '', c: 0, rit: 0, t: '', ...(own ? { own: true } : {}) });
    await useLibrary.getState().init();
    await useLibrary.getState().save({ subclasses: [sub('s1', 'Orden local', 100), { ...sub('b1', 'Del libro'), own: undefined }], spells: [sp('x1', 'Rayo propio', true), sp('lb', 'Del libro', false)] });
    useStore.setState({ loaded: true, custom: [], encounters: [], roster: [] });
    const cloud = fakeCloud({ uid: 'u1', email: 'a@b.c', name: null, anon: false });
    cloud.items.creations.set('s2', { ...sub('s2', 'De otro dispositivo', 50), kind: 'sub' } as { id: string });
    setCloudAdapter(async () => cloud.adapter);
    await useAccount.getState().start();
    await vi.waitFor(() => expect(cloud.items.creations.has('x1')).toBe(true));
    expect([...cloud.items.creations.keys()].sort()).toEqual(['s1', 's2', 'x1']);
    expect(useLibrary.getState().subclasses.map((x) => x.n).sort()).toEqual(['De otro dispositivo', 'Del libro', 'Orden local']);
    expect(useLibrary.getState().subclasses.find((x) => x.id === 's2')!.own).toBe(true);
    // borrar una creación aquí la borra de la cuenta
    await useLibrary.getState().save({ spells: useLibrary.getState().spells.filter((x) => x.id !== 'x1') });
    await vi.waitFor(() => expect(cloud.items.creations.has('x1')).toBe(false));
  });
});

describe('clases propias', () => {
  it('una clase propia va a la cuenta con kind «class», baja la de otro dispositivo y se suma a los datos del jugador', async () => {
    const cls = (id: string, n: string, at?: number) => ({ id, n, en: n, hd: 8, saves: [], skills: { count: 2, pool: [] }, armor: [], weapons: [], caster: 'none' as const, spellAb: '' as const, primary: [], asi: [], f: [], sc: {}, sub: null, d: '', spells: [], own: true, ...(at ? { at } : {}) });
    await useLibrary.getState().init();
    await useLibrary.getState().save({ classes: [cls('c1', 'Caballero de la Muerte', 100)] });
    useStore.setState({ loaded: true, custom: [], encounters: [], roster: [] });
    const cloud = fakeCloud({ uid: 'u1', email: 'a@b.c', name: null, anon: false });
    cloud.items.creations.set('c2', { ...cls('c2', 'Cazador de Demonios', 50), kind: 'class' } as { id: string });
    setCloudAdapter(async () => cloud.adapter);
    await useAccount.getState().start();
    await vi.waitFor(() => expect(cloud.items.creations.has('c1')).toBe(true));
    expect((cloud.items.creations.get('c1') as unknown as { kind: string }).kind).toBe('class');
    expect(useLibrary.getState().classes.map((x) => x.n).sort()).toEqual(['Caballero de la Muerte', 'Cazador de Demonios']);
    expect(usePlayer.getState().libClasses.map((x) => x.id).sort()).toEqual(['c1', 'c2']);
  });
});

describe('juntar listas con fecha', () => {
  it('gana la más reciente y lo de la nube que no es más nuevo no pisa lo local', () => {
    const { toLocal, toRemote } = mergeItems([{ id: 'a', at: 1 }, { id: 'b', at: 5 }, { id: 'c' }], [{ id: 'a', at: 3 }, { id: 'b', at: 2 }, { id: 'd', at: 1 }]);
    expect(toLocal.map((x) => x.id)).toEqual(['a', 'd']);
    expect(toRemote.map((x) => x.id)).toEqual(['b', 'c']);
    const list = [{ id: 'a', at: 5, v: 1 }];
    expect(applyItems(list, [{ id: 'a', at: 5, v: 2 }], [])).toEqual(list);
    expect(applyItems(list, [{ id: 'a', at: 6, v: 2 }], [])[0].v).toBe(2);
  });
});

describe('borrar la cuenta', () => {
  beforeEach(async () => {
    await usePlayer.getState().init();
    usePlayer.setState({ characters: [pj('a', 'Aldo', 100)], activeId: 'a' });
    useAccount.setState({ status: 'off', user: null, error: '', sync: 'idle', syncError: '' });
  });

  it('borra lo de la nube y la cuenta, pero lo del dispositivo se queda', async () => {
    const cloud = fakeCloud({ uid: 'u9', email: 'a@b.c', name: null, anon: false });
    cloud.remote.set('n', pj('n', 'En la nube', 50));
    setCloudAdapter(async () => cloud.adapter);
    await useAccount.getState().start();
    await vi.waitFor(() => expect(useAccount.getState().sync).toBe('ok'));
    expect(usePlayer.getState().characters.map((c) => c.id).sort()).toEqual(['a', 'n']);

    // contraseña mal: no se borra nada y la sincronización sigue
    expect(await useAccount.getState().deleteAccount('mal')).toBe(false);
    expect(useAccount.getState().error).toBe('Correo o contraseña incorrectos.');
    expect(cloud.remote.size).toBe(2);

    expect(await useAccount.getState().deleteAccount('bien')).toBe(true);
    expect(cloud.remote.size).toBe(0);
    await vi.waitFor(() => expect(useAccount.getState().status).toBe('out'));
    expect(usePlayer.getState().characters.map((c) => c.id).sort()).toEqual(['a', 'n']);
  });
});
