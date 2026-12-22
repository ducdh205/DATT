import express, { type Express } from 'express';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import { config } from './config';
import { buildOpenApiDocument } from './openapi';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware';
import { NoopNotifier, type Notifier, setNotifier } from './services/notifier.service';
import { apiRoutes } from './routes';
import { internalRoutes } from './routes/internal.routes';

export type AppDeps = { notifier?: Notifier };

/** Tạo app Express. Test truyền vào một notifier giả để không gọi ai-service thật. */
export function createApp(deps: AppDeps = {}): Express {
  setNotifier(deps.notifier ?? new NoopNotifier());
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

  // Ảnh phòng đã tải lên: chỉ xem được từng file, không xem được danh sách thư mục.
  app.use('/uploads', express.static(config.uploadDir, { dotfiles: 'deny', index: false, maxAge: '7d' }));
  app.use('/api/v1', apiRoutes());
  app.use('/internal', internalRoutes());

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
