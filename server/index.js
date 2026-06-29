// App wiring: load state, mount the API, serve the client and uploaded images.

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config.js';
import { load, UPLOAD_DIR } from './store.js';
import { api } from './routes/index.js';
import { sessionMiddleware, authRoutes, authMode } from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  await load();

  const app = express();
  app.use(express.json({ limit: '12mb' })); // base64 images can be large
  app.use(sessionMiddleware());

  app.use('/auth', authRoutes);
  app.use('/api', api);
  app.use('/uploads', express.static(UPLOAD_DIR));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.listen(config.port, () => {
    console.log(`\n  🧡  Magenta Moments running at http://localhost:${config.port}`);
    console.log(`      Auth mode: ${authMode}${authMode === 'dev' ? '  (set AZURE_* env vars for real Entra SSO)' : `  (tenant ${config.auth.tenantId})`}\n`);
  });
}

main().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
