import {
  canCompleteDelivery,
  canDeliverText,
  completionBlockers,
  deliveryReceipt,
  deliveryStatus,
  outstandingTextReceipts,
  textDeliveryReceipt
} from './model.mjs';
import { action, badge, definitionList, element, empty, readableBytes, table } from '../ui/dom.mjs';

function plateBadge(page) {
  if (page.plateComplete) return badge('图版已到', 'ready');
  if (page.plate === 'missing') return badge('图版未到 · 图位保留', 'warning');
  return badge('等待图版', 'neutral');
}

function readyRows(model) {
  return model.pages.map(page => ({
    data: { delivered: page.id, edition: page.edition, ready: String(page.ready), plate: page.plate },
    values: [
      page.folio,
      page.title,
      page.lane,
      page.stamp,
      page.sectionTitle,
      badge(page.ready ? '文字可读' : '等校样', page.ready ? 'ready' : 'neutral'),
      plateBadge(page),
      readableBytes(page.bytes)
    ]
  }));
}

function header(model, receipts) {
  return element('section', { classes: 'panel handoff-summary' }, [
    element('h2', { text: '交接台' }),
    definitionList([
      ['校样台', model.board.label],
      ['采样情境', model.profile],
      ['交接状态', element('span', { text: deliveryStatus(model, receipts), id: 'handoff-state' })],
      ['本桌已记传输', readableBytes(model.budget.spent)],
      ['已列校样', String(model.pages.length)],
      ['缺图页位', String(model.missingPlates.length)],
      ['笔记', String(model.notes.length)]
    ])
  ]);
}

function blockerLines(model, receipts) {
  const blockers = completionBlockers(model, receipts);
  if (!blockers.length) return null;
  return element('ul', { classes: 'delivery-blockers', id: 'delivery-blockers' },
    blockers.map(blocker => {
      const page = model.pages.find(item => item.id === blocker.id);
      return element('li', {
        text: (page ? page.folio + ' · ' + page.title + '：' : '') + blocker.reason
      });
    }));
}

function deliveryActions(model, receipts, commands) {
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
  const textAllowed = canDeliverText(model);
  const completeAllowed = canCompleteDelivery(model) && completionBlockers(model, receipts).length === 0;
  const textButton = action('确认文字交付', {
    id: 'confirm-text-delivery',
    disabled: !textAllowed,
    title: textAllowed ? '先交出可读文字，图版到齐后再补完整交付' : '正文全部可读后才能交文字'
  }, () => {
    const next = textDeliveryReceipt(model);
    if (next) commands.confirmText(next);
  });
  const completeButton = action('确认完整入册', {
    id: 'confirm-delivery',
    classes: 'primary',
    disabled: !completeAllowed,
    title: completeAllowed ? '同页同版图版已到齐，可完整入册' : '同页同版图版到齐后才能完整入册'
  }, () => {
    const next = deliveryReceipt(model, receipts);
    if (next) commands.confirmComplete(next);
  });
  return element('div', { classes: 'panel handoff-actions' }, [
    element('h2', { text: '交给下一班' }),
    element('p', { text: '图版未到时可先交文字并留存文字凭据；同页同版图版到齐后再补成完整入册。' }),
    element('div', { classes: 'resume-control' }, [resume, copy]),
    element('div', { classes: 'delivery-actions' }, [
      textButton,
      completeButton,
      action('保存校样清单', { id: 'save-handoff' }, () => commands.export(model))
    ]),
    blockerLines(model, receipts)
  ]);
}

function receiptKindLabel(receipt) {
  return receipt.kind === 'text' ? '文字交付凭据' : '完整入册凭据';
}

function reopenView(receipt) {
  const rows = receipt.pages.map(page => element('tr', {
    data: { receiptPage: page.id, edition: page.edition }
  }, [
    element('td', { text: page.folio ?? '—' }),
    element('td', { text: page.title ?? page.id }),
    element('td', { text: page.stamp ?? page.edition }),
    element('td', { text: page.sectionTitle ?? page.section }),
    element('td', {}, receipt.kind === 'text'
      ? [badge(page.plateState === 'present' ? '图版已到' : '图版未到 · 仅交文字',
        page.plateState === 'present' ? 'ready' : 'warning')]
      : [badge('图文完整', 'ready')])
  ]));
  const note = receipt.kind === 'text'
    ? '重开的是文字交付当时的凭据：只确认当时交出的文字，图版后到不会改写本凭据。'
    : '完整入册凭据：同页同版图版到齐后补齐，覆盖以下页位。';
  return element('section', { classes: 'panel receipt-reopen', id: 'receipt-reopen' }, [
    element('h2', { text: '凭据重开 · ' + receiptKindLabel(receipt) }),
    element('p', { classes: 'receipt-note', text: note }),
    definitionList([
      ['凭据编号', receipt.id],
      ['校样台', receipt.boardLabel],
      ['运行批次', receipt.run],
      ['交出时间', receipt.at],
      ['当时传输', readableBytes(receipt.bytes)]
    ]),
    element('div', { classes: 'table-scroll' }, [
      element('table', { 'aria-label': '凭据页位' }, [
        element('thead', {}, [element('tr', {},
          ['页码', '校样', '版次', '段落', '交付范围'].map(text => element('th', { text, scope: 'col' })))]),
        element('tbody', {}, rows)
      ])
    ]),
    receipt.completesTextReceipts?.length
      ? element('p', { classes: 'receipt-note', text: '补齐文字凭据：' + receipt.completesTextReceipts.join('、') })
      : null
  ].filter(Boolean));
}

function receiptList(receipts, commands) {
  if (!receipts.length) {
    return element('section', { classes: 'panel' }, [
      element('h2', { text: '交付凭据' }),
      empty('尚无凭据。文字先交会生成可重开的文字交付凭据。')
    ]);
  }
  const rows = receipts.map(receipt => element('tr', { data: { receipt: receipt.id } }, [
    element('td', { text: receiptKindLabel(receipt) }),
    element('td', { text: receipt.run }),
    element('td', { text: receipt.at }),
    element('td', { text: String(receipt.pages.length) + ' 页' }),
    element('td', {}, [
      action('重开凭据', {
        classes: 'receipt-reopen-button',
        data: { reopen: receipt.id }
      }, () => commands.reopen(receipt.id)),
      receipt.kind === 'text'
        ? action('保存凭据', {
            classes: 'receipt-save-button',
            data: { saveReceipt: receipt.id }
          }, () => commands.saveReceipt(receipt.id))
        : null
    ].filter(Boolean))
  ]));
  return element('section', { classes: 'panel' }, [
    element('h2', { text: '交付凭据' }),
    element('div', { classes: 'table-scroll' }, [
      element('table', { 'aria-label': '交付凭据清单' }, [
        element('thead', {}, [element('tr', {},
          ['类型', '运行批次', '时间', '范围', '操作'].map(text => element('th', { text, scope: 'col' })))]),
        element('tbody', {}, rows)
      ])
    ]),
    element('p', {
      classes: 'receipt-note',
      text: '文字凭据可随时重开或另存；重开只显示当时交出的文字，不随后续图版到齐而改变。'
    })
  ]);
}

export function handoffPanel(model, state, commands) {
  if (!model) return [element('h2', { text: '交接台' }), empty('开一轮校样后填写交接清单')];
  const receipts = state?.receipts ?? [];
  const reopened = state?.reopenedId
    ? receipts.find(receipt => receipt.id === state.reopenedId)
    : null;
  return [
    header(model, receipts),
    element('section', { classes: 'panel' }, [
      element('h2', { text: '页册' }),
      table(['页码', '校样', '版位', '版次', '段落', '文字', '图版', '传输'], readyRows(model), '交接页册')
    ]),
    deliveryActions(model, receipts, commands),
    receiptList(receipts, commands),
    reopened ? reopenView(reopened) : null
  ].filter(Boolean);
}
