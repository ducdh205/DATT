import type { Express, Router } from 'express';

// Lấy danh sách route từ cấu trúc bên trong của Express 4, để kiểm tra route nào cũng có trong tài liệu /docs.

type Layer = {
  route?: { path: string; methods: Record<string, boolean> };
  name: string;
  handle: Router & { stack?: Layer[] };
  regexp: RegExp;
};

/** Mount path of a router layer, recovered from Express 4's compiled regexp (static mounts only). */
function mountPath(layer: Layer): string {
  return layer.regexp.source
    .replace('^', '')
    .replace('\\/?(?=\\/|$)', '')
    .replace(/\\\//g, '/');
}

/** Every "METHOD /path" served by the app, with Express params rewritten to OpenAPI {param}. */
export function listRoutes(app: Express): string[] {
  const out: string[] = [];
  const walk = (stack: Layer[], prefix: string) => {
    for (const layer of stack) {
      if (layer.route) {
        const path = (prefix + layer.route.path).replace(/:(\w+)/g, '{$1}').replace(/\/$/, '') || '/';
        for (const m of Object.keys(layer.route.methods)) out.push(`${m.toUpperCase()} ${path}`);
      } else if (layer.name === 'router' && layer.handle.stack) {
        walk(layer.handle.stack, prefix + mountPath(layer));
      }
    }
  };
  walk((app as unknown as { _router: { stack: Layer[] } })._router.stack, '');
  return out.filter((r) => r.includes(' /api/') || r.includes(' /internal/'));
}
