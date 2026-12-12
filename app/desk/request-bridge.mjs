function requestAddress(origin, run) {
  const address = new URL('/api/run-requests', origin);
  address.searchParams.set('run', run);
  return address;
}

export class ProfileBridge {
  #origin;
  #report;
  #generation = 0;

  constructor(origin) {
    this.#origin = origin;
  }

  reset() {
    this.#report = null;
    this.#generation += 1;
  }

  async read(run) {
    const generation = ++this.#generation;
    const response = await fetch(requestAddress(this.#origin, run), { cache: 'no-store' });
    if (!response.ok) throw new Error('未取到本地服务请求账');
    const rows = await response.json();
    if (generation === this.#generation) this.#report = { run, rows };
    return rows;
  }

  current(run) {
    return this.#report?.run === run ? this.#report.rows : null;
  }
}
