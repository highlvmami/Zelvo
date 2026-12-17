import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvLogins } from '../src/shared/csv.ts';

test('browser password export', () => {
  const l = csvLogins('﻿name,url,username,password,note\r\nA,https://a.com/x,ali,"p,""q""\nr",\r\nB,https://b.com,veli,,\r\n');
  assert.deepEqual(l, [{ site: 'https://a.com/x', username: 'ali', password: 'p,"q"\nr', note: '' }]);
  assert.deepEqual(csvLogins('a,b\n1,2'), []);
});
