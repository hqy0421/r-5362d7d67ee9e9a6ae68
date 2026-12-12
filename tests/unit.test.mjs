import { test } from 'node:test';
import assert from 'node:assert/strict';
import { documentById, editionById } from '../app/plan/catalog.mjs';
import { createLayout, cutPage, presentLayout, revisePage, shiftPage, toggleReading } from '../app/plan/layout.mjs';
import { frameUrl, parseDeskRoute, parseProofRoute, resumeUrl } from '../app/plan/routes.mjs';
import { adjustLayout, changeBoard, createDesk, selectProfile, startRun } from '../app/plan/session.mjs';
import { SampleLedger } from '../app/metrics/ledger.mjs';
import { compareRuns, removeAdvice, sheetCharge, summarizeRun } from '../app/metrics/budget.mjs';
import {
  canCompleteDelivery,
  canDeliverText,
  completionBlockers,
  deliveryReceipt,
  deliveryStatus,
  outstandingTextReceipts,
  textDeliveryReceipt
} from '../app/handoff/model.mjs';
import { handoffHtml, receiptHtml } from '../app/handoff/export.mjs';
import { NoteRegister, noteLocation } from '../app/notes/register.mjs';
import { composeProof } from '../server/proofs.mjs';
import { proofFigure } from '../server/figures.mjs';
import { deliveryPlan } from '../server/network.mjs';

const origin = 'http://127.0.0.1:8120';
const platform = {
  performance: { now: () => 100 },
  crypto: { randomUUID: () => 'sample-id-proof-variant' }
};

test('three valid work orders open at their lead proof by default', () => {
  assert.deepEqual(createLayout('foldout').rows.map(row => row.id), ['cover', 'fold', 'appendix']);
  assert.equal(createLayout('parallel').compare, true);
  assert.equal(createLayout('binding', 'cover').focus, 'fold');
});

test('same layouts can move, cut, select edition and reading independently', () => {
  const state = createLayout('foldout');
  const moved = shiftPage(state, 'fold', -1);
  const changed = revisePage(moved, 'appendix');
  const light = toggleReading(changed, 'appendix');
  assert.deepEqual(presentLayout(light).map(row => [row.id, row.stamp]), [
    ['fold', 'P1'], ['cover', 'P1'], ['appendix', 'P2']
  ]);
  assert.equal(light.rows[2].reading, 'light');
  assert.equal(cutPage(light, 'cover').focus, 'fold');
});

test('run freezes the chosen board, proof order, edition and scenario', () => {
  let desk = createDesk({ board: 'foldout' });
  desk = adjustLayout(desk, 'appendix', 'revise');
  desk = selectProfile(desk, 'slow-art');
  desk = startRun(desk, platform);
  desk = selectProfile(desk, 'missing-art');
  assert.equal(desk.currentRun.profile, 'slow-art');
  assert.equal(desk.currentRun.editions.appendix, 'amended');
  assert.equal(changeBoard(desk, 'parallel').currentRun, null);
});

test('proof and desk URLs contain recognized local scenario identifiers', () => {
  const desk = startRun(createDesk({ board: 'parallel' }), platform);
  const url = frameUrl(origin, desk.layout.rows[1], desk.currentRun);
  const proof = parseProofRoute(url);
  assert.equal(proof.page.id, 'wide');
  assert.equal(proof.run, desk.currentRun.id);
  assert.deepEqual(parseDeskRoute(resumeUrl(origin, 'parallel', 'wide')), {
    board: 'parallel', focus: 'wide', autoStart: true
  });
});

test('ledger joins independent proof document lifetimes by sequence', () => {
  const desk = startRun(createDesk({ board: 'foldout' }), platform);
  const ledger = new SampleLedger(1000);
  const record = { row: desk.layout.rows[0], sequence: 1, run: desk.currentRun };
  ledger.begin(desk.currentRun);
  ledger.record(record, { type: 'mount', childNow: 1101 });
  ledger.record(record, { type: 'load', childNow: 1110 });
  ledger.record(record, { type: 'body', childNow: 1190 });
  assert.equal(ledger.current(desk.currentRun.id, 'cover').body, 90);
  ledger.record(record, { type: 'remove', childNow: 1220 });
  assert.equal(ledger.current(desk.currentRun.id, 'cover'), undefined);
  assert.equal(ledger.entries(desk.currentRun.id)[0].removed, 120);
});

function billingEntry({ page, bytes }) {
  return {
    page, live: true, load: 30, resources: [
      { name: origin + '/app/shared.mjs', transfer: 22, encoded: 15 },
      { name: origin + '/media/text/' + page, transfer: bytes, encoded: bytes - 10 }
    ]
  };
}

test('budget uses browser transfer bytes for proof payloads', () => {
  const entries = [billingEntry({ page: 'cover', bytes: 5000 }), billingEntry({ page: 'fold', bytes: 2500 })];
  assert.equal(sheetCharge(entries[0]).requests, 1);
  assert.equal(summarizeRun(entries, 8000).remaining, 500);
  assert.equal(summarizeRun(entries, 6000).mostCostly, 'cover');
  assert.equal(removeAdvice(entries, 'fold').savings, 2500);
});

test('samples from different proof desks cannot be directly compared', () => {
  const ledger = { entries: () => [billingEntry({ page: 'cover', bytes: 5000 })] };
  assert.equal(compareRuns({ board: 'parallel' }, { board: 'foldout' }, ledger, 9000).compatible, false);
  assert.equal(compareRuns(null, { board: 'foldout' }, ledger, 9000).compatible, false);
});

test('notes stay local to their own desk and expose the folio pair', () => {
  const backing = new Map();
  const notes = new NoteRegister({ getItem: key => backing.get(key), setItem: (...values) => backing.set(...values) });
  const note = notes.add('parallel', { source: 'cover', other: 'wide', text: '复核页眉', sourcePosition: { section: 'opening' } });
  assert.match(noteLocation(note), /手册正面.*展板宽版/u);
  assert.equal(notes.read('foldout').length, 0);
  notes.remove('parallel', note.id);
  assert.equal(notes.read('parallel').length, 0);
});

test('handoff serialization escapes the title and note content', () => {
  const model = {
    board: { id: 'parallel', label: '双版 & 对照', workOrder: '校阅' },
    run: 'sample', resume: origin + '/?open=1', textReady: true, platesComplete: true,
    missingPlates: [], complete: true, budget: { remaining: 3202, spent: 27 },
    pages: [{ id: 'cover', folio: '01', title: '手册', stamp: 'P1', url: origin + '/proof/cover', edition: 'proof', ready: true, plateComplete: true, plate: 'present' }],
    notes: [{ source: 'cover', sourceSection: 'opening', text: 'A < B & C' }]
  };
  assert.match(handoffHtml(model), /双版 &amp; 对照/u);
  assert.match(handoffHtml(model), /A &lt; B &amp; C/u);
  assert.equal(deliveryStatus(model), '可完整交接');
});

function deliveryFixture({ plate = 'missing', edition = 'proof', stamp = 'P1' } = {}) {
  const page = {
    id: 'cover', folio: '01', title: '展陈手册正面', lane: '正面', stock: '纸',
    edition, editionLabel: edition === 'proof' ? '初校' : '改校', stamp,
    ready: true, plate, plateComplete: plate === 'present',
    section: 'opening', sectionTitle: '开页文字', url: origin + '/proof/cover', bytes: 1200
  };
  return {
    board: { id: 'foldout', label: '三折页校样' },
    run: 'run-missing-art', profile: '图版缺件', focus: 'cover',
    pages: [page], notes: [], missingPlates: plate === 'present' ? [] : [{ id: 'cover', title: page.title, edition, stamp }],
    textReady: true, platesComplete: plate === 'present', complete: plate === 'present',
    budget: { remaining: 1000, spent: 1200 },
    resume: origin + '/?board=foldout&open=1'
  };
}

test('missing plates still allow a text delivery with a reopenable text-only receipt', () => {
  const model = deliveryFixture();
  assert.equal(canDeliverText(model), true);
  assert.equal(canCompleteDelivery(model), false);
  assert.match(deliveryStatus(model), /可先交文字/u);
  const at = new Date('2026-12-12T08:00:00.000Z');
  const receipt = textDeliveryReceipt(model, at);
  assert.equal(receipt.kind, 'text');
  assert.equal(receipt.pages[0].plateState, 'missing');
  assert.equal(deliveryReceipt(model, [receipt], at), null);
  const saved = receiptHtml(receipt);
  assert.match(saved, /文字交付凭据/u);
  assert.match(saved, /图版未到 · 仅交文字/u);
  assert.match(saved, /只确认交出当时的文字/u);
});

test('the same page and edition with its plate present completes the text delivery', () => {
  const missing = deliveryFixture();
  const at = new Date('2026-12-12T08:00:00.000Z');
  const text = textDeliveryReceipt(missing, at);
  const arrived = deliveryFixture({ plate: 'present' });
  assert.deepEqual(completionBlockers(arrived, [text]), []);
  assert.equal(canCompleteDelivery(arrived), true);
  const complete = deliveryReceipt(arrived, [text], new Date('2026-12-12T09:00:00.000Z'));
  assert.equal(complete.kind, 'complete');
  assert.deepEqual(complete.completesTextReceipts, [text.id]);
  // 重开最初凭据，内容仍是当时交出的文字，不随后续到图改变。
  assert.equal(text.pages[0].plateState, 'missing');
  assert.match(receiptHtml(text), /图版未到 · 仅交文字/u);
});

test('a plate arriving for another edition cannot complete the original text receipt', () => {
  const missing = deliveryFixture();
  const text = textDeliveryReceipt(missing, new Date('2026-12-12T08:00:00.000Z'));
  const otherEdition = deliveryFixture({ plate: 'present', edition: 'amended', stamp: 'P2' });
  const blockers = completionBlockers(otherEdition, [text]);
  assert.equal(blockers.length, 1);
  assert.match(blockers[0].reason, /另一版到图不能替它完成/u);
  assert.equal(deliveryReceipt(otherEdition, [text]), null);
  assert.match(deliveryStatus(otherEdition, [text]), /按原凭据版次完成/u);
});

test('text receipts stay outstanding on the same board across runs until full delivery', () => {
  const model = deliveryFixture();
  const text = textDeliveryReceipt(model, new Date('2026-12-12T08:00:00.000Z'));
  assert.equal(outstandingTextReceipts(model, [text]).length, 1);
  const nextRun = { ...model, run: 'run-later' };
  assert.equal(outstandingTextReceipts(nextRun, [text]).length, 1);
  const otherBoard = { ...model, board: { id: 'parallel', label: '双版对照' } };
  assert.equal(outstandingTextReceipts(otherBoard, [text]).length, 0);
  const arrived = deliveryFixture({ plate: 'present' });
  const complete = deliveryReceipt(arrived, [text], new Date('2026-12-12T09:00:00.000Z'));
  assert.equal(outstandingTextReceipts(arrived, [text, complete]).length, 1);
  assert.equal(outstandingTextReceipts(arrived, [complete]).length, 0);
});

test('text delivery stays blocked while the body itself is not readable', () => {
  const model = deliveryFixture();
  model.textReady = false;
  model.pages[0].ready = false;
  assert.equal(canDeliverText(model), false);
  assert.equal(textDeliveryReceipt(model), null);
  assert.match(deliveryStatus(model), /正文未可读/u);
});

test('legitimate local documents include section anchors and synthetic art with distinct revisions', () => {
  const proof = composeProof(documentById('cover'), editionById('amended'));
  assert.equal(proof.sections.length, 4);
  assert.equal(proof.sections[0].stamp, 'P2');
  assert.notDeepEqual(proofFigure('river', 'proof'), proofFigure('river', 'amended'));
  assert.equal(proofFigure('river', 'proof').subarray(1, 4).toString(), 'PNG');
  assert.equal(deliveryPlan('plate', { id: 'missing-art' }, 'proof').status, 404);
});
