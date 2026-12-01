import http from 'http';
import type { AddressInfo } from 'net';
import { HttpNotifier } from '../src/services/notifier.service';

type Received = { url?: string; key?: string; body: unknown };

function startServer(status = 200): Promise<{ url: string; received: Received[]; close: () => Promise<void> }> {
  const received: Received[] = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      received.push({ url: req.url, key: req.headers['x-service-key'] as string, body: JSON.parse(raw) });
      res.statusCode = status;
      res.end('{}');
    });
  });
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({ url: `http://127.0.0.1:${port}`, received, close: () => new Promise((r) => server.close(() => r())) });
    }),
  );
}

const flush = () => new Promise((r) => setTimeout(r, 200));

describe('HttpNotifier', () => {
  it('POSTs {homestayId} and {docIds, deleted} to /ingest/sync with the service key', async () => {
    const srv = await startServer();
    const n = new HttpNotifier(srv.url, 'k123');
    n.syncHomestay(7);
    n.syncDocs(['kb:1'], true);
    await flush();
    await srv.close();
    expect(srv.received).toEqual([
      { url: '/ingest/sync', key: 'k123', body: { homestayId: 7 } },
      { url: '/ingest/sync', key: 'k123', body: { docIds: ['kb:1'], deleted: true } },
    ]);
  });

  it('never throws when ai-service is down or errors; only warns', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const down = new HttpNotifier('http://127.0.0.1:1', 'k');
    expect(() => down.syncHomestay(1)).not.toThrow();
    const srv = await startServer(500);
    new HttpNotifier(srv.url, 'k').syncDocs(['kb:2']);
    await flush();
    await srv.close();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
