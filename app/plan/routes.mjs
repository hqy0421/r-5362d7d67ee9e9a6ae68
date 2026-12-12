import { boardById, documentById, editionById, profileById } from './catalog.mjs';

export function parseDeskRoute(location) {
  const url = new URL(location.href);
  const board = boardById(url.searchParams.get('board'));
  const page = url.searchParams.get('page');
  return {
    board: board.id,
    focus: board.pages.includes(page) ? page : board.lead,
    autoStart: url.searchParams.get('open') === '1'
  };
}

export function resumeUrl(origin, boardId, pageId) {
  const url = new URL('/', origin);
  url.searchParams.set('board', boardById(boardId).id);
  if (documentById(pageId)) url.searchParams.set('page', pageId);
  url.searchParams.set('open', '1');
  return url;
}

export function frameUrl(origin, row, run) {
  const url = new URL('/proof/' + row.id, origin);
  url.searchParams.set('revision', row.revision);
  url.searchParams.set('profile', run.profile);
  url.searchParams.set('run', run.id);
  if (row.reading === 'light') url.searchParams.set('view', 'light');
  return url;
}

export function parseProofRoute(location) {
  const url = new URL(location.href);
  const page = documentById(url.pathname.split('/').at(-1));
  if (!page) return null;
  const edition = editionById(url.searchParams.get('revision'));
  const profile = profileById(url.searchParams.get('profile'));
  return {
    page,
    edition,
    profile,
    reading: url.searchParams.get('view') === 'light' ? 'light' : 'normal',
    run: url.searchParams.get('run') || 'standalone'
  };
}

export function proofResource(kind, proof) {
  const url = new URL('/media/' + kind + '/' + proof.page.id, location.origin);
  url.searchParams.set('revision', proof.edition.id);
  url.searchParams.set('profile', proof.profile.id);
  url.searchParams.set('run', proof.run);
  return url;
}

export function timingIdentity(id, sequence) {
  return id + ':' + sequence;
}
