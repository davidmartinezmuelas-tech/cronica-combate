import type { Character } from './character';
import { grantedFeats } from './subclassChoices';
import { norm } from './util';

/** ¿El texto de la dote dice que se puede escoger más de una vez? («Repetible. Puedes escoger esta dote más de una vez») */
export const isRepeatable = (text: string) => /repetible|m[aá]s de una vez|repeatable|more than once/i.test(text);

/** Cuántas veces tiene la dote (las que eligió y las que dan otros rasgos, como las Lecciones de los Primeros). */
export const featCount = (c: Pick<Character, 'feats' | 'choices'>, name: string) => [...c.feats, ...grantedFeats(c)].filter((f) => norm(f) === norm(name)).length;

/** Cuántas veces tiene Iniciado en la magia. */
export const miCount = (c: Pick<Character, 'feats' | 'choices'>) => [...c.feats, ...grantedFeats(c)].filter((f) => /^iniciado en la magia|^magic initiate/i.test(f)).length;

/** Clave de lo que se elige en la repetición `i` (0 = la primera) de una dote repetible: la base, la base.2, la base.3… */
export const instKey = (base: string, i: number) => (i ? base + '.' + (i + 1) : base);

export const isSkilled = (name: string) => ['habil', 'habilidoso', 'skilled'].includes(norm(name));

/** Quita la repetición `i` de una dote: las elecciones de las siguientes suben un puesto. */
export function dropInstance(choices: Record<string, string[]>, base: string, i: number, total: number): Record<string, string[]> {
  const out = { ...choices };
  for (let k = i; k < total; k++) {
    const next = out[instKey(base, k + 1)];
    if (next) out[instKey(base, k)] = next;
    else delete out[instKey(base, k)];
  }
  delete out[instKey(base, total - 1)];
  return out;
}
