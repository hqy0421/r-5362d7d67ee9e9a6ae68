import { action, badge, element, selectField } from './dom.mjs';
import { BOARDS, PROFILES, profileById } from '../plan/catalog.mjs';

export function runPanel(desk, commands) {
  const profile = profileById(desk.profile);
  const board = desk.layout.board;
  const boardField = selectField('board-select', '校样台', BOARDS, board.id, commands.board);
  const profileField = selectField('profile-select', '网络情境', PROFILES, desk.profile, commands.profile);
  const triggerLabel = desk.currentRun ? '重跑本桌' : '开始校阅';
  const trigger = action(triggerLabel, { id: 'start-run', classes: 'primary' }, commands.start);
  const marker = desk.currentRun ? badge('浏览器运行中', 'ready') : badge('待开始', 'neutral');
  return [
    element('div', { classes: 'run-copy' }, [
      element('div', { classes: 'work-order', text: board.workOrder }),
      element('p', { classes: 'audience', text: board.audience }),
      marker
    ]),
    element('div', { classes: 'run-controls' }, [boardField, profileField, trigger]),
    element('p', { id: 'profile-summary', text: profile.summary })
  ];
}

export function selectNavigation(selected) {
  for (const control of document.querySelectorAll('.main-nav button')) {
    if (control.dataset.view === selected) control.setAttribute('aria-current', 'page');
    else control.removeAttribute('aria-current');
  }
  for (const view of ['deck', 'samples', 'handoff']) {
    document.getElementById(view).hidden = selected !== view;
  }
}

export function replacePreservingFocus(target, children) {
  const previous = document.activeElement;
  const id = previous?.id;
  const actionName = previous?.dataset.action;
  const page = previous?.closest('[data-page]')?.dataset.page;
  const hadFocus = target.contains(previous);
  target.replaceChildren(...children);
  if (!hadFocus) return;
  if (id) {
    document.getElementById(id)?.focus({ preventScroll: true });
    return;
  }
  if (actionName) {
    const replacement = [...target.querySelectorAll('[data-action]')].find(node =>
      node.dataset.action === actionName && node.closest('[data-page]')?.dataset.page === page);
    replacement?.focus({ preventScroll: true });
  }
}
