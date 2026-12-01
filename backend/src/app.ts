import express, { type Express } from 'express';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import { buildOpenApiDocument } from './openapi';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware';
import { NoopNotifier, type Notifier } from './services/notifier.service';
import { apiRoutes } from './routes';
import { internalRoutes } from './routes/internal.routes';

export type AppDeps = { notifier?: Notifier };

export function createApp(deps: AppDeps = {}): Express {
  const notifier = deps.notifier ?? new NoopNotifier();
  const app = express();
  app.disable('x-powered-by');
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/docs.json', (_req, res) => {
    res.json(buildOpenApiDocument());
  });
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(undefined, { swaggerOptions: { url: '/docs.json' } }));

  app.use('/api/v1', apiRoutes({ notifier }));
  app.use('/internal', internalRoutes());

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
