import { describeIntake } from '../plan/intake.mjs';
import { badge, definitionList, element, readableBytes, table } from './dom.mjs';

function intakeRows(plan) {
  return plan.planned.map(row => ({
    data: { intakePage: row.id },
    values: [
      row.position,
      row.folio,
      row.title,
      row.role,
      row.stock,
      badge(row.revision),
      row.mode,
      row.measure
    ]
  }));
}

function materialGroups(groups) {
  if (!groups.length) {
    return element('p', { text: '当前清单的图版各自独立。', classes: 'intake-context' });
  }
  return element('div', { classes: 'intake-material' }, [
    element('h3', { text: '同用图版' }),
    element('ul', {}, groups.map(group => element('li', {}, [
      element('strong', { text: group.name }),
      ' · ' + group.members.join('、')
    ])))
  ]);
}

export function intakePanel(layout, expanded) {
  const plan = describeIntake(layout);
  const outline = definitionList([
    ['校阅用途', plan.audience],
    ['运行开销限额', readableBytes(plan.budget)],
    ['通用段落', plan.sections.join('、')]
  ]);
  return element('details', { id: 'intake', classes: 'panel intake', open: expanded }, [
    element('summary', { text: '本桌校样计划 · ' + plan.planned.length + ' 叶' }),
    outline,
    table(['顺序', '页码', '校样', '版位', '用纸', '版次', '阅读', '排版'], intakeRows(plan), '本桌校样计划'),
    materialGroups(plan.shared)
  ]);
}
