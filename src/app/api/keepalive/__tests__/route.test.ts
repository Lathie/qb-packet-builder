// @vitest-environment node
import { beforeEach, expect, test, vi } from 'vitest';

const limit = vi.fn(async () => ({ data: [], error: null }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => ({ from: () => ({ select: () => ({ limit }) }) }) }));

import { GET } from '../route';

beforeEach(() => { process.env.CRON_SECRET = 's3cret'; limit.mockClear(); });

const req = (auth?: string) => new Request('http://x/api/keepalive', { headers: auth ? { authorization: auth } : {} });

test('missing header → 401', async () => {
  expect((await GET(req())).status).toBe(401);
  expect(limit).not.toHaveBeenCalled();
});
test('wrong secret → 401', async () => expect((await GET(req('Bearer nope'))).status).toBe(401));
test('unset CRON_SECRET never authorizes', async () => {
  delete process.env.CRON_SECRET;
  expect((await GET(req('Bearer undefined'))).status).toBe(401);
});
test('correct secret pings the database', async () => {
  const res = await GET(req('Bearer s3cret'));
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
  expect(limit).toHaveBeenCalledWith(1);
});
