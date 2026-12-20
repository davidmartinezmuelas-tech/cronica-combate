import { useState } from 'react';
import { DMG_TYPES } from '../../data/constants';
import { ABILS, type Abil } from '../../data/player';
import type { CharWeapon, Character } from '../../engine/character';
import { validDice } from '../../engine/homebrew';
import { applyPick, ATTUNE_MAX, attunedCount, detectItemSpells, isActive, ITEM_PRESETS, itemEffects, itemKey, KIND_LABEL, MOD_LABEL, modText, RARITIES, type ItemKind, type ItemMod, type LibItem, type MagicItem, type ModKey } from '../../engine/magicItems';
import { uid } from '../../engine/util';
import Card, { InfoDialog } from '../../shared/Card';
import Pips from '../../shared/Pips';
import { useLibrary } from '../../store/library';
import { useStore } from '../../store/useStore';
import { plainText } from './spells';

const ABIL_N: Record<Abil, string> = { str: 'Fuerza', dex: 'Destreza', con: 'Constitución', int: 'Inteligencia', wis: 'Sabiduría', cha: 'Carisma' };
export type SpellOpt = { id: string; n: string; en?: string; l?: number };
/** Un objeto nuevo a partir de un ejemplo o de la biblioteca: sus conjuros con cargas se leen de su texto. */
const fromTemplate = (p: Omit<MagicItem, 'id' | 'worn' | 'attuned'>, book: boolean, spells: SpellOpt[], id?: string): MagicItem => ({ ...blank(), ...p, ...(id ? { id } : {}), mods: p.mods.map((m) => ({ ...m })), ...(p.charges && !p.spells?.length ? { spells: detectItemSpells(p.d, spells, p.charges.max) } : {}), ...(book ? { book: true } : {}) });
const blank = (): MagicItem => ({ id: 'mi-' + uid(), n: '', kind: 'wondrous', rarity: 'poco común', attune: false, attuned: false, worn: true, d: '', mods: [] });

/** Formulario de un objeto: nombre, texto, sintonización, cargas y los efectos que se aplican solos a la hoja. */
function ItemForm({ item, isNew, lib, weapons, spells, onSave, onClose }: { item: MagicItem; isNew: boolean; lib: LibItem[]; weapons: CharWeapon[]; spells: SpellOpt[]; onSave: (i: MagicItem) => void; onClose: () => void }) {
  const [it, setIt] = useState<MagicItem>(item);
  const setMod = (i: number, patch: Partial<ItemMod>) => setIt({ ...it, mods: it.mods.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  const addMod = () => setIt({ ...it, mods: [...it.mods, { k: 'ac', v: 1 }] });
  const needAbil = (k: ModKey) => k === 'abilSet' || k === 'abilAdd' || k === 'adv';
  const badRoll = !!it.roll && !validDice(it.roll);
  const wmod = it.mods.some((m) => m.k === 'wBonus' || m.k === 'wExtra');
  const badExtra = it.mods.some((m) => m.k === 'wExtra' && (!m.dice || !validDice(m.dice)));
  const badHit = !!it.charges && !!it.onHit && !validDice(it.onHit.dice);
  const spellSet = (i: number, patch: Partial<{ id: string; cost: number }>) => setIt({ ...it, spells: (it.spells || []).map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  return (
    <InfoDialog title={item.n ? 'Editar ' + item.n : 'Objeto mágico'} onClose={onClose}>
      {isNew && (
        <div className="field"><label htmlFor="mi-from">Partir de un objeto</label>
          <select id="mi-from" className="input" value="" onChange={(e) => { const v = e.target.value; const p = v.startsWith('lib:') ? lib.find((x) => x.id === v.slice(4)) : ITEM_PRESETS[Number(v)]; if (p) setIt(fromTemplate(p, v.startsWith('lib:'), spells, it.id)); }}>
            <option value="">Ejemplos y tu biblioteca…</option>
            {ITEM_PRESETS.map((p, i) => <option key={p.n} value={i}>{p.n}</option>)}
            {lib.length > 0 && <optgroup label="De tu biblioteca">{lib.map((x) => <option key={x.id} value={'lib:' + x.id}>{x.n}</option>)}</optgroup>}
          </select></div>
      )}
      {it.pick && (
        <div className="field"><label htmlFor="mi-pick">{it.pick.label}: elige el que tienes</label>
          <select id="mi-pick" className="input" value={it.pick.sel ?? ''} onChange={(e) => e.target.value !== '' && setIt(applyPick(it, Number(e.target.value)))}>
            <option value="">Elige…</option>
            {it.pick.opts.map((o, i) => <option key={o.n} value={i}>{o.n}{o.rarity ? ' · ' + o.rarity : ''}</option>)}
          </select></div>
      )}
      <div className="field"><label htmlFor="mi-n">Nombre</label><input id="mi-n" className="input" value={it.n} onChange={(e) => setIt({ ...it, n: e.target.value })} autoFocus /></div>
      <div className="row2">
        <div className="field"><label htmlFor="mi-k">Tipo</label>
          <select id="mi-k" className="input" value={it.kind} onChange={(e) => setIt({ ...it, kind: e.target.value as ItemKind })}>{(Object.keys(KIND_LABEL) as ItemKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></div>
        <div className="field"><label htmlFor="mi-r">Rareza</label>
          <select id="mi-r" className="input" value={it.rarity} onChange={(e) => setIt({ ...it, rarity: e.target.value })}>{RARITIES.map((r) => <option key={r} value={r}>{r}</option>)}</select></div>
      </div>
      <label className="check"><input type="checkbox" checked={it.attune} onChange={(e) => setIt({ ...it, attune: e.target.checked, attuned: e.target.checked ? it.attuned : false })} /> Requiere sintonización</label>
      <div className="field"><label htmlFor="mi-d">Texto</label><textarea id="mi-d" className="input" rows={3} value={it.d} onChange={(e) => setIt({ ...it, d: e.target.value })} /></div>
      <fieldset className="fs">
        <legend>Efectos en la hoja</legend>
        <span className="muted small">Se aplican solos mientras el objeto esté puesto (y sintonizado si lo pide).</span>
        {it.mods.map((m, i) => (
          <div key={i} className="row3 hb-fx">
            <div className="field"><label htmlFor={'mi-mk' + i}>Efecto</label>
              <select id={'mi-mk' + i} className="input" value={m.k} onChange={(e) => setMod(i, { k: e.target.value as ModKey, abil: needAbil(e.target.value as ModKey) ? m.abil || 'str' : undefined, type: e.target.value === 'resist' || e.target.value === 'wExtra' ? m.type || 'fuego' : undefined, dice: e.target.value === 'wExtra' ? m.dice || '1d6' : undefined })}>
                {(Object.keys(MOD_LABEL) as ModKey[]).map((k) => <option key={k} value={k}>{MOD_LABEL[k]}</option>)}</select></div>
            {needAbil(m.k) && <div className="field"><label htmlFor={'mi-ma' + i}>Característica</label>
              <select id={'mi-ma' + i} className="input" value={m.abil || 'str'} onChange={(e) => setMod(i, { abil: e.target.value as Abil })}>{ABILS.map((a) => <option key={a} value={a}>{ABIL_N[a]}</option>)}</select></div>}
            {m.k === 'wExtra' && <div className="field"><label htmlFor={'mi-md' + i}>Dados</label>
              <input id={'mi-md' + i} className="input" value={m.dice || ''} placeholder="1d6" aria-invalid={!!m.dice && !validDice(m.dice)} onChange={(e) => setMod(i, { dice: e.target.value })} /></div>}
            {m.k === 'resist' || m.k === 'wExtra'
              ? <div className="field"><label htmlFor={'mi-mt' + i}>Tipo de daño</label>
                <select id={'mi-mt' + i} className="input" value={m.type || 'fuego'} onChange={(e) => setMod(i, { type: e.target.value })}>{DMG_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}</select></div>
              : m.k === 'adv' ? null : <div className="field"><label htmlFor={'mi-mv' + i}>{m.k === 'abilSet' ? 'Valor' : 'Cantidad'}</label>
                <input id={'mi-mv' + i} type="number" className="input" value={m.v ?? ''} onChange={(e) => setMod(i, { v: e.target.value === '' ? undefined : parseInt(e.target.value, 10) })} /></div>}
            {m.k === 'ac' && <label className="check small"><input type="checkbox" checked={m.when === 'noArmor'} onChange={(e) => setMod(i, { when: e.target.checked ? 'noArmor' : undefined })} /> Solo sin armadura ni escudo</label>}
            <button className="btn small ghost" aria-label="Quitar efecto" onClick={() => setIt({ ...it, mods: it.mods.filter((_, j) => j !== i) })}>Quitar</button>
          </div>
        ))}
        <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={addMod}>+ Efecto</button>
        {wmod && <div className="field"><label htmlFor="mi-w">Arma de tu hoja</label>
          <select id="mi-w" className="input" value={it.weapon || ''} onChange={(e) => setIt({ ...it, weapon: e.target.value || undefined })}>
            <option value="">Elige un arma…</option>{weapons.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
          {!weapons.length && <span className="muted small">Añade antes el arma en «Equipo» de la hoja.</span>}</div>}
        {badExtra && <span className="warn small">El daño adicional necesita dados (1d6).</span>}
      </fieldset>
      <fieldset className="fs">
        <legend>Cargas o usos</legend>
        <div className="row3">
          <div className="field"><label htmlFor="mi-cm">Cargas</label>
            <input id="mi-cm" type="number" min={0} className="input" value={it.charges?.max ?? ''} placeholder="sin cargas" onChange={(e) => { const n = parseInt(e.target.value, 10); setIt({ ...it, charges: n > 0 ? { max: n, per: it.charges?.per ?? 'lr' } : undefined }); }} /></div>
          {it.charges && <div className="field"><label htmlFor="mi-cp">Se recuperan</label>
            <select id="mi-cp" className="input" value={it.charges.per} onChange={(e) => setIt({ ...it, charges: { max: it.charges!.max, per: e.target.value as 'lr' | 'sr' | '' } })}>
              <option value="lr">En descanso largo (al amanecer)</option><option value="sr">En descanso corto</option><option value="">No se recuperan</option></select></div>}
          {it.charges && <div className="field"><label htmlFor="mi-ro">Tirada al usarlo</label>
            <input id="mi-ro" className="input" value={it.roll || ''} placeholder="2d4+2" aria-invalid={badRoll} onChange={(e) => setIt({ ...it, roll: e.target.value })} /></div>}
        </div>
        {badRoll && <span className="warn small">Escribe dados como 2d4+2.</span>}
        {it.charges && <>
          <span className="muted small">Conjuros que lanza el objeto con sus cargas.</span>
          {it.d && <button className="btn small ghost" style={{ alignSelf: 'flex-start' }} onClick={() => { const f = detectItemSpells(it.d, spells, it.charges?.max); if (f.length) setIt({ ...it, spells: [...(it.spells || []).filter((s) => s.id && !f.some((x) => x.id === s.id)), ...f] }); }}>Buscar los conjuros en el texto</button>}
          {(it.spells || []).map((s, i) => (
            <div key={i} className="row3">
              <div className="field"><label htmlFor={'mi-sp' + i}>Conjuro</label>
                <select id={'mi-sp' + i} className="input" value={s.id} onChange={(e) => spellSet(i, { id: e.target.value })}>
                  <option value="">Elige…</option>{spells.map((x) => <option key={x.id} value={x.id}>{x.n}</option>)}</select></div>
              <div className="field"><label htmlFor={'mi-sc' + i}>Cargas por lanzamiento</label>
                <input id={'mi-sc' + i} type="number" min={0} className="input" value={s.cost} onChange={(e) => spellSet(i, { cost: Math.max(0, parseInt(e.target.value, 10) || 0) })} /></div>
              <button className="btn small ghost" aria-label="Quitar conjuro" onClick={() => setIt({ ...it, spells: (it.spells || []).filter((_, j) => j !== i) })}>Quitar</button>
            </div>
          ))}
          <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => setIt({ ...it, spells: [...(it.spells || []), { id: '', cost: 1 }] })}>+ Conjuro</button>
          <span className="muted small">Daño extra al impactar: sale como casilla en la ventana de daño del arma, en la misma tirada (se dobla en un crítico), y gasta las cargas.</span>
          {it.onHit ? (
            <div className="row3">
              <div className="field"><label htmlFor="mi-oh">Daño extra</label>
                <input id="mi-oh" className="input" value={it.onHit.dice} placeholder="2d10" aria-invalid={badHit} onChange={(e) => setIt({ ...it, onHit: { ...it.onHit!, dice: e.target.value } })} /></div>
              <div className="field"><label htmlFor="mi-ot">Tipo de daño</label>
                <select id="mi-ot" className="input" value={it.onHit.type || ''} onChange={(e) => setIt({ ...it, onHit: { ...it.onHit!, type: e.target.value } })}>
                  <option value="">Como el arma</option>{DMG_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}</select></div>
              <div className="field"><label htmlFor="mi-oc">Cargas que gasta</label>
                <input id="mi-oc" type="number" min={1} className="input" value={it.onHit.cost} onChange={(e) => setIt({ ...it, onHit: { ...it.onHit!, cost: Math.max(1, parseInt(e.target.value, 10) || 1) } })} /></div>
              <button className="btn small ghost" aria-label="Quitar daño extra al impactar" onClick={() => setIt({ ...it, onHit: undefined })}>Quitar</button>
            </div>
          ) : <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => setIt({ ...it, onHit: { dice: '1d6', type: 'necrótico', cost: 1 } })}>+ Daño extra al impactar</button>}
          {badHit && <span className="warn small">El daño extra necesita dados (2d10).</span>}
        </>}
      </fieldset>
      <div className="rollrow">
        <button className="btn small primary" disabled={!it.n.trim() || badRoll || badExtra || badHit || (!!it.pick && it.pick.sel == null)} onClick={() => onSave({ ...it, pick: undefined, n: it.n.trim(), roll: it.charges && it.roll?.trim() ? it.roll.trim() : undefined, spells: it.charges && it.spells?.some((s) => s.id) ? it.spells.filter((s) => s.id) : undefined, weapon: wmod ? it.weapon : undefined, onHit: it.charges && it.onHit?.dice.trim() ? { ...it.onHit, dice: it.onHit.dice.trim() } : undefined })}>Guardar</button>
        <button className="btn small ghost" onClick={onClose}>Cancelar</button>
      </div>
    </InfoDialog>
  );
}

/** Objetos mágicos del personaje: puestos y sintonizados cambian solos la CA, las salvaciones, las características y demás. */
export default function MagicItemsPanel({ c, set, spells, readOnly = false }: { c: Character; set: (patch: Partial<Character>) => void; spells: SpellOpt[]; readOnly?: boolean }) {
  const libItems = useLibrary((s) => s.items);
  const items = c.magicItems || [];
  const [form, setForm] = useState<MagicItem | null>(null);
  const [preset, setPreset] = useState('');
  const who = c.name || 'Personaje';
  const att = attunedCount(items);
  const save = (list: MagicItem[]) => set({ magicItems: list });
  const upd = (id: string, patch: Partial<MagicItem>) => save(items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const ifx = itemEffects(items);
  // con la CA o los PG fijados a mano (hoja importada), los objetos no los cambian
  const fixed = [(ifx.ac && c.ov.ac != null) && 'la CA', (ifx.hp && c.ov.hpMax != null) && 'los PG máximos', (ifx.init && c.ov.init != null) && 'la iniciativa', (ifx.speed && c.ov.speed != null) && 'la velocidad'].filter(Boolean) as string[];
  const useCharge = (i: MagicItem) => {
    const used = c.uses[itemKey(i)] || 0;
    set({ uses: { ...c.uses, [itemKey(i)]: used + 1 } });
    if (i.roll) useStore.getState().roll({ label: who + ' · ' + i.n, kind: 'free', who, parts: [{ expr: i.roll }] });
  };
  const controlsEl = readOnly ? null : (
    <div className="rollrow">
        <select className="input" style={{ maxWidth: 260 }} aria-label="Objeto de ejemplo" value={preset} onChange={(e) => { setPreset(''); const v = e.target.value; const p = v.startsWith('lib:') ? libItems.find((x) => x.id === v.slice(4)) : ITEM_PRESETS[Number(v)]; if (p) setForm(fromTemplate(p, v.startsWith('lib:'), spells, 'mi-' + uid())); }}>
          <option value="">Ejemplos…</option>
          {ITEM_PRESETS.map((p, i) => <option key={p.n} value={i}>{p.n}</option>)}
          {libItems.length > 0 && <optgroup label="De tu biblioteca">{libItems.map((x) => <option key={x.id} value={'lib:' + x.id}>{x.n}</option>)}</optgroup>}
        </select>
        <button className="btn small" title="Añade un objeto a mano o parte de un ejemplo: sus efectos (CA, salvaciones, características…) se suman solos mientras esté puesto y sintonizado" onClick={() => setForm(blank())}>+ Objeto</button>
    </div>
  );
  if (readOnly && !items.length) return null;
  return (
    <section className="panel" aria-label="Objetos mágicos" data-sec="rasgos">
      <div className="panel-head">
        <h3 className="eyebrow">Objetos mágicos</h3>
        {items.length === 0 ? (readOnly ? null : <button className="btn small" title="Añade un objeto a mano o parte de un ejemplo: sus efectos (CA, salvaciones, características…) se suman solos mientras esté puesto y sintonizado" onClick={() => setForm(blank())}>+ Objeto</button>) : <span className={att > ATTUNE_MAX ? 'chip-tag warn' : 'chip-tag'} title="Un personaje solo puede estar sintonizado con tres objetos a la vez">Sintonía {att}/{ATTUNE_MAX}</span>}
      </div>
      {items.length > 0 && controlsEl}
      {fixed.length > 0 && <p className="warn small" role="status" style={{ margin: 0 }}>Tienes {fixed.join(', ')} fijado(s) a mano en «Editar hoja»: los objetos no lo cambian. Quita el valor fijado para que se sume solo.</p>}
      {att > ATTUNE_MAX && <p className="warn small" role="status" style={{ margin: 0 }}>Estás sintonizado con más de tres objetos: las reglas no lo permiten.</p>}
      <ul className="pc-features grid acts">
        {items.map((i) => {
          const used = i.charges ? Math.min(i.charges.max, c.uses[itemKey(i)] || 0) : 0;
          const on = isActive(i);
          return (
            <li key={i.id}>
              <Card name={i.n} head={<>
                <span className="muted small">{KIND_LABEL[i.kind]} · {i.rarity}{i.attune ? ' · sintonía' : ''}</span>
                {i.mods.length > 0 && <span className="chip-tag" style={on ? undefined : { opacity: 0.55 }}>{i.mods.map(modText).join(' · ')}</span>}
                <span className="rollrow">
                  <label className="check small"><input type="checkbox" checked={i.worn} disabled={readOnly} aria-label={'Puesto: ' + i.n} onChange={(e) => upd(i.id, { worn: e.target.checked })} /> Puesto</label>
                  {i.attune && <label className="check small"><input type="checkbox" checked={i.attuned} disabled={readOnly || (!i.attuned && att >= ATTUNE_MAX)} aria-label={'Sintonizado: ' + i.n} onChange={(e) => upd(i.id, { attuned: e.target.checked })} /> Sintonizado</label>}
                </span>
                {i.charges && (
                  <span className="rollrow">
                    <Pips max={i.charges.max} used={used} label={'Cargas de ' + i.n} onSet={(v) => set({ uses: { ...c.uses, [itemKey(i)]: Math.max(0, Math.min(i.charges!.max, v)) } })} />
                    <button className="btn small" disabled={readOnly || used >= i.charges.max} onClick={() => useCharge(i)}>{i.roll ? 'Usar: tirar ' + i.roll : 'Usar (gasta una carga)'}</button>
                  </span>
                )}
                {!readOnly && <span className="rollrow">
                  <button className="btn small ghost" onClick={() => setForm(i)}>Editar</button>
                  <button className="btn small ghost" onClick={() => save(items.filter((x) => x.id !== i.id))}>Quitar</button>
                </span>}
              </>}>
                {i.d && <p className="pc-text">{plainText(i.d)}</p>}
                {i.charges && <p className="muted small">{i.charges.per === 'lr' ? 'Se recuperan en descanso largo.' : i.charges.per === 'sr' ? 'Se recuperan en descanso corto.' : 'No se recuperan.'}</p>}
              </Card>
            </li>
          );
        })}
      </ul>
      {form && <ItemForm key={form.id} item={form} isNew={!items.some((x) => x.id === form.id)} lib={libItems} weapons={c.weapons} spells={spells} onClose={() => setForm(null)} onSave={(it) => { save(items.some((x) => x.id === it.id) ? items.map((x) => (x.id === it.id ? it : x)) : [...items, it]); setForm(null); }} />}
    </section>
  );
}
