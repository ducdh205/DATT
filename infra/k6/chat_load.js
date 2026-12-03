// k6 chat load test: each virtual user logs in once, then keeps sending one of 10 sample questions
// (half knowledge / RAG, half read-only actions) to POST /ai/chat and reads the whole SSE stream.
//
//   k6 run -e BASE_URL=http://127.0.0.1:5173 -e VUS=50 -e DURATION=3m infra/k6/chat_load.js
//   MODE=real (5 VU, 2 min, no thresholds) is for a real LLM: k6 run -e MODE=real ...
//
// k6 cannot read an SSE body incrementally, so first_token_ms comes from the `done` event
// (firstTokenMs, measured by ai-service from the start of the run); chat_ms is the client-side total.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE = (__ENV.BASE_URL || 'http://127.0.0.1:5173').replace(/\/$/, '');
const MODE = __ENV.MODE || 'fake';
const EMAIL = __ENV.EMAIL || 'guest1@homestay.local';
const PASSWORD = __ENV.PASSWORD || 'Demo@123';

const firstToken = new Trend('first_token_ms', true);
const chatMs = new Trend('chat_ms', true);
const chatErrors = new Rate('chat_errors');

const QUESTIONS = [
  // knowledge (RAG branch)
  'Chính sách hủy linh hoạt cho phép hủy miễn phí trước bao lâu?',
  'Đi từ phố cổ Hội An ra biển An Bàng mất bao lâu?',
  'Mùa lúa chín ở Tam Cốc vào khoảng tháng mấy?',
  'Tháng 11 ở Hà Giang thời tiết có lạnh không?',
  'Nội quy giờ giấc yên tĩnh ở các homestay thế nào?',
  // read-only actions (agent + search_rooms / details)
  'Tìm phòng ở Đà Lạt cho 2 người',
  'Tìm phòng ở Sa Pa cho 4 người',
  'Có phòng nào ở Hội An giá dưới 800 nghìn không?',
  'Tìm phòng ở Phú Quốc có hồ bơi',
  'Tìm phòng ở Ninh Bình cho gia đình 5 người',
];

const real = MODE === 'real';
export const options = {
  scenarios: {
    chat: {
      executor: 'constant-vus',
      vus: Number(__ENV.VUS || (real ? 5 : 50)),
      duration: __ENV.DURATION || (real ? '2m' : '3m'),
      gracefulStop: '60s',
    },
  },
  thresholds: real
    ? {}
    : {
        first_token_ms: ['p(95)<1500'],
        chat_errors: ['rate<0.01'],
      },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'max', 'count'],
  setupTimeout: '15m',
};

// Fake mode warms the semantic cache once, one question at a time, before the load starts: on a laptop CPU a
// cache miss costs ~25 s of reranking (bge-reranker-v2-m3, 20 chunks), and 50 users would otherwise measure that
// queue instead of the serving path. The cold-miss cost is reported separately. WARMUP=0 skips this (cold start).
export function setup() {
  if (real || __ENV.WARMUP === '0') return;
  const t = login();
  for (const message of QUESTIONS.slice(0, 5)) {
    const res = http.post(`${BASE}/ai/chat`, JSON.stringify({ message }), {
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
      timeout: '180s',
      tags: { name: 'warmup' },
    });
    console.log(`warmup ${res.status} ${Math.round(res.timings.duration)} ms: ${message}`);
  }
}

let token = null; // one login per virtual user (module state is per VU)

function login() {
  const res = http.post(`${BASE}/api/auth/login`, JSON.stringify({ email: EMAIL, password: PASSWORD }), {
    headers: { 'Content-Type': 'application/json' },
    tags: { name: 'login' },
  });
  check(res, { 'login 200': (r) => r.status === 200 });
  return res.status === 200 ? res.json('data.token') : null;
}

// SSE body → [{event, data}]
export function parseSse(body) {
  const out = [];
  for (const block of String(body || '').split(/\r?\n\r?\n/)) {
    let event = 'message';
    const data = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) data.push(line.slice(5).trim());
    }
    if (data.length) {
      let parsed = data.join('\n');
      try {
        parsed = JSON.parse(parsed);
      } catch (_) {
        /* keep text */
      }
      out.push({ event, data: parsed });
    }
  }
  return out;
}

export default function () {
  if (!token) token = login();
  if (!token) {
    chatErrors.add(1);
    sleep(1);
    return;
  }
  const message = QUESTIONS[Math.floor(Math.random() * QUESTIONS.length)];
  const res = http.post(`${BASE}/ai/chat`, JSON.stringify({ message }), {
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    timeout: real ? '180s' : '60s',
    tags: { name: 'chat' },
  });
  const events = res.status === 200 ? parseSse(res.body) : [];
  const done = events.find((e) => e.event === 'done');
  const failed = res.status !== 200 || !done || events.some((e) => e.event === 'error') || !events.some((e) => e.event === 'token');
  chatErrors.add(failed ? 1 : 0);
  chatMs.add(res.timings.duration);
  if (done && typeof done.data.firstTokenMs === 'number') firstToken.add(done.data.firstTokenMs);
  check(res, { 'chat 200': (r) => r.status === 200, 'stream done without error': () => !failed });
  sleep(1 + Math.random()); // think time between messages
}
