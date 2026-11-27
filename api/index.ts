import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../server.ts';

let cachedApp: Awaited<ReturnType<typeof createApp>> | null = null;
let appPromise: Promise<Awaited<ReturnType<typeof createApp>>> | null = null;

async function getApp() {
  if (cachedApp) return cachedApp;
  if (!appPromise) {
    appPromise = createApp().then((app) => {
      cachedApp = app;
      return app;
    });
  }
  return appPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const app = await getApp();
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
