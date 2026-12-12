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

async function preparePlate(proof, store) {
  const slot = document.getElementById('plate-slot');
  try {
    const src = store.add(await blobFor('plate', proof));
    const image = element('img', {
      alt: proof.page.plateAlternative,
      src,
      width: 420,
      height: 246
    });
    await image.decode();
    slot.replaceChildren(image);
    slot.dataset.result = 'present';
    signalProof('plate', { width: image.naturalWidth, plate: proof.page.plate });
  } catch (error) {
    slot.dataset.result = 'missing';
    signalProof('plate-error', { plate: proof.page.plate, reason: error.message });
  }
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
