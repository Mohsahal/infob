import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import contactHandler from './api/contact.js'

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function syncEnv(mode) {
  const env = loadEnv(mode, process.cwd(), '');
  for (const key of ['RESEND_API_KEY', 'RESEND_FROM_EMAIL', 'RESEND_TO_EMAIL']) {
    if (env[key]) {
      process.env[key] = env[key];
    }
  }
}

function attachContactMiddleware(server) {
  syncEnv(server.config.mode);

  server.middlewares.use('/api/contact', async (req, res, next) => {
    if (!req.url || req.url === '/' || req.url.startsWith('/?')) {
      try {
        syncEnv(server.config.mode);
        const rawBody = await readRequestBody(req);
        req.body = rawBody || {};

        const wrappedRes = {
          statusCode: 200,
          status(code) {
            this.statusCode = code;
            return this;
          },
          json(payload) {
            res.statusCode = this.statusCode;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(payload));
            return this;
          },
        };

        await contactHandler(req, wrappedRes);
      } catch (error) {
        next(error);
      }
      return;
    }
    next();
  });
}

function localContactApiPlugin() {
  return {
    name: 'local-contact-api',
    configureServer(server) {
      attachContactMiddleware(server);
    },
    configurePreviewServer(server) {
      attachContactMiddleware(server);
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), localContactApiPlugin()],
  build: {
    outDir: 'src/dist',
  },
  server: {
    port: 5173,
    host: true,
  },
})
