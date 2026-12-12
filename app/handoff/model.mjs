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
    editionLabel: edition.label,
    stamp: edition.stamp,
    ready: entry?.load !== null && entry?.load !== undefined,
    plate: entry?.plate ?? 'waiting',
    plateComplete: entry?.plate === 'present',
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
  const textReady = pages.length > 0 && pages.every(page => page.ready);
  const platesComplete = pages.every(page => page.plateComplete);
  const missingPlates = pages.filter(page => !page.plateComplete)
    .map(page => ({ id: page.id, title: page.title, edition: page.edition, stamp: page.stamp }));
  return {
    board: desk.layout.board,
    run: run.id,
    profile: profileById(run.profile).label,
    focus: desk.layout.focus,
    pages,
    notes,
    budget,
    resume: resumeUrl(origin, run.board, desk.layout.focus).href,
    textReady,
    platesComplete,
    missingPlates,
    complete: textReady && platesComplete
  };
}

// 文字交付：正文均可读即可，缺图不挡文字先交。
export function canDeliverText(model) {
  return Boolean(model?.textReady);
}

// 完整交付：同页同版的图版必须到齐。
export function canCompleteDelivery(model) {
  return Boolean(model?.textReady && model.platesComplete);
}

// 既有文字凭据要补成完整交付时，逐页核对页与版次；另一版到图不能替它完成。
export function completionBlockers(model, textReceipts) {
  if (!model) return [];
  const outstanding = textReceipts.filter(receipt => receipt.kind === 'text');
  const blockers = [];
  for (const receipt of outstanding) {
    for (const delivered of receipt.pages) {
      const current = model.pages.find(page => page.id === delivered.id);
      if (!current) {
        blockers.push({ receipt: receipt.id, id: delivered.id, reason: '该页已不在当前校样台' });
        continue;
      }
      if (current.edition !== delivered.edition) {
        blockers.push({
          receipt: receipt.id,
          id: delivered.id,
          reason: '文字按 ' + delivered.stamp + ' 版交出，当前为 ' + current.stamp + ' 版，另一版到图不能替它完成'
        });
        continue;
      }
      if (!current.plateComplete) {
        blockers.push({ receipt: receipt.id, id: delivered.id, reason: '同版图版仍未到齐' });
      }
    }
  }
  return blockers;
}

// 文字凭据在同一校样台内跨运行保留：后续运行同页同版到图时，仍可找到要补齐的原凭据。
export function outstandingTextReceipts(model, receipts) {
  if (!model) return [];
  const live = new Set(model.pages.map(page => page.id));
  return receipts.filter(receipt => receipt.kind === 'text' &&
    receipt.board === model.board.id && receipt.pages.some(page => live.has(page.id)));
}

export function deliveryStatus(model, receipts = []) {
  if (!model) return '先开始校阅';
  const blockers = completionBlockers(model, receipts);
  if (canCompleteDelivery(model) && blockers.length === 0) {
    return model.budget.remaining < 0 ? '可完整交接 · 已标注超额' : '可完整交接';
  }
  if (canDeliverText(model)) {
    if (blockers.length > 0) return '可先交文字 · 图版补齐后按原凭据版次完成';
    if (model.missingPlates.length > 0) return '可先交文字 · 仍有图版未到';
    return '可先交文字';
  }
  return '仍有校样正文未可读';
}

function receiptBase(model, kind, now) {
  return {
    id: 'receipt-' + model.run + '-' + kind + '-' + now.getTime(),
    kind,
    run: model.run,
    board: model.board.id,
    boardLabel: model.board.label,
    at: now.toISOString(),
    bytes: model.budget.spent,
    resume: model.resume
  };
}

// 文字交付凭据：只固化当时交出的文字，重开仍只确认这些内容。
export function textDeliveryReceipt(model, now = new Date()) {
  if (!canDeliverText(model)) return null;
  return {
    ...receiptBase(model, 'text', now),
    pages: model.pages.map(page => ({
      id: page.id,
      folio: page.folio,
      title: page.title,
      edition: page.edition,
      stamp: page.stamp,
      section: page.section,
      sectionTitle: page.sectionTitle,
      plateState: page.plate,
      url: page.url
    }))
  };
}

// 完整交付凭据：同页同版图版到齐后才成立，并注明它补齐了哪份文字凭据。
export function deliveryReceipt(model, textReceipts = [], now = new Date()) {
  if (!canCompleteDelivery(model)) return null;
  const blockers = completionBlockers(model, textReceipts);
  if (blockers.length > 0) return null;
  const closed = outstandingTextReceipts(model, textReceipts)
    .filter(receipt => receipt.pages.every(delivered =>
      model.pages.find(page => page.id === delivered.id && page.edition === delivered.edition && page.plateComplete)))
    .map(receipt => receipt.id);
  return {
    ...receiptBase(model, 'complete', now),
    completesTextReceipts: closed,
    pages: model.pages.map(page => ({ id: page.id, edition: page.edition, section: page.section }))
  };
}
