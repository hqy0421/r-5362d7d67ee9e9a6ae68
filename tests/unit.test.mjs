import { test } from 'node:test';
import assert from 'node:assert/strict';
import { documentById, editionById } from '../app/plan/catalog.mjs';
import { createLayout, cutPage, presentLayout, revisePage, shiftPage, toggleReading } from '../app/plan/layout.mjs';
import { frameUrl, parseDeskRoute, parseProofRoute, resumeUrl } from '../app/plan/routes.mjs';
import { adjustLayout, changeBoard, createDesk, selectProfile, startRun } from '../app/plan/session.mjs';
import { SampleLedger } from '../app/metrics/ledger.mjs';
import { compareRuns, removeAdvice, sheetCharge, summarizeRun } from '../app/metrics/budget.mjs';
import { deliveryReceipt, deliveryStatus } from '../app/handoff/model.mjs';
import { handoffHtml } from '../app/handoff/export.mjs';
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
    run: 'sample', resume: origin + '/?open=1', complete: true, budget: { remaining: 3202, spent: 27 },
    pages: [{ id: 'cover', folio: '01', title: '手册', stamp: 'P1', url: origin + '/proof/cover', edition: 'proof' }],
    notes: [{ source: 'cover', sourceSection: 'opening', text: 'A < B & C' }]
  };
  assert.match(handoffHtml(model), /双版 &amp; 对照/u);
  assert.match(handoffHtml(model), /A &lt; B &amp; C/u);
  assert.equal(deliveryReceipt(model).pages[0].edition, 'proof');
  assert.equal(deliveryStatus(model), '可交接');
});

test('legitimate local documents include section anchors and synthetic art with distinct revisions', () => {
  const proof = composeProof(documentById('cover'), editionById('amended'));
  assert.equal(proof.sections.length, 4);
  assert.equal(proof.sections[0].stamp, 'P2');
  assert.notDeepEqual(proofFigure('river', 'proof'), proofFigure('river', 'amended'));
  assert.equal(proofFigure('river', 'proof').subarray(1, 4).toString(), 'PNG');
  assert.equal(deliveryPlan('plate', { id: 'missing-art' }, 'proof').status, 404);
});
