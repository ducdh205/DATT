import { extendZodWithOpenApi, OpenAPIRegistry, OpenApiGeneratorV3 } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { type Endpoint, endpoints } from './endpoints';

/** Tạo tài liệu OpenAPI (trang /docs) từ danh sách trong endpoints.ts. */

extendZodWithOpenApi(z);

const errorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) }).openapi('Error');

/** Cách đăng nhập của một API: không cần, X-Service-Key, hoặc JWT. */
function securityFor(auth: Endpoint['auth']): Record<string, string[]>[] | undefined {
  if (auth === 'public') return undefined;
  if (auth === 'service') return [{ serviceKey: [] }];
  if (auth === 'optional') return [{}, { bearerAuth: [] }];
  return [{ bearerAuth: [] }];
}

function describe(endpoint: Endpoint): string {
  let text = endpoint.summary;
  if (!['public', 'optional', 'service'].includes(endpoint.auth)) text += ` — vai trò: ${endpoint.auth}`;
  if (endpoint.errors) text += `\n\nLỗi nghiệp vụ: ${endpoint.errors.join(', ')}`;
  return text;
}

function responsesFor(endpoint: Endpoint) {
  const responses: Record<number, { description: string; content?: { 'application/json': { schema: typeof errorSchema } } }> = {
    [endpoint.status ?? 200]: { description: 'Thành công: `{ data, meta? }`' },
    400: {
      description: 'VALIDATION_ERROR hoặc lỗi nghiệp vụ',
      content: { 'application/json': { schema: errorSchema } },
    },
  };
  if (endpoint.auth !== 'public') responses[401] = { description: 'UNAUTHORIZED' };
  return responses;
}

function generateDocument() {
  const registry = new OpenAPIRegistry();
  registry.registerComponent('securitySchemes', 'bearerAuth', { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' });
  registry.registerComponent('securitySchemes', 'serviceKey', { type: 'apiKey', in: 'header', name: 'X-Service-Key' });
  registry.register('Error', errorSchema);

  for (const endpoint of endpoints) {
    registry.registerPath({
      method: endpoint.method,
      path: endpoint.path,
      tags: [endpoint.tag],
      summary: endpoint.summary,
      description: describe(endpoint),
      security: securityFor(endpoint.auth),
      request: {
        params: endpoint.params,
        query: endpoint.query as z.AnyZodObject | undefined,
        body: endpoint.body && { content: { 'application/json': { schema: endpoint.body } } },
      },
      responses: responsesFor(endpoint),
    });
  }

  return new OpenApiGeneratorV3(registry.definitions).generateDocument({
    openapi: '3.0.3',
    info: {
      title: 'Homestay backend API',
      version: '1.0.0',
      description: 'API nghiệp vụ mà web và trợ lý AI gọi. Thành công `{data, meta?}`, lỗi `{error:{code,message}}`.',
    },
    servers: [{ url: '/' }],
  });
}

let document: ReturnType<typeof generateDocument> | undefined;

/** Tạo một lần ở lần gọi đầu tiên, các lần sau dùng lại. */
export function buildOpenApiDocument() {
  document ??= generateDocument();
  return document;
}
