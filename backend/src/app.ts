import express, { type Express } from 'express';
import cors from 'cors';
import { errorHandler, notFoundHandler } from './middleware/error';
import { NoopNotifier, type Notifier } from './lib/notifier';

export type AppDeps = { notifier?: Notifier };

export function createApp(deps: AppDeps = {}): Express {
  const notifier = deps.notifier ?? new NoopNotifier();
  const app = express();
  app.disable('x-powered-by');
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.locals.notifier = notifier;

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
