import { createLayout, cutPage, focusPage, revisePage, shiftPage, toggleReading } from './layout.mjs';
import { profileById } from './catalog.mjs';

export function createDesk(route) {
  return {
    layout: createLayout(route.board, route.focus),
    profile: 'standard',
    currentRun: null,
    previousRun: null,
    view: 'deck'
  };
}

export function changeBoard(desk, board) {
  return {
    ...desk,
    layout: createLayout(board),
    currentRun: null,
    previousRun: null
  };
}

export function startRun(desk, platform = globalThis) {
  const start = platform.performance.now();
  const id = platform.crypto.randomUUID().slice(0, 12);
  return {
    ...desk,
    previousRun: desk.currentRun,
    currentRun: {
      id,
      start,
      wallStart: new Date().toISOString(),
      profile: desk.profile,
      board: desk.layout.board.id,
      openingOrder: desk.layout.rows.map(row => row.id),
      editions: Object.fromEntries(desk.layout.rows.map(row => [row.id, row.revision])),
      reading: Object.fromEntries(desk.layout.rows.map(row => [row.id, row.reading]))
    }
  };
}

export function selectProfile(desk, profile) {
  return { ...desk, profile: profileById(profile).id };
}

export function adjustLayout(desk, page, operation, value) {
  switch (operation) {
    case 'focus': return { ...desk, layout: focusPage(desk.layout, page) };
    case 'remove': return { ...desk, layout: cutPage(desk.layout, page) };
    case 'move': return { ...desk, layout: shiftPage(desk.layout, page, value) };
    case 'revise': return { ...desk, layout: revisePage(desk.layout, page) };
    case 'reading': return { ...desk, layout: toggleReading(desk.layout, page) };
    default: return desk;
  }
}

export function displayView(desk, view) {
  return { ...desk, view };
}
