import { spawn } from 'node:child_process';
import { access, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as later } from 'node:timers/promises';

const home = fileURLToPath(new URL('../.chromium', import.meta.url));

export async function between(check, label, timeout = 8000) {
  const end = Date.now() + timeout;
  let lastError;
  while (Date.now() < end) {
    try {
      const value = await check();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await later(35);
  }
  throw new Error('Timed out: ' + label, { cause: lastError });
}

async function browserExecutable() {
  const candidates = [
    process.env.CHROMIUM_BIN,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome'
  ].filter(Boolean);
  for (const exe of candidates) {
    if (await access(exe).then(() => true, () => false)) return exe;
  }
  throw new Error('Set CHROMIUM_BIN to an installed Chromium browser.');
}

class Protocol {
  #socket;
  #counter = 0;
  #pending = new Map();

  constructor(socket) {
    this.#socket = socket;
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data);
      const callback = this.#pending.get(message.id);
      if (!callback) return;
      this.#pending.delete(message.id);
      if (message.error) callback.reject(new Error(message.error.message));
      else callback.resolve(message.result);
    });
    socket.addEventListener('close', () => {
      for (const callback of this.#pending.values()) callback.reject(new Error('Chromium connection closed'));
      this.#pending.clear();
    });
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      if (this.#socket.readyState !== WebSocket.OPEN) return reject(new Error('Chromium WebSocket unavailable'));
      const id = ++this.#counter;
      this.#pending.set(id, { resolve, reject });
      this.#socket.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.#socket.close();
  }
}

async function protocol(endpoint) {
  const socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  return new Protocol(socket);
}

export async function launchChromium() {
  await mkdir(home, { recursive: true });
  const userData = await mkdtemp(join(home, 'preview-'));
  const executable = await browserExecutable();
  const instance = spawn(executable, [
    '--headless=new', '--disable-background-networking', '--disable-component-update',
    '--disable-default-apps', '--no-first-run', '--no-default-browser-check',
    '--no-proxy-server', '--remote-debugging-port=0', '--user-data-dir=' + userData,
    'about:blank'
  ], {
    windowsHide: true,
    stdio: 'ignore'
  });
  try {
    const port = await between(async () => {
      const active = await readFile(join(userData, 'DevToolsActivePort'), 'utf8');
      return active.split(/\r?\n/)[0];
    }, 'browser debugging port', 15000);
    const base = 'http://127.0.0.1:' + port;
    const discovery = await (await fetch(base + '/json/version')).json();
    const browser = await protocol(discovery.webSocketDebuggerUrl);
    const version = await browser.send('Browser.getVersion');

    return {
      version,
      async page() {
        const target = await (await fetch(base + '/json/new?about:blank', { method: 'PUT' })).json();
        const connection = await protocol(target.webSocketDebuggerUrl);
        await connection.send('Page.enable');
        await connection.send('Runtime.enable');
        await connection.send('Emulation.setDeviceMetricsOverride', {
          width: 1360, height: 860, deviceScaleFactor: 1, mobile: false
        });
        async function evaluate(expression) {
          const result = await connection.send('Runtime.evaluate', {
            expression, awaitPromise: true, returnByValue: true, userGesture: true
          });
          if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? expression);
          return result.result.value;
        }
        return {
          evaluate,
          send: (method, args) => connection.send(method, args),
          goto: async url => {
            const result = await connection.send('Page.navigate', { url });
            if (result.errorText) throw new Error(result.errorText);
            await between(() => evaluate('location.href === ' + JSON.stringify(url) + ' && document.readyState === "complete"'),
              'navigation ' + url);
          },
          wait: (expression, label = expression, duration) => between(() => evaluate(expression), label, duration),
          click: css => evaluate('(() => { const node = document.querySelector(' +
            JSON.stringify(css) + '); if (!node || node.disabled) throw Error("Cannot click " + ' +
            JSON.stringify(css) + '); node.click(); return true; })()'),
          async close() {
            connection.close();
            await fetch(base + '/json/close/' + target.id);
          }
        };
      },
      async close() {
        await browser.send('Browser.close').catch(() => {});
        browser.close();
        await later(200);
        if (instance.exitCode === null) instance.kill();
        await rm(userData, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
      }
    };
  } catch (error) {
    instance.kill();
    await rm(userData, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
    throw error;
  }
}
