import { SECTIONS, documentById } from './catalog.mjs';
import { presentLayout } from './layout.mjs';

export function describeIntake(layout) {
  const planned = presentLayout(layout).map(row => {
    const document = documentById(row.id);
    return {
      id: row.id,
      title: row.title,
      folio: row.folio,
      position: row.number,
      stock: row.stock,
      revision: row.stamp,
      mode: row.reading === 'light' ? '轻读' : '常规',
      role: row.lane,
      plate: document.plate,
      art: document.plateName,
      measure: document.measure
    };
  });
  const groups = new Map();
  for (const row of planned) {
    if (!groups.has(row.plate)) groups.set(row.plate, []);
    groups.get(row.plate).push(row);
  }
  const shared = [...groups.values()].filter(rows => rows.length > 1).map(rows => ({
    name: rows[0].art,
    members: rows.map(row => row.folio + ' ' + row.title)
  }));
  return {
    name: layout.board.label,
    audience: layout.board.audience,
    budget: layout.board.budget,
    sections: SECTIONS.map(section => section.label),
    planned,
    shared
  };
}
