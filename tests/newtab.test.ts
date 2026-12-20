import test from 'node:test';
import assert from 'node:assert/strict';
import { moveCard, parseCards } from '../src/shared/newtab.ts';

test('new tab cards: unknown and repeated names are dropped, order is kept', () => {
  assert.deepEqual(parseCards('todo|x|frequent|todo|constructor'), ['todo', 'frequent']);
  assert.deepEqual(parseCards(''), []);
  assert.deepEqual(moveCard(['a', 'b', 'c'], 'b', -1), ['b', 'a', 'c']);
  assert.deepEqual(moveCard(['a', 'b'], 'b', 1), ['a', 'b']);
});
