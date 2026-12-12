import { proofResource } from '../plan/routes.mjs';
import { element } from '../ui/dom.mjs';
import { signalProof } from './evidence.mjs';

function createObjectStore() {
  const urls = new Set();
  window.addEventListener('pagehide', event => {
    if (!event.persisted) for (const url of urls) URL.revokeObjectURL(url);
  });
  return {
    add(blob) {
      const src = URL.createObjectURL(blob);
      urls.add(src);
      return src;
    }
  };
}

async function blobFor(kind, proof) {
  const response = await fetch(proofResource(kind, proof));
  if (!response.ok) throw new Error('图版暂缺');
  return response.blob();
}

function missingPlate(proof) {
  const page = proof.page;
  return element('div', { classes: 'plate-missing', role: 'status' }, [
    element('strong', { classes: 'plate-state', text: '图版未到 · 图位保留' }),
    element('dl', { classes: 'plate-facts' }, [
      element('div', {}, [
        element('dt', { text: '图号' }),
        element('dd', { text: page.plateName })
      ]),
      element('div', {}, [
        element('dt', { text: '版次' }),
        element('dd', { text: proof.edition.label + ' · ' + proof.edition.stamp })
      ]),
      element('div', {}, [
        element('dt', { text: '图注' }),
        element('dd', { text: page.legend })
      ]),
      element('div', {}, [
        element('dt', { text: '画面说明' }),
        element('dd', { text: page.plateAlternative })
      ])
    ])
  ]);
}

function showMissingPlate(slot, proof, retry) {
  const retryButton = element('button', {
    type: 'button',
    classes: 'plate-retry',
    text: '重新取图'
  });
  retryButton.addEventListener('click', retry);
  slot.replaceChildren(missingPlate(proof), retryButton);
  slot.dataset.result = 'missing';
}

function preparePlate(proof, store) {
  const slot = document.getElementById('plate-slot');
  let attempt = 0;
  async function load() {
    const sequence = ++attempt;
    if (sequence > 1) {
      slot.replaceChildren(element('span', { text: '正在重新取图…' }));
      signalProof('plate-retry', { plate: proof.page.plate, attempt: sequence });
    }
    try {
      const src = store.add(await blobFor('plate', proof));
      const image = element('img', {
        alt: proof.page.plateAlternative,
        src,
        width: 420,
        height: 246
      });
      await image.decode();
      if (sequence !== attempt) return;
      slot.replaceChildren(image);
      slot.dataset.result = 'present';
      signalProof('plate', { width: image.naturalWidth, plate: proof.page.plate });
    } catch (error) {
      if (sequence !== attempt) return;
      showMissingPlate(slot, proof, load);
      signalProof('plate-error', { plate: proof.page.plate, reason: error.message });
    }
  }
  load();
}

function detailContents(proof, src) {
  const figure = element('figure', {}, [
    element('img', { src, alt: proof.page.plateAlternative, width: 1180, height: 720 }),
    element('figcaption', { text: proof.page.plateName + ' · ' + proof.page.legend })
  ]);
  return [
    element('h2', { text: '原图与校样图例' }),
    element('p', { text: proof.edition.label + ' · ' + proof.page.title }),
    figure
  ];
}

function installDetail(proof, store) {
  const button = document.getElementById('open-detail');
  const target = document.getElementById('detail-view');
  let source;
  async function prepare() {
    try {
      source = store.add(await blobFor('detail', proof));
      button.disabled = false;
      signalProof('detail-ready', { plate: proof.page.plate });
    } catch {
      button.title = '当前原图未到';
    }
  }
  button.addEventListener('click', () => {
    target.replaceChildren(...detailContents(proof, source));
    target.hidden = false;
    target.scrollIntoView({ block: 'start' });
    signalProof('detail-open', { plate: proof.page.plate });
  });
  prepare();
}

function installAttachment(proof, store) {
  const button = document.getElementById('open-overlay');
  const target = document.getElementById('attachment-view');
  button.addEventListener('click', async () => {
    button.disabled = true;
    signalProof('attachment-open', { plate: proof.page.plate });
    try {
      const src = store.add(await blobFor('overlay', proof));
      target.replaceChildren(
        element('h2', { text: '校勘附件已加载' }),
        element('p', { text: '核查 ' + proof.page.legend }),
        element('img', { src, alt: '校勘附件 · ' + proof.page.plateAlternative })
      );
      target.hidden = false;
      target.scrollIntoView({ block: 'start' });
      signalProof('attachment-ready');
    } catch (error) {
      target.replaceChildren(element('p', { text: error.message }));
      target.hidden = false;
      button.disabled = false;
      signalProof('attachment-error', { reason: error.message });
    }
  });
}

export function startArtwork(proof) {
  const store = createObjectStore();
  preparePlate(proof, store);
  installDetail(proof, store);
  installAttachment(proof, store);
}
