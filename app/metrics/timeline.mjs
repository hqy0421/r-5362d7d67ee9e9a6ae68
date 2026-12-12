import { badge, element, readableTime } from '../ui/dom.mjs';

const names = {
  mount: ['挂载', 'mount'],
  load: ['文档到达', 'document'],
  body: ['正文到达', 'body'],
  painted: ['正文测量', 'paint'],
  plate: ['画材到达', 'art'],
  'plate-retry': ['重新取图', 'art'],
  'plate-error': ['画材缺件', 'missing'],
  'attachment-open': ['加开附件', 'attachment'],
  'attachment-ready': ['附件到达', 'attachment'],
  remove: ['撤下', 'remove']
};

function showable(entry) {
  return entry.events.filter(event => Object.hasOwn(names, event.name));
}

function eventRow(event, scale) {
  const [label, group] = names[event.name];
  const elapsed = Math.max(0, event.time);
  const pointer = element('span', {
    classes: 'timing-pin ' + group,
    title: label + ' ' + readableTime(elapsed)
  });
  pointer.style.left = Math.min(100, 100 * elapsed / scale) + '%';
  const track = element('div', { classes: 'timing-track', 'aria-hidden': 'true' }, [pointer]);
  return element('li', {
    data: { timelineEvent: event.name, elapsed: String(Math.round(elapsed)) }
  }, [
    element('span', { text: label }),
    track,
    element('time', { text: readableTime(elapsed) })
  ]);
}

function plotEntry(entry, scale) {
  const identification = element('header', {}, [
    element('h3', { text: entry.title }),
    badge(entry.revision === 'amended' ? '改校' : '初校'),
    badge(entry.live ? '在阅' : '已离台', entry.live ? 'ready' : 'warning')
  ]);
  return element('article', { classes: 'timing-plot', data: { timelinePage: entry.page } }, [
    identification,
    element('ul', {}, showable(entry).map(event => eventRow(event, scale)))
  ]);
}

export function timelinePanel(entries) {
  if (!entries.length) return null;
  const values = entries.flatMap(entry => showable(entry).map(event => event.time));
  const scale = Math.max(100, Math.ceil(Math.max(...values) / 100) * 100);
  return element('section', { classes: 'panel timeline', 'aria-label': '校样运行时间线' }, [
    element('h2', { text: '校样运行时间线' }),
    element('p', { classes: 'timeline-scale', text: '以本轮开始为零点 · 右缘 ' + readableTime(scale) }),
    ...entries.map(entry => plotEntry(entry, scale))
  ]);
}
