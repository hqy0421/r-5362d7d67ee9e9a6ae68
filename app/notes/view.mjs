import { noteLocation } from './register.mjs';
import { action, badge, element, empty } from '../ui/dom.mjs';
import { documentById } from '../plan/catalog.mjs';

function noteForm(layout, handlers) {
  const textarea = element('textarea', {
    id: 'note-message',
    placeholder: '记录段落、图例或排版差异',
    rows: 3,
    maxLength: 450,
    'aria-label': '校阅笔记'
  });
  const selected = documentById(layout.focus);
  const context = element('p', { classes: 'note-context', text: '当前校样 · ' + selected.title });
  const submit = action('记校阅笔记', { id: 'save-note', classes: 'primary' }, () => {
    if (!textarea.value.trim()) {
      textarea.focus();
      return;
    }
    const message = textarea.value;
    textarea.value = '';
    handlers.save(message);
  });
  return element('div', { classes: 'note-form' }, [context, textarea, submit]);
}

function individualNote(note, commands) {
  return element('article', { classes: 'note', data: { note: note.id } }, [
    badge(noteLocation(note)),
    element('p', { text: note.text }),
    element('div', { classes: 'note-actions' }, [
      action('回到笔记位置', { data: { action: 'open-note' } }, () => commands.open(note)),
      action('移除笔记', { data: { action: 'remove-note' } }, () => commands.remove(note.id))
    ])
  ]);
}

export function notePanel(layout, notes, commands) {
  const children = [element('h2', { text: '对照笔记' })];
  if (layout.compare) {
    children.push(action('对齐另一页', { id: 'align-pages' }, commands.align));
  }
  children.push(noteForm(layout, commands));
  if (notes.length) {
    children.push(element('div', { id: 'note-records', classes: 'note-records' },
      notes.map(note => individualNote(note, commands))));
  } else {
    children.push(empty('当前校样台没有校阅笔记'));
  }
  return children;
}
