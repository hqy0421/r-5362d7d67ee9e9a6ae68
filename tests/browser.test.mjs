import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startDeskServer } from '../server/web.mjs';
import { launchChromium } from './chromium.mjs';

test('real Chromium reads a two-iframe proof, records resources and hands it off', { timeout: 42000 }, async () => {
  const site = await startDeskServer({ files: fileURLToPath(new URL('../dist', import.meta.url)) });
  let chrome;
  try {
    chrome = await launchChromium();
    const page = await chrome.page();
    await page.goto(site.origin + '/?board=parallel');
    await page.wait('document.querySelector("#start-run")?.textContent === "开始校阅"');
    await page.click('#start-run');
    await page.wait('[...document.querySelectorAll("iframe[data-proof]")].filter(f => f.contentDocument?.querySelector("#opening p")).length === 2');
    const read = await page.evaluate('document.querySelector("iframe[data-proof=cover]").contentDocument.querySelector("#opening p").getBoundingClientRect().width');
    assert.ok(read > 0);
    await page.click('[data-view=samples]');
    await page.wait('document.querySelectorAll("[data-owner][data-kind=text]").length === 2');
    await page.click('#read-wire');
    await page.wait('document.querySelector("[data-path=\\"/media/text/cover\\"]")?.dataset.result === "200"');
    await page.click('[data-view=handoff]');
    await page.wait('!document.querySelector("#confirm-delivery").disabled');
    await page.click('#confirm-delivery');
    await page.wait('document.querySelector("[data-receipt]")');
    assert.match(await page.evaluate('document.querySelector("[data-receipt]").cells[0].textContent'), /完整入册凭据/u);
    console.log(chrome.version.product + ' · 双版 iframe 正文、资源记录及交接确认已核对');
    await page.close();
  } finally {
    try { await chrome?.close(); } finally { await site.close(); }
  }
});

test('missing plates keep a checkable figure slot, allow text delivery and complete only for the same page and edition', { timeout: 60000 }, async () => {
  const site = await startDeskServer({ files: fileURLToPath(new URL('../dist', import.meta.url)) });
  let chrome;
  try {
    chrome = await launchChromium();
    const page = await chrome.page();
    await page.goto(site.origin + '/?board=foldout');
    await page.wait('document.querySelector("#start-run")');
    await page.evaluate('document.querySelector("#profile-select").value = "missing-art"; document.querySelector("#profile-select").dispatchEvent(new Event("change", { bubbles: true }))');
    await page.click('#start-run');

    // 正文可读，图位保留可核对的图号、图注、画面说明和重新取图入口。
    await page.wait('[...document.querySelectorAll("iframe[data-proof]")].filter(f => f.contentDocument?.querySelector("#opening p")).length === 3');
    await page.wait('[...document.querySelectorAll("iframe[data-proof]")].every(f => f.contentDocument?.querySelector("#plate-slot")?.dataset.result === "missing")', '缺件图位', 12000);
    const slotChecks = await page.evaluate(`(() => {
      const frame = document.querySelector('iframe[data-proof=cover]').contentDocument;
      const slot = frame.querySelector('#plate-slot');
      return {
        facts: [...slot.querySelectorAll('.plate-facts dt')].map(node => node.textContent),
        caption: frame.querySelector('#plate-caption').textContent,
        hasRetry: Boolean(slot.querySelector('.plate-retry')),
        body: Boolean(frame.querySelector('#opening p'))
      };
    })()`);
    assert.deepEqual(slotChecks.facts, ['图号', '版次', '图注', '画面说明']);
    assert.ok(slotChecks.caption.length > 0);
    assert.equal(slotChecks.hasRetry, true);
    assert.equal(slotChecks.body, true);

    // 缺图时不能完整入册，但可以先交文字并留下可重开的文字凭据。
    await page.click('[data-view=handoff]');
    await page.wait('document.querySelector("#confirm-text-delivery") && !document.querySelector("#confirm-text-delivery").disabled');
    assert.equal(await page.evaluate('document.querySelector("#confirm-delivery").disabled'), true);
    await page.click('#confirm-text-delivery');
    await page.wait('document.querySelector("[data-receipt]")');
    const receiptId = await page.evaluate('document.querySelector("[data-receipt]").dataset.receipt');
    await page.wait('document.getElementById("receipt-reopen")');
    assert.match(await page.evaluate('document.querySelector("#receipt-reopen .receipt-note").textContent'), /只确认当时交出的文字/u);
    const reopenedRows = await page.evaluate('document.querySelectorAll("#receipt-reopen tbody tr").length');
    assert.equal(reopenedRows, 3);

    // 图版到齐（常规情境重跑）：同页同版可补成完整交付。
    await page.click('[data-view=deck]');
    await page.evaluate('document.querySelector("#profile-select").value = "standard"; document.querySelector("#profile-select").dispatchEvent(new Event("change", { bubbles: true }))');
    await page.click('#start-run');
    await page.wait('[...document.querySelectorAll("iframe[data-proof]")].every(f => f.contentDocument?.querySelector("#plate-slot")?.dataset.result === "present")', '图版到齐', 12000);
    await page.click('[data-view=handoff]');
    await page.wait('!document.querySelector("#confirm-delivery").disabled', '完整入册可用', 12000);
    await page.click('#confirm-delivery');
    await page.wait('document.querySelectorAll("[data-receipt]").length === 2');
    assert.match(await page.evaluate(`[...document.querySelectorAll('[data-receipt]')].map(row => row.cells[0].textContent).join('|')`), /完整入册凭据/u);

    // 重开最初的文字凭据，仍只确认当时交出的文字。
    await page.evaluate(`document.querySelector('[data-reopen="${receiptId}"]').click()`);
    assert.match(await page.evaluate('document.querySelector("#receipt-reopen .receipt-note").textContent'), /只确认当时交出的文字/u);
    assert.match(await page.evaluate('document.querySelector("#receipt-reopen tbody .badge.warning")?.textContent ?? ""'), /仅交文字/u);

    // 换版后另一版到图，不能替原版凭据完成：重跑并把首页改成改校稿。
    await page.click('[data-view=deck]');
    await page.evaluate('document.querySelector("#profile-select").value = "missing-art"; document.querySelector("#profile-select").dispatchEvent(new Event("change", { bubbles: true }))');
    await page.click('#start-run');
    await page.wait('[...document.querySelectorAll("iframe[data-proof]")].length === 3');
    await page.evaluate(`document.querySelector('[data-page=cover] [data-action=revise]').click()`);
    await page.wait(`document.querySelector('iframe[data-proof=cover]')?.contentDocument?.querySelector('#edition')?.textContent.includes('改校')`, '换版完成', 12000);
    await page.evaluate('document.querySelector("#profile-select").value = "standard"; document.querySelector("#profile-select").dispatchEvent(new Event("change", { bubbles: true }))');
    await page.click('#start-run');
    await page.wait(`[...document.querySelectorAll('iframe[data-proof]')].every(f => f.contentDocument?.querySelector('#plate-slot')?.dataset.result === 'present')`, '另一版图到', 12000);
    await page.click('[data-view=handoff]');
    assert.equal(await page.evaluate('document.querySelector("#confirm-delivery").disabled'), true);
    assert.match(await page.evaluate('document.querySelector("#delivery-blockers li").textContent'), /另一版到图不能替它完成/u);
    console.log(chrome.version.product + ' · 缺件图位、文字交付凭据、同版补齐与异版拦截已核对');
    await page.close();
  } finally {
    try { await chrome?.close(); } finally { await site.close(); }
  }
});
