import { frameUrl } from '../plan/routes.mjs';
import { element } from '../ui/dom.mjs';
import { watchProof } from '../reader/evidence.mjs';
import { alignOtherPage, goToSection, inspectReading, readHeadline } from './position.mjs';

export class FramePool {
  #records = new Map();
  #sequence = 0;
  #origin;
  #events;

  constructor(origin, onEvent) {
    this.#origin = origin;
    this.#events = onEvent;
    watchProof(detail => this.#receive(detail));
  }

  #receive(detail) {
    for (const record of this.#records.values()) {
      if (record.frame.contentWindow !== detail.frame) continue;
      const { frame, ...payload } = detail;
      this.#events(record, payload);
      return;
    }
  }

  #announce(record, type) {
    this.#events(record, {
      type,
      childNow: performance.timeOrigin + performance.now()
    });
  }

  mount(host, row, run) {
    this.remove(row.id);
    const address = frameUrl(this.#origin, row, run);
    const frame = element('iframe', {
      title: row.title + ' · ' + row.revision,
      data: { proof: row.id, revision: row.revision },
      src: address.href
    });
    const record = { frame, host, row, run, address, sequence: ++this.#sequence };
    this.#records.set(row.id, record);
    frame.addEventListener('load', () => {
      if (this.#records.get(row.id) === record && frame.contentDocument?.URL !== 'about:blank') {
        this.#announce(record, 'load');
      }
    });
    this.#announce(record, 'mount');
    host.append(frame);
    return record;
  }

  remove(pageId) {
    const record = this.#records.get(pageId);
    if (!record) return;
    this.#announce(record, 'remove');
    record.frame.remove();
    this.#records.delete(pageId);
  }

  clear() {
    for (const id of this.#records.keys()) this.remove(id);
  }

  list(runId) {
    return [...this.#records.values()].filter(record => record.run.id === runId);
  }

  position(pageId) {
    return inspectReading(this.#records.get(pageId)?.frame);
  }

  headline(pageId) {
    return readHeadline(this.#records.get(pageId)?.frame);
  }

  jump(pageId, section) {
    return goToSection(this.#records.get(pageId)?.frame, section);
  }

  align(sourceId, targetId) {
    const source = this.position(sourceId);
    const target = alignOtherPage(this.#records.get(targetId)?.frame, source);
    return { source, target };
  }
}
