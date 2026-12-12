import { timingIdentity } from '../plan/routes.mjs';

function createEntry(record, time) {
  return {
    id: timingIdentity(record.row.id, record.sequence),
    page: record.row.id,
    title: record.row.title,
    sequence: record.sequence,
    revision: record.row.revision,
    reading: record.row.reading,
    mounted: time,
    live: true,
    removed: null,
    load: null,
    body: null,
    paint: null,
    plate: 'waiting',
    attachment: null,
    resources: [],
    events: []
  };
}

export class SampleLedger {
  #timeOrigin;
  #byRun = new Map();
  #limit;

  constructor(timeOrigin, limit = 8) {
    this.#timeOrigin = timeOrigin;
    this.#limit = limit;
  }

  begin(run) {
    this.#byRun.set(run.id, { run, entries: new Map() });
    if (this.#byRun.size > this.#limit) {
      const first = this.#byRun.keys().next().value;
      this.#byRun.delete(first);
    }
  }

  record(record, detail) {
    const runRow = this.#byRun.get(record.run.id);
    if (!runRow) return;
    const id = timingIdentity(record.row.id, record.sequence);
    const time = Math.max(0, detail.childNow - this.#timeOrigin - record.run.start);
    if (detail.type === 'mount') runRow.entries.set(id, createEntry(record, time));
    const entry = runRow.entries.get(id);
    if (!entry) return;
    entry.events.push({ name: detail.type, time });
    switch (detail.type) {
      case 'load': entry.load = time; break;
      case 'body': entry.body = time; break;
      case 'painted': entry.paint = { ...detail, time }; break;
      case 'plate': entry.plate = 'present'; break;
      case 'plate-error': entry.plate = 'missing'; break;
      case 'attachment-open': entry.attachment = { start: time, finished: null }; break;
      case 'attachment-ready': entry.attachment.finished = time; break;
      case 'remove': entry.removed = time; entry.live = false; break;
      case 'resource': entry.resources.push({ ...detail.resource, recorded: time }); break;
      default: break;
    }
  }

  entries(runId) {
    return [...(this.#byRun.get(runId)?.entries.values() ?? [])];
  }

  current(runId, pageId) {
    return this.entries(runId).findLast(entry => entry.page === pageId && entry.live);
  }

  clock(runId) {
    return this.#byRun.get(runId)?.run.start ?? 0;
  }
}
