import request from 'supertest';
import { createApp } from '../src/app';

const app = createApp();

describe('OpenAPI docs', () => {
  it('GET /docs.json serves an OpenAPI 3 spec covering the main endpoints', async () => {
    const r = await request(app).get('/docs.json');
    expect(r.status).toBe(200);
    expect(r.body.openapi).toMatch(/^3\./);
    const paths = Object.keys(r.body.paths);
    for (const p of ['/api/v1/rooms/search', '/api/v1/bookings', '/api/v1/bookings/{id}/cancel', '/api/v1/auth/login', '/internal/docs']) {
      expect(paths).toContain(p);
    }
    expect(r.body.paths['/api/v1/bookings'].post.requestBody).toBeDefined();
    expect(r.body.components.securitySchemes).toHaveProperty('bearerAuth');
  });

  it('every Express route is documented (no endpoint silently missing from the spec)', async () => {
    const spec = (await request(app).get('/docs.json')).body;
    const documented = new Set(
      Object.entries(spec.paths as Record<string, Record<string, unknown>>).flatMap(([p, ops]) =>
        Object.keys(ops).map((m) => `${m.toUpperCase()} ${p}`),
      ),
    );
    const { listRoutes } = await import('../src/openapi');
    const routes = listRoutes(app);
    // guard against a vacuous pass if route discovery breaks
    expect(routes).toContain('POST /api/v1/bookings/{id}/cancel');
    expect(routes.length).toBeGreaterThanOrEqual(34);
    const missing = routes.filter((r) => !documented.has(r));
    expect(missing).toEqual([]);
  });

  it('GET /docs serves Swagger UI', async () => {
    const r = await request(app).get('/docs/');
    expect(r.status).toBe(200);
    expect(r.text).toContain('swagger');
  });
});
