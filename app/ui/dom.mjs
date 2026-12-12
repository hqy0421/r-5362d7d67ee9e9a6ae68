export function element(tag, properties = {}, children = []) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(properties)) {
    if (value === null || typeof value === 'undefined') continue;
    if (name === 'text') node.textContent = value;
    else if (name === 'classes') node.className = value;
    else if (name === 'data') Object.assign(node.dataset, value);
    else if (name in node) node[name] = value;
    else node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

export function action(label, properties, listener) {
  const node = element('button', { text: label, type: 'button', ...properties });
  node.addEventListener('click', listener);
  return node;
}

export function selectField(id, label, options, value, onChange) {
  const optionNodes = options.map(option => element('option', {
    value: option.id, text: option.label
  }));
  const select = element('select', { id }, optionNodes);
  select.value = value;
  select.addEventListener('change', () => onChange(select.value));
  return element('label', { classes: 'field' }, [
    element('span', { text: label }),
    select
  ]);
}

export function badge(text, kind = 'neutral') {
  return element('span', { text, classes: 'badge ' + kind });
}

export function table(headers, rows, label) {
  const heading = element('tr', {}, headers.map(text => element('th', { text, scope: 'col' })));
  const body = rows.map(row => {
    const cells = row.values.map(value => element('td', {},
      value instanceof Node ? [value] : [String(value ?? '—')]));
    return element('tr', { data: row.data }, cells);
  });
  return element('div', { classes: 'table-scroll' }, [
    element('table', { 'aria-label': label }, [
      element('thead', {}, [heading]),
      element('tbody', {}, body)
    ])
  ]);
}

export function definitionList(entries) {
  return element('dl', { classes: 'definitions' }, entries.map(([label, value]) =>
    element('div', {}, [
      element('dt', { text: label }),
      element('dd', {}, value instanceof Node ? [value] : [value ?? '—'])
    ])));
}

export function empty(text) {
  return element('p', { text, classes: 'empty' });
}

export function readableBytes(value) {
  if (!Number.isFinite(value)) return '—';
  if (value < 1024) return value + ' B';
  return (value / 1024).toFixed(value < 10240 ? 1 : 0) + ' KiB';
}

export function readableTime(value) {
  if (!Number.isFinite(value)) return '—';
  return Math.round(Math.max(0, value)) + ' ms';
}
