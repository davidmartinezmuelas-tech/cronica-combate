import { describe, expect, it } from 'vitest';
import { actionKindOf } from '../engine/actionKind';

describe('acción adicional o reacción de un rasgo', () => {
  it('Intervención divina es una acción de Magia, no una reacción', () => {
    const t = 'Puedes invocar a tu deidad o panteón para que intervenga en tu favor. Como una acción de Magia, elige cualquier Lista de conjuros de clérigo de nivel 5 o inferior que no requiera una Reacción para lanzarse. Como parte de la misma acción, lanzas ese conjuro sin gastar un espacio de conjuro.';
    expect(actionKindOf(t)).toBeNull();
  });
  it('lo que sí es una reacción o una acción adicional se sigue detectando', () => {
    expect(actionKindOf('Cuando una criatura te ataque, puedes usar tu reacción para imponerle desventaja.')).toBe('reaction');
    expect(actionKindOf('Como una acción adicional, te mueves.')).toBe('bonus');
  });
});
