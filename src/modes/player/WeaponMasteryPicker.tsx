import type { PlayerData } from '../../data/player';
import type { Character } from '../../engine/character';
import { chosenMastery, masteryChoices, masteryCount, MASTERY_KEY } from '../../engine/weaponMastery';
import { masteryText } from '../../engine/weaponRules';
import Picker from '../../shared/Picker';

/** Maestría con armas: con qué tipos de arma usa el personaje su propiedad de maestría (se cambia una tras un descanso largo). */
export default function WeaponMasteryPicker({ c, data, set }: { c: Character; data: PlayerData | null; set: (patch: Partial<Character>) => void }) {
  const n = masteryCount(c);
  if (!n || !data) return null;
  const opts = masteryChoices(c, data);
  const picked = chosenMastery(c);
  const setPicked = (v: string[]) => set({ choices: { ...(c.choices || {}), [MASTERY_KEY]: v } });
  const toggle = (name: string) => setPicked(picked.includes(name) ? picked.filter((x) => x !== name) : [...picked, name]);
  return (
    <Picker title={'Maestría con armas (' + picked.length + ' de ' + n + ') · cambia tras un descanso largo'} summary={picked.join(', ')}>
      <div className="chips">
        {opts.map((w) => {
          const on = picked.includes(w.n);
          return <button key={w.id} className={on ? 'chip on' : 'chip'} aria-pressed={on} disabled={!on && picked.length >= n} title={w.mastery + ': ' + masteryText(w.mastery)} onClick={() => toggle(w.n)}>{w.n} · {w.mastery}</button>;
        })}
      </div>
      {picked.length < n && <span className="muted small">Elige {n - picked.length} más: solo las armas elegidas usan su propiedad de maestría.</span>}
    </Picker>
  );
}
