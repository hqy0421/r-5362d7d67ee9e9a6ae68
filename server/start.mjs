import { fileURLToPath } from 'node:url';
import { startDeskServer } from './web.mjs';

const app = await startDeskServer({
  files: fileURLToPath(new URL('../dist', import.meta.url)),
  port: Number(process.env.EMBEDDED_PREVIEW_PORT || '4178')
});
console.log('EmbeddedPreviewLoad · ' + app.origin);
