import { sectionById } from '../plan/catalog.mjs';

export function inspectReading(frame) {
  const doc = frame?.contentDocument;
  if (!doc || !frame.contentWindow) return null;
  const links = [...doc.querySelectorAll('[data-section]')];
  const y = Math.round(frame.contentWindow.scrollY);
  const section = links.find(node => node.getBoundingClientRect().bottom > 140);
  const hash = frame.contentWindow.location.hash.slice(1);
  return {
    y,
    section: section?.id || hash || 'opening',
    title: sectionById(section?.id || hash)?.label ?? '开页文字'
  };
}

export function goToSection(frame, section) {
  const anchor = frame?.contentDocument?.getElementById(section);
  if (!anchor) return null;
  anchor.scrollIntoView({ block: 'start' });
  const win = frame.contentWindow;
  win.history.replaceState(null, '', '#' + section);
  return inspectReading(frame);
}

export function alignOtherPage(frame, sample) {
  if (!frame?.contentWindow || !sample) return null;
  frame.contentWindow.scrollTo(0, sample.y);
  return inspectReading(frame);
}

export function readHeadline(frame) {
  if (!frame?.contentDocument) return '';
  const first = frame.contentDocument.querySelector('#opening p');
  return first?.textContent ?? '';
}
