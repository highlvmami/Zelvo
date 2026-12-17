import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHostList } from '../src/shared/hostlist.ts';

test('hosts file and plain lines', () => {
  const s = parseHostList('# x\n127.0.0.1 localhost\n0.0.0.0 bad.example.com\nevil.test\r\n');
  assert.deepEqual([...s], ['bad.example.com', 'evil.test']);
});
