import { editionById, profileById } from '../plan/catalog.mjs';
import { rowInLayout } from '../plan/layout.mjs';
import { resumeUrl } from '../plan/routes.mjs';
import { sheetCharge, summarizeRun } from '../metrics/budget.mjs';

function handoffPage(row, record, entry, pool) {
  const edition = editionById(row.revision);
  const position = pool.position(row.id);
  const charge = sheetCharge(entry);
  return {
    id: row.id,
    folio: row.folio,
    title: row.title,
    lane: row.lane,
    stock: row.stock,
    edition: edition.id,
    stamp: edition.stamp,
    ready: entry?.load !== null && entry?.load !== undefined,
    plate: entry?.plate ?? 'waiting',
    excerpt: pool.headline(row.id),
    section: position?.section ?? 'opening',
    sectionTitle: position?.title ?? '开页文字',
    url: record.address.href,
    bytes: charge.bytes
  };
}

export function compileDelivery(desk, pool, ledger, notes, origin) {
  const run = desk.currentRun;
  if (!run) return null;
  const mounted = pool.list(run.id);
  const pages = mounted.flatMap(record => {
    const row = rowInLayout(desk.layout, record.row.id);
    return row ? [handoffPage(row, record, ledger.current(run.id, row.id), pool)] : [];
  });
  const budget = summarizeRun(ledger.entries(run.id), desk.layout.board.budget);
  return {
    board: desk.layout.board,
    run: run.id,
    profile: profileById(run.profile).label,
    focus: desk.layout.focus,
    pages,
    notes,
    budget,
    resume: resumeUrl(origin, run.board, desk.layout.focus).href,
    complete: pages.length > 0 && pages.every(page => page.ready)
  };
}

export function deliveryStatus(model) {
  if (!model) return '先开始校阅';
  if (!model.complete) return '仍有校样未可读';
  if (model.budget.remaining < 0) return '可交接 · 已标注超额';
  return '可交接';
}

export function deliveryReceipt(model) {
  if (!model?.complete) return null;
  return {
    run: model.run,
    board: model.board.id,
    at: new Date().toISOString(),
    pages: model.pages.map(page => ({ id: page.id, edition: page.edition, section: page.section })),
    bytes: model.budget.spent,
    resume: model.resume
  };
}
