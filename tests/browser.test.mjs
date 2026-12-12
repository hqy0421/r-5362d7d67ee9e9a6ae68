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
    await page.click('#confirm-delivery');
    assert.match(await page.evaluate('document.querySelector("#last-receipt").textContent'), /已入册 2 页/u);
    console.log(chrome.version.product + ' · 双版 iframe 正文、资源记录及交接确认已核对');
    await page.close();
  } finally {
    try { await chrome?.close(); } finally { await site.close(); }
  }
});
