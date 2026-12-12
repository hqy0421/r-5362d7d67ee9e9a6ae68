import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const entrypoints = ['index.html', 'proof.html', 'app', 'styles'];

await mkdir(dist, { recursive: true });
for (const path of entrypoints) {
  await cp(join(root, path), join(dist, path), { recursive: true, force: true });
}

async function filesAt(path) {
  const entries = await readdir(path, { withFileTypes: true });
  const result = [];
  for (const entry of entries) {
    const child = join(path, entry.name);
    if (entry.isDirectory()) result.push(...await filesAt(child));
    else result.push(child);
  }
  return result;
}

const files = (await filesAt(dist)).filter(file => !file.endsWith('build-manifest.json')).sort();
const manifest = {};
for (const file of files) {
  const body = await readFile(file);
  manifest[relative(dist, file).replaceAll('\\', '/')] = {
    bytes: body.length,
    sha256: createHash('sha256').update(body).digest('hex')
  };
}
await writeFile(join(dist, 'build-manifest.json'), JSON.stringify({ entries: entrypoints, files: manifest }, null, 2));
console.log('Built ' + files.length + ' browser files to dist');
