import { runScenarios } from './scenario.mjs';
import { wireReport } from './request-report.mjs';
import { action, badge, definitionList, element, empty, readableBytes, readableTime, table } from '../ui/dom.mjs';
import { billableResources, classifyResource, compareRuns, removeAdvice, summarizeRun } from './budget.mjs';
import { profileById } from '../plan/catalog.mjs';

function summaryView(summary, current) {
  return element('section', { classes: 'panel summary', 'aria-label': '运行概要' }, [
    element('h2', { text: '运行概要' }),
    definitionList([
      ['运行编号', current.id],
      ['启动情境', element('span', { id: 'run-profile', text: profileById(current.profile).label })],
      ['起步传输', element('span', { id: 'launch-bytes', data: { bytes: summary.spent }, text: readableBytes(summary.spent) })],
      ['预算余量', readableBytes(summary.remaining)],
      ['已可读 / 已采样', summary.ready + ' / ' + summary.sheets],
      ['画材及正文请求', String(summary.billable)],
      ['预算判断', badge(summary.status, summary.remaining < 0 ? 'warning' : 'ready')]
    ])
  ]);
}

function sheetView(summary) {
  const rows = summary.rows.map(({ entry, bytes, requests, fromCache }) => ({
    data: { sampledPage: entry.page, live: String(entry.live), bytes },
    values: [
      entry.title,
      entry.revision === 'proof' ? '初校' : '改校',
      entry.live ? '在阅' : '已离台',
      readableTime(entry.load),
      entry.plate === 'present' ? '画材已到' : entry.plate === 'missing' ? '画材缺件' : '等画材',
      readableBytes(bytes),
      requests,
      fromCache
    ]
  }));
  return element('section', { classes: 'panel', 'aria-label': '校样采样' }, [
    element('h2', { text: '校样采样' }),
    table(['校样', '版次', '状态', '首读', '图版', '传输', '资源条目', '缓存'], rows, '按校样')
  ]);
}

function comparisonView(comparison) {
  const children = [element('h2', { text: '上轮复样' })];
  children.push(element('p', {
    id: 'comparison-result',
    text: comparison.message,
    data: { compatible: String(comparison.compatible) }
  }));
  if (comparison.compatible) {
    children.push(definitionList([
      ['上一轮', readableBytes(comparison.earlier)],
      ['这一轮', readableBytes(comparison.later)],
      ['传输变化', readableBytes(comparison.byteDelta)]
    ]));
  }
  return element('section', { classes: 'panel comparison' }, children);
}

function resourcesView(entries) {
  const resourceLines = entries.flatMap(entry => billableResources(entry).map(row => ({
    data: { owner: entry.page, kind: classifyResource(row), bytes: row.transfer },
    values: [
      entry.title,
      classifyResource(row),
      row.status || '—',
      readableTime(row.start),
      readableTime(row.end),
      readableBytes(row.transfer),
      readableBytes(row.encoded)
    ]
  })));
  return element('section', { classes: 'panel resource-view' }, [
    element('h2', { text: '浏览器资源记录' }),
    resourceLines.length ? table(['文档', '资源', 'HTTP', '发出', '完成', '传输', '内容'], resourceLines, '浏览器资源记录')
      : empty('当前还没有到达的文档资源条目')
  ]);
}

function decisionsView(summary, entries, focus, commands) {
  const removal = removeAdvice(entries, focus);
  return element('section', { classes: 'panel decisions' }, [
    element('h2', { text: '开销复核' }),
    element('p', {
      id: 'removal-advice',
      data: { bytes: removal?.savings ?? '', page: removal?.page ?? '' },
      text: removal ? '若不再打开该页，预计节省 ' + readableBytes(removal.savings) : '先选中一份校样'
    }),
    action('按成本复查', {
      id: 'cost-inspect',
      classes: 'primary',
      disabled: !summary.mostCostly,
      data: { target: summary.mostCostly ?? '' }
    }, () => commands.inspect(summary.mostCostly)),
    action('读取请求账', { id: 'read-wire' }, commands.wire)
  ]);
}

export function metricsPanel(desk, ledger, wire, commands) {
  if (!desk.currentRun) return [element('h2', { text: '采样记录' }), empty('先在排校样页开始校阅')];
  const current = desk.currentRun;
  const entries = ledger.entries(current.id);
  const cap = desk.layout.board.budget;
  const summary = summarizeRun(entries, cap);
  const comparison = compareRuns(desk.previousRun, current, ledger, cap);
  const children = [
    summaryView(summary, current),
    runScenarios(desk.previousRun, current),
    sheetView(summary),
    element('div', { classes: 'panel-grid' }, [
      decisionsView(summary, entries, desk.layout.focus, commands),
      comparisonView(comparison)
    ]),
    resourcesView(entries)
  ];
  if (wire) children.push(wireReport(wire));
  return children;
}
