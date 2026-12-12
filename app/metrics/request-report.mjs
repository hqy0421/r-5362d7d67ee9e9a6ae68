import { documentById } from '../plan/catalog.mjs';
import { badge, definitionList, element, empty, readableBytes, readableTime, table } from '../ui/dom.mjs';

const kinds = new Map([
  ['text', '校样正文'],
  ['plate', '图版'],
  ['detail', '高清原件'],
  ['overlay', '校勘附件'],
  ['proof', '阅读页']
]);

function requestDestination(path) {
  const parts = path.split('/');
  if (parts[1] === 'media') return { page: parts[3], kind: parts[2] };
  return { page: parts[2], kind: parts[1] };
}

function requestState(row) {
  if (row.endMs === null) return 'pending';
  if (row.result === 'interrupted') return 'interrupted';
  return row.result >= 400 ? 'failed' : 'finished';
}

function labelFor(state, result) {
  switch (state) {
    case 'pending': return '传输中';
    case 'interrupted': return '连接已结束';
    case 'failed': return '缺件 · ' + result;
    default: return '已发送 · ' + result;
  }
}

function summarizeGroup(group) {
  const states = { pending: 0, finished: 0, failed: 0, interrupted: 0 };
  let bytes = 0;
  let elapsed = 0;
  for (const row of group) {
    states[row.state] += 1;
    bytes += row.written;
    if (row.endMs !== null) elapsed = Math.max(elapsed, row.endMs - row.startMs);
  }
  return { states, count: group.length, bytes, elapsed };
}

export function indexWireReport(requests) {
  const byPage = new Map();
  const byKind = new Map();
  const normalized = requests.map(row => {
    const destination = requestDestination(row.path);
    return { ...row, ...destination, state: requestState(row) };
  });
  for (const row of normalized) {
    if (!byPage.has(row.page)) byPage.set(row.page, []);
    byPage.get(row.page).push(row);
    if (!byKind.has(row.kind)) byKind.set(row.kind, []);
    byKind.get(row.kind).push(row);
  }
  return { normalized, byPage, byKind, summary: summarizeGroup(normalized) };
}

function statusText(summary) {
  return [
    '完成 ' + summary.states.finished,
    '传输中 ' + summary.states.pending,
    '缺件 ' + summary.states.failed,
    '结束 ' + summary.states.interrupted
  ].join(' · ');
}

function requestSummary(summary) {
  return definitionList([
    ['实取记录', String(summary.count)],
    ['服务端已发', readableBytes(summary.bytes)],
    ['状态分布', statusText(summary)],
    ['单请求最长经过', readableTime(summary.elapsed)]
  ]);
}

function kindSummary(byKind) {
  const rows = [...byKind].map(([kind, records]) => {
    const summary = summarizeGroup(records);
    return {
      data: { requestKind: kind },
      values: [
        kinds.get(kind) ?? kind,
        statusText(summary),
        readableBytes(summary.bytes),
        readableTime(summary.elapsed)
      ]
    };
  });
  return table(['材料', '状态', '已发', '最长经过'], rows, '按材料查看请求账');
}

function requestTable(rows, label) {
  const groupedRows = rows.map(row => {
    const title = kinds.get(row.kind) ?? row.kind;
    const tone = row.state === 'finished' ? 'ready' : row.state === 'pending' ? 'neutral' : 'warning';
    return {
      data: { path: row.path, result: String(row.result), requestId: row.id },
      values: [
        title,
        badge(labelFor(row.state, row.result), tone),
        row.revision === 'amended' ? '改校' : '初校',
        readableTime(row.startMs),
        readableTime(row.endMs),
        readableBytes(row.written)
      ]
    };
  });
  return table(['材料', '结束状态', '版次', '开始', '结束', '已发数据'], groupedRows, label);
}

function proofRequestGroup(page, requests) {
  const document = documentById(page);
  const label = document?.title ?? page;
  const summary = summarizeGroup(requests);
  return element('details', {
    classes: 'request-group',
    open: true,
    data: { wirePage: page }
  }, [
    element('summary', { text: label + ' · ' + statusText(summary) }),
    requestTable(requests, label + '的服务请求')
  ]);
}

export function wireReport(requests) {
  const report = indexWireReport(requests);
  const title = element('h2', { text: '本地服务请求账' });
  const context = element('p', {
    text: '由本地服务记账。连接和数据列用于核对在途与缺件，计时从服务启动开始。',
    classes: 'request-context'
  });
  if (!requests.length) return element('section', { classes: 'panel' }, [title, context, empty('本轮还没有服务记录')]);
  return element('section', { classes: 'panel request-report' }, [
    title,
    context,
    requestSummary(report.summary),
    kindSummary(report.byKind),
    ...[...report.byPage].map(([page, group]) => proofRequestGroup(page, group))
  ]);
}
