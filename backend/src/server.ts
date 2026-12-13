import express from 'express';
import { createServer } from 'node:http';
import { api, paymentPages } from './api.ts';
import { config } from './config.ts';
import { openDb } from './db.ts';
import { Hub } from './realtime.ts';
import { seedDemo, seedReference } from './seed.ts';
import { startJobs } from './sim.ts';

export function createApp(opts: { dbPath?: string; demo?: boolean } = {}) {
  const db = openDb(opts.dbPath);
  seedReference(db);
  if (opts.demo ?? process.env.SEED_DEMO !== 'false') seedDemo(db);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && config.corsOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
  });

  const hub = new Hub(db);
  const { router, announcePending, publishDriver } = api(db, hub);
  app.use(paymentPages(db, hub, announcePending));
  app.use('/v1', router);

  const server = createServer(app);
  hub.attach(server);
  const stopJobs = startJobs(db, hub, publishDriver);
  server.on('close', () => { stopJobs(); db.close(); });
  return { app, server, db, hub };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { server } = createApp();
  server.listen(config.port, () => {
    console.log(`Fast-Ride API on :${config.port}  (payments: ${config.payanywhere.mode}, dev auth: ${config.devAuth}, simulated chauffeurs: ${config.simulateDrivers})`);
  });
}
