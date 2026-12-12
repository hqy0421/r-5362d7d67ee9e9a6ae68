import { profileById } from '../app/plan/catalog.mjs';

const INTERRUPTED = 'interrupted';
const AUDIT_LIMIT = 1400;

export class RequestJournal {
  #records = [];
  #nextId = 1;
  #origin = performance.now();

  begin(path, query, request, response) {
    const record = {
      id: this.#nextId++,
      path,
      run: query.get('run') || '',
      profile: profileById(query.get('profile')).id,
      revision: query.get('revision') || '',
      startMs: this.now(),
      endMs: null,
      written: 0,
      result: 'pending',
      accept: request.headers.accept ?? ''
    };
    this.#records.push(record);
    if (this.#records.length > AUDIT_LIMIT) this.#records.splice(0, this.#records.length - AUDIT_LIMIT);
    response.once('finish', () => this.close(record, response.statusCode));
    response.once('close', () => this.close(record, INTERRUPTED));
    return record;
  }

  now() {
    return Math.round(performance.now() - this.#origin);
  }

  close(record, result) {
    if (record.endMs !== null) return;
    record.endMs = this.now();
    record.result = result;
  }

  read(run) {
    return this.#records.filter(record => record.run === run).map(record => ({ ...record }));
  }
}

export function deliveryPlan(kind, profile, revision) {
  if (kind === 'text') {
    if (profile.id === 'late-text') return { wait: 2100 };
    if (revision === 'amended') return { wait: 750 };
    return { wait: 95 };
  }
  if (profile.id === 'missing-art' && kind === 'plate') {
    return { wait: 125, status: 404 };
  }
  if (profile.id === 'slow-art' && kind === 'plate') {
    return { wait: 100, chunk: 4000, pace: 35 };
  }
  return { wait: kind === 'plate' ? 400 : 70 };
}

export function sendContent(response, record, headers, input, plan = {}) {
  const content = Buffer.isBuffer(input) ? input : Buffer.from(input);
  const status = plan.status ?? 200;
  const blockSize = plan.chunk ?? Math.max(1, content.length);
  let offset = 0;
  let timer;
  response.once('close', () => clearTimeout(timer));

  function flush() {
    if (response.destroyed) return;
    const block = content.subarray(offset, offset + blockSize);
    offset += block.length;
    if (record) record.written = offset;
    if (offset >= content.length || status >= 400) {
      response.end(block);
    } else if (response.write(block)) {
      timer = setTimeout(flush, plan.pace);
    } else {
      response.once('drain', () => {
        timer = setTimeout(flush, plan.pace);
      });
    }
  }

  function open() {
    if (response.destroyed) return;
    response.writeHead(status, { 'Content-Length': content.length, ...headers });
    flush();
  }

  if (plan.wait) timer = setTimeout(open, plan.wait);
  else open();
}
