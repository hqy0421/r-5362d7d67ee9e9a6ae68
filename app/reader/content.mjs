import { SECTIONS } from '../plan/catalog.mjs';
import { proofResource } from '../plan/routes.mjs';
import { element } from '../ui/dom.mjs';
import { signalProof, waitForVisibleParagraph } from './evidence.mjs';

export function installFrontMatter(proof) {
  document.title = proof.page.title + ' · ' + proof.edition.label;
  document.body.dataset.format = proof.page.format;
  document.body.dataset.reading = proof.reading;
  document.getElementById('folio').textContent = proof.page.folio;
  document.getElementById('proof-title').textContent = proof.page.title;
  document.getElementById('edition').textContent = proof.edition.label + ' · ' + proof.page.measure;
  document.getElementById('plate-caption').textContent = proof.page.plateName;
  const links = SECTIONS.map(section => element('a', {
    href: '#' + section.id,
    text: section.label,
    data: { jump: section.id }
  }));
  document.getElementById('local-index').append(...links);
}

function sectionNodes(sections, frontMatter) {
  return sections.map((section, index) => {
    const header = element('div', { classes: 'section-heading' }, [
      element('span', { classes: 'section-folio', text: frontMatter.stamp + ' / ' + (index + 1) }),
      element('h2', { text: section.label })
    ]);
    const paragraphs = section.paragraphs.map(text => element('p', { text }));
    return element('section', {
      id: section.id,
      classes: 'paper-section',
      data: { section: section.id }
    }, [header, ...paragraphs]);
  });
}

export async function receiveBody(proof, onPosition) {
  const target = document.getElementById('paper-body');
  try {
    const response = await fetch(proofResource('text', proof));
    if (!response.ok) throw new Error('校样正文暂缺');
    const decoded = await response.json();
    target.replaceChildren(...sectionNodes(decoded.sections, decoded));
    target.setAttribute('aria-busy', 'false');
    document.body.dataset.body = 'present';
    signalProof('body', {
      stamp: decoded.stamp,
      sections: decoded.sections.map(({ id, label }) => ({ id, label }))
    });
    onPosition();
    waitForVisibleParagraph();
  } catch (error) {
    target.replaceChildren(element('p', { text: error.message, role: 'status' }));
    target.setAttribute('aria-busy', 'false');
    document.body.dataset.body = 'missing';
    signalProof('body-error', { reason: error.message });
  }
}
