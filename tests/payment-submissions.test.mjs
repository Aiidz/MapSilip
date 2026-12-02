import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

test('submission list counts each batch once without changing payment detail lookups', async () => {
  const batch = '11111111-1111-4111-8111-111111111111';
  const payments = [
    { id: 'a', batch_id: batch, invoice_id: 'nov', batch_first: true, status: 'pending' },
    { id: 'b', batch_id: batch, invoice_id: 'dec', batch_first: false, status: 'pending' },
    { id: 'c', batch_id: null, batch_first: true, status: 'pending' },
  ];
  const client = { auth: {}, from() {
    let rows = payments;
    const query = {
      select() { return this; },
      eq(key, value) { rows = rows.filter(row => row[key] === value); return this; },
      in(key, values) { rows = rows.filter(row => values.includes(row[key])); return this; },
      limit() { return Promise.resolve({ data: rows, error: null }); },
      or(value) { const id = value.split(',')[1].split('.').at(-1); rows = rows.filter(row => row.batch_id === id || row.id === id); return this; },
      order() { return this; },
      range(from, to) { return Promise.resolve({ data: rows.slice(from, to + 1), count: rows.length, error: null }); },
    };
    return query;
  }};
  const exports = {};
  const source = ts.transpileModule(readFileSync('app/api/operations/route.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  vm.runInNewContext(source, { exports, URLSearchParams, Date, require(name) {
    if (name === 'next/server') return { NextResponse: { json: body => body } };
    if (name.endsWith('/server')) return { createSupabaseServerClient: async () => client };
    if (name.endsWith('/identity')) return { verifyAuthSession: async () => ({ identity: { userId: 'owner' } }) };
    return {};
  }});
  const get = params => exports.GET({ nextUrl: { searchParams: new URLSearchParams(params) } });
  const list = await get({ resource: 'payments', submissions: '1' });
  assert.equal(list.count, 2);
  assert.deepEqual(Array.from(list.rows, row => row.id), ['a', 'c']);
  assert.deepEqual(Array.from(list.rows[0].batch_invoice_ids), ['nov', 'dec']);
  const detail = await get({ resource: 'payments', recordId: batch });
  assert.deepEqual(Array.from(detail.rows, row => row.id), ['a', 'b']);
  const all = await get({ resource: 'payments' });
  assert.equal(all.count, 3);
});
