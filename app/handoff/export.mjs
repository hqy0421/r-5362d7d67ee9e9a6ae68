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
  'iframe{width:100%;height:340px;border:1px solid #babbac}';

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
