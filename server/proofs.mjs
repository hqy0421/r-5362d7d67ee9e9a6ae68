import { SECTIONS, documentById, editionById, profileById } from '../app/plan/catalog.mjs';
import { proofFigure } from './figures.mjs';
import { deliveryPlan, sendContent } from './network.mjs';

const passages = {
  opening: [
    '沿用展陈手册的导览次序。校对时从页眉识别展场卷号，再检查首段与开页的小标题。',
    '河岸由近及远分三层。底部空行须留给现场阅读的时间和地点，不与下一栏拼接。'
  ],
  legend: [
    '河岸标线是连向入口的线路，图版中的深蓝表示实地路线，赭色仅表示装订后仍须辨出的折缝。',
    '核对图例文字与蓝线转角处的标识。说明若换栏，保留小标题和图例的行间距离。'
  ],
  register: [
    '覆校需在折后观察正反的对位。跨线的条带必须完整，色块的内侧留有白边。',
    '窄版核过边距后再和展板宽版对照，两份校样的第三段应能被独立定位。'
  ],
  signoff: [
    '归档时注明当前卷次和箱号。纸张、拼合和可见图例一并记录，校对页序据现场工作台。',
    '保留没有到齐的画材说明，并把仍需复查的段落交给下一班。'
  ]
};

function describeEdition(page, edition) {
  if (edition.id === 'amended') return '改校稿已与展陈现场的页次统一，新增短边对位说明。';
  return '初校稿保留原版页眉，等待交班时复核偏移。';
}

export function composeProof(page, edition) {
  const sections = SECTIONS.map(({ id, label }) => {
    const contextual = id === 'opening' ? page.blurb : id === 'legend'
      ? page.plateAlternative : id === 'register' ? page.measure : '用纸规格 ' + page.stock + '。';
    return {
      id,
      label,
      paragraphs: [contextual, ...passages[id], describeEdition(page, edition)],
      stamp: edition.stamp
    };
  });
  return {
    title: page.title,
    subtitle: page.format + ' · 第 ' + page.folio + ' 叶',
    stamp: edition.stamp,
    figure: {
      caption: page.plateName,
      longDescription: page.plateAlternative,
      legend: page.legend
    },
    sections
  };
}

export function serveProofMedia(request, response, url, journal) {
  const [, , kind, pageId] = url.pathname.split('/');
  const page = documentById(pageId);
  if (!page || !['text', 'plate', 'detail', 'overlay'].includes(kind)) return false;
  const edition = editionById(url.searchParams.get('revision'));
  const profile = profileById(url.searchParams.get('profile'));
  const settings = deliveryPlan(kind, profile, edition.id);
  const audit = journal.begin(url.pathname, url.searchParams, request, response);
  if (settings.status === 404) {
    sendContent(response, audit, { 'Content-Type': 'text/plain; charset=utf-8' }, '图版暂缺', settings);
    return true;
  }
  const headers = { 'Cache-Control': 'no-store' };
  const content = kind === 'text'
    ? JSON.stringify(composeProof(page, edition))
    : proofFigure(page.plate, edition.id, kind);
  headers['Content-Type'] = kind === 'text' ? 'application/json; charset=utf-8' : 'image/png';
  sendContent(response, audit, headers, content, settings);
  return true;
}
