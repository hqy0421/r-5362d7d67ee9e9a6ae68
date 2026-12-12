import { noteLocation } from '../notes/register.mjs';

function escape(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function pageBlock(page) {
  const heading = '<h2>' + escape(page.folio + ' · ' + page.title + ' · ' + page.stamp) + '</h2>';
  const context = '<p>' + escape([page.lane, page.sectionTitle, page.stock].join(' · ')) + '</p>';
  const reader = '<iframe title="' + escape(page.title) + '" src="' + escape(page.url) + '"></iframe>';
  return '<article>' + heading + context + reader + '</article>';
}

function notesBlock(notes) {
  if (!notes.length) return '';
  const entries = notes.map(note => '<li><strong>' + escape(noteLocation(note)) + '</strong> ' +
    escape(note.text) + '</li>');
  return '<section><h2>校阅笔记</h2><ul>' + entries.join('') + '</ul></section>';
}

const format = 'body{font:16px system-ui;margin:3rem auto;max-width:60rem;color:#213539;padding:0 1rem}' +
  'article{padding-block:1rem;border-top:1px solid #babbac}' +
  'iframe{width:100%;height:340px;border:1px solid #babbac}' +
  'table{border-collapse:collapse;width:100%;margin-block:1rem}td,th{border:1px solid #babbac;padding:.4rem}' +
  '.note{color:#855039}';

export function handoffHtml(model) {
  const title = '校样交接 · ' + model.board.label;
  return '<!doctype html><html lang="zh-CN"><meta charset="UTF-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + escape(title) + '</title><style>' + format + '</style><body>' +
    '<h1>' + escape(title) + '</h1><p>' + escape(model.board.workOrder) + '</p>' +
    '<p><a href="' + escape(model.resume) + '">在工作台继续</a></p>' +
    model.pages.map(pageBlock).join('') + notesBlock(model.notes) +
    '</body></html>';
}

export function saveHandoff(model) {
  const content = new Blob([handoffHtml(model)], { type: 'text/html; charset=utf-8' });
  const href = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = href;
  link.download = 'proof-' + model.board.id + '-' + model.run + '.html';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

function receiptTitle(receipt) {
  return receipt.kind === 'text' ? '文字交付凭据' : '完整入册凭据';
}

export function receiptHtml(receipt) {
  const title = receiptTitle(receipt) + ' · ' + receipt.boardLabel;
  const rows = receipt.pages.map(page =>
    '<tr><td>' + escape(page.folio ?? '—') + '</td><td>' + escape(page.title ?? page.id) + '</td>' +
    '<td>' + escape(page.stamp ?? page.edition) + '</td><td>' + escape(page.sectionTitle ?? page.section) + '</td>' +
    '<td>' + escape(receipt.kind === 'text'
      ? (page.plateState === 'present' ? '图版已到' : '图版未到 · 仅交文字')
      : '图文完整') + '</td></tr>').join('');
  const note = receipt.kind === 'text'
    ? '本凭据只确认交出当时的文字内容；同页同版图版到齐后另补完整交付，重开本凭据内容不变。'
    : '同页同版图版到齐后补齐的完整入册凭据。';
  return '<!doctype html><html lang="zh-CN"><meta charset="UTF-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + escape(title) + '</title><style>' + format + '</style><body>' +
    '<h1>' + escape(title) + '</h1>' +
    '<p class="note">' + escape(note) + '</p>' +
    '<p>凭据编号：' + escape(receipt.id) + '<br>运行批次：' + escape(receipt.run) +
    '<br>交出时间：' + escape(receipt.at) + '</p>' +
    '<table><thead><tr><th>页码</th><th>校样</th><th>版次</th><th>段落</th><th>交付范围</th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table>' +
    (receipt.completesTextReceipts?.length
      ? '<p>补齐文字凭据：' + escape(receipt.completesTextReceipts.join('、')) + '</p>'
      : '') +
    '<p><a href="' + escape(receipt.resume) + '">在工作台继续</a></p>' +
    '</body></html>';
}

export function saveReceipt(receipt) {
  const content = new Blob([receiptHtml(receipt)], { type: 'text/html; charset=utf-8' });
  const href = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = href;
  link.download = receipt.kind + '-' + receipt.board + '-' + receipt.run + '.html';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
