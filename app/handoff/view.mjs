import { deliveryReceipt, deliveryStatus } from './model.mjs';
import { action, badge, definitionList, element, empty, readableBytes, table } from '../ui/dom.mjs';

function readyRows(model) {
  return model.pages.map(page => ({
    data: { delivered: page.id, edition: page.edition, ready: String(page.ready) },
    values: [
      page.folio,
      page.title,
      page.lane,
      page.stamp,
      page.sectionTitle,
      badge(page.ready ? '可读' : '等校样', page.ready ? 'ready' : 'neutral'),
      readableBytes(page.bytes)
    ]
  }));
}

function header(model) {
  return element('section', { classes: 'panel handoff-summary' }, [
    element('h2', { text: '交接台' }),
    definitionList([
      ['校样台', model.board.label],
      ['采样情境', model.profile],
      ['交接状态', element('span', { text: deliveryStatus(model), id: 'handoff-state' })],
      ['本桌已记传输', readableBytes(model.budget.spent)],
      ['已列校样', String(model.pages.length)],
      ['笔记', String(model.notes.length)]
    ])
  ]);
}

function deliveryActions(model, receipt, commands) {
  const resume = element('input', {
    readOnly: true,
    value: model.resume,
    id: 'resume-url',
    'aria-label': '交接续读地址'
  });
  const copy = action('复制续读地址', { id: 'copy-resume' }, async () => {
    try {
      await navigator.clipboard.writeText(model.resume);
      commands.tell('续读地址已复制');
    } catch {
      resume.select();
      commands.tell('续读地址已选中');
    }
  });
  return element('div', { classes: 'panel handoff-actions' }, [
    element('h2', { text: '交给下一班' }),
    element('p', { text: '在新窗口打开续读地址，或留存当前交接清单。' }),
    element('div', { classes: 'resume-control' }, [resume, copy]),
    element('div', { classes: 'delivery-actions' }, [
      action('确认入册', { id: 'confirm-delivery', classes: 'primary', disabled: !model.complete }, () => {
        const next = deliveryReceipt(model);
        if (next) commands.confirm(next);
      }),
      action('保存校样清单', { id: 'save-handoff' }, () => commands.export(model))
    ]),
    receipt?.run === model.run
      ? element('p', { id: 'last-receipt', text: '已入册 ' + receipt.pages.length + ' 页 · ' + receipt.run })
      : null
  ].filter(Boolean));
}

export function handoffPanel(model, receipt, commands) {
  if (!model) return [element('h2', { text: '交接台' }), empty('开一轮校样后填写交接清单')];
  return [
    header(model),
    element('section', { classes: 'panel' }, [
      element('h2', { text: '页册' }),
      table(['页码', '校样', '版位', '版次', '段落', '可读性', '传输'], readyRows(model), '交接页册')
    ]),
    deliveryActions(model, receipt, commands)
  ];
}
