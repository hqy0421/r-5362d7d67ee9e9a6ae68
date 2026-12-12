const MEDIA = '/media/';

export function classifyResource(row) {
  const address = new URL(row.name);
  const segments = address.pathname.split('/');
  return address.pathname.startsWith(MEDIA) ? segments[2] : segments[1];
}

export function billableResources(entry) {
  return entry?.resources.filter(row => new URL(row.name).pathname.startsWith(MEDIA)) ?? [];
}

export function sheetCharge(entry) {
  const transfers = billableResources(entry);
  return {
    bytes: transfers.reduce((total, row) => total + row.transfer, 0),
    encoded: transfers.reduce((total, row) => total + row.encoded, 0),
    requests: transfers.length,
    fromCache: transfers.filter(row => row.transfer === 0 && row.encoded > 0).length
  };
}

export function summarizeRun(entries, budget) {
  const billing = entries.map(entry => ({ ...sheetCharge(entry), entry }));
  const spent = billing.reduce((total, row) => total + row.bytes, 0);
  const ready = entries.filter(entry => entry.load !== null).length;
  const ranked = billing.filter(row => row.entry.live).sort((a, b) => b.bytes - a.bytes);
  return {
    spent,
    budget,
    remaining: budget - spent,
    ready,
    sheets: entries.length,
    billable: billing.reduce((total, row) => total + row.requests, 0),
    mostCostly: ranked[0]?.entry.page,
    status: spent > budget ? '超出本桌限额' : '在本桌限额内',
    rows: billing
  };
}

export function removeAdvice(entries, page) {
  const target = entries.findLast(entry => entry.page === page && entry.live);
  if (!target) return null;
  const charge = sheetCharge(target);
  return { page, savings: charge.bytes, count: charge.requests };
}

export function compareRuns(before, after, ledger, budget) {
  if (!before || !after) return { compatible: false, message: '先完成两次运行' };
  if (before.board !== after.board) return { compatible: false, message: '请选同一张校样台' };
  const earlier = summarizeRun(ledger.entries(before.id), budget);
  const later = summarizeRun(ledger.entries(after.id), budget);
  if (!earlier.ready || !later.ready) return { compatible: false, message: '等待两轮出现校样' };
  return {
    compatible: true,
    message: '已形成同桌复样',
    byteDelta: later.spent - earlier.spent,
    earlier: earlier.spent,
    later: later.spent
  };
}
