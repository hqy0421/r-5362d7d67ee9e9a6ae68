import { documentById, editionById, profileById } from '../plan/catalog.mjs';
import { badge, definitionList, element } from '../ui/dom.mjs';

function identifyProof(page, run) {
  const doc = documentById(page);
  const edition = editionById(run.editions[page]);
  return {
    leaf: doc?.folio ?? page,
    title: doc?.title ?? page,
    stamp: edition.stamp,
    reading: run.reading[page] === 'light' ? '轻读' : '常规'
  };
}

function openingSequence(run) {
  return element('ol', { classes: 'opening-sequence' }, run.openingOrder.map(page => {
    const proof = identifyProof(page, run);
    return element('li', { data: { scenarioPage: page } }, [
      element('strong', { text: proof.leaf + ' · ' + proof.title }),
      badge(proof.stamp),
      element('span', { text: proof.reading })
    ]);
  }));
}

function conditionBlock(run, label) {
  return element('article', { classes: 'scenario', data: { scenarioRun: run.id } }, [
    element('h3', { text: label }),
    definitionList([
      ['运行编号', run.id],
      ['网络情境', profileById(run.profile).label],
      ['开始时间', element('time', {
        dateTime: run.wallStart,
        text: new Intl.DateTimeFormat('zh-CN', { timeStyle: 'medium' }).format(new Date(run.wallStart))
      })]
    ]),
    openingSequence(run)
  ]);
}

export function runScenarios(previous, current) {
  const conditions = previous
    ? [conditionBlock(previous, '上轮条件'), conditionBlock(current, '本轮条件')]
    : [conditionBlock(current, '本轮条件')];
  return element('details', { classes: 'panel scenario-panel', id: 'scenario-panel' }, [
    element('summary', { text: '启动条件和排页快照' }),
    element('div', { classes: 'panel-grid' }, conditions)
  ]);
}
