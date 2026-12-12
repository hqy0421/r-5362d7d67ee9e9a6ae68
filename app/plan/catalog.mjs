export const PROFILES = [
  { id: 'standard', label: '常规', summary: '正文与校样资源以普通速度发送。' },
  { id: 'late-text', label: '正文后到', summary: '只推迟正文，读图资源照常发送。' },
  { id: 'slow-art', label: '画材限速', summary: '图版分段发送，正文仍可先读。' },
  { id: 'missing-art', label: '图版缺件', summary: '图版服务返回缺件，文字校样仍在。' }
];

export const EDITIONS = [
  { id: 'proof', label: '初校', stamp: 'P1' },
  { id: 'amended', label: '改校', stamp: 'P2' }
];

export const BOARDS = [
  {
    id: 'foldout',
    label: '三折页校样',
    workOrder: '折页展陈 · 早班',
    audience: '展陈手册的版面交接',
    pages: ['cover', 'fold', 'appendix'],
    lead: 'cover',
    budget: 240000,
    lanes: ['正面', '折内', '附页']
  },
  {
    id: 'parallel',
    label: '双版对照',
    workOrder: '双栏展陈 · 校对',
    audience: '版式与文案并排复查',
    pages: ['cover', 'wide'],
    lead: 'cover',
    budget: 180000,
    lanes: ['手册版', '展板版']
  },
  {
    id: 'binding',
    label: '装订复核',
    workOrder: '夜班装订 · 交接',
    audience: '装订参考和校样目录的复核',
    pages: ['fold', 'appendix', 'binding'],
    lead: 'fold',
    budget: 210000,
    lanes: ['折内', '附页', '装订']
  }
];

export const DOCUMENTS = [
  {
    id: 'cover', title: '展陈手册正面', short: '手册正面',
    format: '窄版', folio: '01', stock: '白色哑光 120g',
    plate: 'river', plateName: '河岸信息图',
    plateAlternative: '图示右上为起点，蓝线向南穿过两处转角，垂直斜线指示折缝。',
    legend: '起点 · 河岸路 · 折缝',
    measure: '正文栏宽 380px',
    blurb: '封面内缘要留可辨识的河岸标；跨页标注需核过两版。'
  },
  {
    id: 'fold', title: '折内导览页', short: '折内导览',
    format: '对折', folio: '02', stock: '浅灰胶版 100g',
    plate: 'river', plateName: '河岸信息图',
    plateAlternative: '信息图的西侧栏落在折缝前，导览路线在转角处向下，终点位于右下。',
    legend: '路线 · 西侧栏 · 终点',
    measure: '折内正文栏宽 420px',
    blurb: '和正面使用同幅河岸图；折线附近的文字需额外核查。'
  },
  {
    id: 'appendix', title: '材料清点附页', short: '清点附页',
    format: '单页', folio: '03', stock: '再生纸 90g',
    plate: 'stock', plateName: '分件与库存图版',
    plateAlternative: '四列按排号由左到右；图例中的条带还对应页底装订顺序。',
    legend: '排号 · 分件 · 装订',
    measure: '附页正文栏宽 340px',
    blurb: '一般最后查看，为入册和归档提供材料号。'
  },
  {
    id: 'wide', title: '展陈展板宽版', short: '展板宽版',
    format: '宽版', folio: 'B1', stock: '展板纸 200g',
    plate: 'river', plateName: '河岸信息图',
    plateAlternative: '宽幅展板沿水平轴排出海岸，文字挪到蓝线下方以留出角标。',
    legend: '河岸 · 蓝线 · 角标',
    measure: '双列各留 700px',
    blurb: '与手册封面对应，但中段说明另起一屏。'
  },
  {
    id: 'binding', title: '装订核验表', short: '装订核验',
    format: '横页', folio: 'K1', stock: '米白料纸 160g',
    plate: 'stock', plateName: '分件与库存图版',
    plateAlternative: '横向排列四组分件，蓝色组在定版前核对裁切余量。',
    legend: '分件 · 裁切 · 核对',
    measure: '横页下栏 600px',
    blurb: '和附页共用库存图，装订余量另有文字说明。'
  }
];

export const SECTIONS = [
  { id: 'opening', label: '开页文字' },
  { id: 'legend', label: '路线与图例' },
  { id: 'register', label: '折缝与对齐' },
  { id: 'signoff', label: '落款与交班' }
];

export function lookup(items, id) {
  return items.find(item => item.id === id);
}

export function documentById(id) {
  return lookup(DOCUMENTS, id);
}

export function boardById(id) {
  return lookup(BOARDS, id) ?? BOARDS[0];
}

export function profileById(id) {
  return lookup(PROFILES, id) ?? PROFILES[0];
}

export function editionById(id) {
  return lookup(EDITIONS, id) ?? EDITIONS[0];
}

export function sectionById(id) {
  return lookup(SECTIONS, id);
}
