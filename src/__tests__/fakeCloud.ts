import type { Character } from '../engine/character';
import type { CloudAdapter, CloudUser, DmKind, RoomCast, RoomEvent, RoomInfo, RoomMember, SaveReply, SharedRoll, TableEntry, TurnState } from '../store/cloudAdapter';

/** Nube falsa en memoria con la misma forma que Firebase (personajes, salas, participantes y tiradas). */
export function fakeCloud(initialUser: CloudUser | null) {
  let user = initialUser;
  const auth = new Set<(u: CloudUser | null) => void>();
  const remote = new Map<string, Character>();
  const items: Record<DmKind, Map<string, { id: string }>> = { monsters: new Map(), encounters: new Map(), roster: new Map(), scripts: new Map(), creations: new Map() };
  const itemWatch = new Map<DmKind, (changed: { id: string }[], removed: string[], first: boolean) => void>();
  const rooms = new Map<string, { info: RoomInfo; members: Map<string, RoomMember>; rolls: SharedRoll[]; events: RoomEvent[]; table: TableEntry[]; turn?: TurnState | null; casts: RoomCast[]; replies: SaveReply[] }>();
  const watch = { table: new Map<string, Set<(l: TableEntry[], t: TurnState | null) => void>>(), casts: new Map<string, Set<(l: RoomCast[]) => void>>(), replies: new Map<string, Set<(l: SaveReply[]) => void>>() };
  const sub = <T,>(m: Map<string, Set<T>>, code: string, cb: T) => { const set = m.get(code) || new Set<T>(); set.add(cb); m.set(code, set); setTimeout(() => notify(code), 0); return () => { set.delete(cb); }; };
  const eventWatch = new Map<string, Set<{ uid: string; cb: (e: RoomEvent[]) => void }>>();
  let charWatcher: ((changed: Character[], removed: string[], first: boolean) => void) | null = null;
  const memberWatch = new Map<string, Set<(m: RoomMember[]) => void>>();
  const rollWatch = new Map<string, Set<(r: SharedRoll[]) => void>>();
  const tombs: Record<string, number> = {};
  const calls = { put: [] as string[], del: [] as string[], anon: 0 };
  let n = 0;
  const notify = (code: string) => {
    const r = rooms.get(code);
    memberWatch.get(code)?.forEach((cb) => cb(r ? [...r.members.values()] : []));
    rollWatch.get(code)?.forEach((cb) => cb(r ? [...r.rolls].sort((a, b) => b.at - a.at).slice(0, 40) : []));
    eventWatch.get(code)?.forEach((w) => w.cb(r ? r.events.filter((e) => e.to === w.uid) : []));
    watch.table.get(code)?.forEach((cb) => cb(r ? r.table : [], r?.turn || null));
    watch.casts.get(code)?.forEach((cb) => cb(r ? [...r.casts] : []));
    watch.replies.get(code)?.forEach((cb) => cb(r ? [...r.replies] : []));
  };
  const setUser = (u: CloudUser | null) => { user = u; auth.forEach((cb) => cb(u)); };
  const adapter: CloudAdapter = {
    onAuth: (cb) => { auth.add(cb); setTimeout(() => cb(user), 0); return () => auth.delete(cb); },
    google: async () => {}, emailIn: async () => {}, emailUp: async () => {}, reset: async () => {},
    out: async () => setUser(null),
    deleteAccount: async (_uid, pass) => {
      if (pass === 'mal') throw Object.assign(new Error('mal'), { code: 'auth/wrong-password' });
      const ids = [...remote.keys()];
      remote.clear();
      charWatcher?.([], ids, false);
      (Object.keys(items) as DmKind[]).forEach((k) => { const gone = [...items[k].keys()]; items[k].clear(); itemWatch.get(k)?.([], gone, false); });
      setUser(null);
    },
    anon: async () => { calls.anon++; setTimeout(() => setUser({ uid: 'anon-' + calls.anon, email: null, name: null, anon: true }), 0); },
    watchCharacters: (_uid, cb) => { charWatcher = cb; setTimeout(() => cb([...remote.values()], [], true), 0); return () => { charWatcher = null; }; },
    watchItems: <T extends { id: string }>(_uid: string, kind: DmKind, cb: (changed: T[], removed: string[], first: boolean) => void) => {
      itemWatch.set(kind, cb as (changed: { id: string }[], removed: string[], first: boolean) => void);
      setTimeout(() => cb([...items[kind].values()] as T[], [], true), 0);
      return () => { itemWatch.delete(kind); };
    },
    putItem: async (_uid, kind, x) => { const c = JSON.parse(JSON.stringify(x)); items[kind].set(x.id, c); itemWatch.get(kind)?.([c], [], false); },
    deleteItem: async (_uid, kind, id) => { items[kind].delete(id); itemWatch.get(kind)?.([], [id], false); },
    putCharacter: async (_uid, c) => { calls.put.push(c.id); remote.set(c.id, c); },
    deleteCharacter: async (_uid, id) => { calls.del.push(id); tombs[id] = Date.now(); remote.delete(id); },
    getTombstones: async () => ({ ...tombs }),
    getRoom: async (code) => rooms.get(code)?.info || null,
    createRoom: async (info) => { rooms.set(info.code, { info, members: new Map(), rolls: [], events: [], table: [], casts: [], replies: [] }); },
    closeRoom: async (code) => { rooms.delete(code); notify(code); },
    setMember: async (code, m) => { rooms.get(code)?.members.set(m.uid, m); notify(code); },
    removeMember: async (code, uid) => { rooms.get(code)?.members.delete(uid); notify(code); },
    watchMembers: (code, cb) => {
      const set = memberWatch.get(code) || new Set(); set.add(cb); memberWatch.set(code, set);
      setTimeout(() => notify(code), 0);
      return () => set.delete(cb);
    },
    addRoll: async (code, r) => { rooms.get(code)?.rolls.push({ ...r, id: 'r' + ++n }); notify(code); },
    sendEvent: async (code, ev) => { rooms.get(code)?.events.push({ ...ev, id: 'e' + ++n }); notify(code); },
    watchEvents: (code, uid, cb) => {
      const set = eventWatch.get(code) || new Set(); const w = { uid, cb }; set.add(w); eventWatch.set(code, set);
      setTimeout(() => notify(code), 0);
      return () => set.delete(w);
    },
    deleteEvent: async (code, id) => { const r = rooms.get(code); if (r) r.events = r.events.filter((e) => e.id !== id); notify(code); },
    publishTable: async (code, list, turn) => { const r = rooms.get(code); if (r) { r.table = list; r.turn = turn || null; } notify(code); },
    watchTable: (code, cb) => sub(watch.table, code, cb),
    sendCast: async (code, c) => { rooms.get(code)?.casts.push({ ...c, id: 'c' + ++n + '-' + Math.random().toString(36).slice(2, 7) }); notify(code); },
    watchCasts: (code, cb) => sub(watch.casts, code, cb),
    deleteCast: async (code, id) => { const r = rooms.get(code); if (r) r.casts = r.casts.filter((c) => c.id !== id); notify(code); },
    sendReply: async (code, x) => { rooms.get(code)?.replies.push({ ...x, id: 'q' + ++n }); notify(code); },
    watchReplies: (code, cb) => sub(watch.replies, code, cb),
    deleteReply: async (code, id) => { const r = rooms.get(code); if (r) r.replies = r.replies.filter((c) => c.id !== id); notify(code); },
    watchRolls: (code, cb) => {
      const set = rollWatch.get(code) || new Set(); set.add(cb); rollWatch.set(code, set);
      setTimeout(() => notify(code), 0);
      return () => set.delete(cb);
    },
  };
  return { adapter, remote, tombs, items, rooms, calls, setUser, emitItems: (kind: DmKind, changed: { id: string }[], removed: string[]) => itemWatch.get(kind)?.(changed, removed, false), emit: (changed: Character[], removed: string[]) => charWatcher?.(changed, removed, false) };
}
