import { boardById, documentById, editionById } from './catalog.mjs';

function pageRow(id, lane, index) {
  const document = documentById(id);
  if (!document) throw new Error('Unknown proof ' + id);
  return {
    id,
    lane,
    assignedNumber: index + 1,
    title: document.title,
    folio: document.folio,
    format: document.format,
    stock: document.stock,
    revision: 'proof',
    detail: document.blurb,
    reading: 'normal'
  };
}

export function createLayout(boardId, selectedPage) {
  const board = boardById(boardId);
  const rows = board.pages.map((id, index) => pageRow(id, board.lanes[index], index));
  const focus = rows.some(row => row.id === selectedPage) ? selectedPage : board.lead;
  return { board, rows, focus, compare: board.id === 'parallel' };
}

export function revisePage(layout, pageId) {
  return {
    ...layout,
    rows: layout.rows.map(row => row.id !== pageId ? row : {
      ...row,
      revision: row.revision === 'proof' ? 'amended' : 'proof'
    })
  };
}

export function shiftPage(layout, pageId, offset) {
  const oldIndex = layout.rows.findIndex(row => row.id === pageId);
  const newIndex = oldIndex + offset;
  if (oldIndex < 0 || newIndex < 0 || newIndex >= layout.rows.length) return layout;
  const rows = layout.rows.slice();
  const [row] = rows.splice(oldIndex, 1);
  rows.splice(newIndex, 0, row);
  return { ...layout, rows };
}

export function cutPage(layout, pageId) {
  if (layout.rows.length < 2 || !layout.rows.some(row => row.id === pageId)) return layout;
  const rows = layout.rows.filter(row => row.id !== pageId);
  const focus = layout.focus === pageId ? rows[0].id : layout.focus;
  return { ...layout, rows, focus };
}

export function focusPage(layout, pageId) {
  if (!layout.rows.some(row => row.id === pageId)) return layout;
  return { ...layout, focus: pageId };
}

export function toggleReading(layout, pageId) {
  return {
    ...layout,
    rows: layout.rows.map(row => row.id !== pageId ? row : {
      ...row,
      reading: row.reading === 'normal' ? 'light' : 'normal'
    })
  };
}

export function presentLayout(layout) {
  return layout.rows.map((row, index) => ({
    ...row,
    number: index + 1,
    stamp: editionById(row.revision).stamp,
    lead: index === 0,
    focused: layout.focus === row.id,
    canMoveEarlier: index > 0,
    canMoveLater: index < layout.rows.length - 1,
    canRemove: layout.rows.length > 1
  }));
}

export function rowInLayout(layout, id) {
  return layout.rows.find(row => row.id === id);
}
