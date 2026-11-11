import test from 'node:test';
import assert from 'node:assert/strict';
import { opcpay, opcpayError } from '../index.mjs';

test('交易查询保留四种核验状态和可空证据，不误用购买记录查询', async () => {
  const original = globalThis.fetch;
  const client = new opcpay({ apiKey: 'query-fixture-only' });
  const lookup = { user_id: 'authenticated-user', idempotency_key: 'persisted-purchase' };
  try {
    for (const status of ['PAID', 'PENDING', 'REFUNDED', 'UNKNOWN']) {
      const result = {
        project_id: 'opc_fixture', ...lookup, status,
        trade_no: ['PAID', 'REFUNDED'].includes(status) ? 'fixture-trade' : null,
        checked_at: status === 'UNKNOWN' ? null : '2026-11-12T01:00:00Z',
        status_source: status === 'UNKNOWN' ? null : 'ALIPAY_PURCHASE_QUERY_V3',
        created_at: '2026-11-12T00:59:00Z', fetched_at: '2026-11-12T01:00:10Z',
      };
      let calls = 0;
      globalThis.fetch = async (url, options) => {
        calls++;
        assert.equal(url, 'https://ai6666.com/opcpay/api/pay/v1/transactions/query');
        assert.equal(options.method, 'POST');
        assert.deepEqual(JSON.parse(options.body), lookup);
        assert.equal(options.headers.Authorization, 'Bearer query-fixture-only');
        return new Response(JSON.stringify(result), { status: 200 });
      };
      assert.deepEqual(await client.transactionQuery(lookup), result);
      assert.equal(calls, 1);
    }
  } finally { globalThis.fetch = original; }
});

test('交易查询未找到和限流保留错误，不新建购买或自动重试', async () => {
  const original = globalThis.fetch;
  try {
    for (const [status, code] of [[404, 'NOT_FOUND'], [429, 'RATE_LIMITED']]) {
      let calls = 0;
      globalThis.fetch = async () => {
        calls++;
        return new Response(JSON.stringify({ error: 'query unavailable', error_code: code, retryable: status === 429 }), { status, headers: { 'x-request-id': 'query-fixture' } });
      };
      await assert.rejects(() => new opcpay({ apiKey: 'fixture' }).transactionQuery({ user_id: 'user', idempotency_key: 'purchase' }), error =>
        error instanceof opcpayError && error.status === status && error.code === code && error.requestId === 'query-fixture');
      assert.equal(calls, 1);
    }
  } finally { globalThis.fetch = original; }
});
