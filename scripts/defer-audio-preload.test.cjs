'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { setPreloadNone, transformHtml } = require('./defer-audio-preload.cjs');

test('audio preload is deferred without changing the source or other attributes', () => {
  const input = '<audio id="clip" src="clip.mp3" controls>';
  assert.equal(setPreloadNone(input), '<audio id="clip" src="clip.mp3" controls preload="none">');
});

test('existing preload values become none and repeated transformation is idempotent', () => {
  const first = transformHtml('<audio preload="auto" src="clip.mp3"></audio><audio preload=metadata src="other.mp3"></audio>');
  assert.equal(first.audioTags, 2);
  assert.equal(first.source, '<audio preload="none" src="clip.mp3"></audio><audio preload="none" src="other.mp3"></audio>');
  assert.equal(transformHtml(first.source).changed, false);
});

test('audio examples inside HTML comments are not modified', () => {
  const input = '<!-- <audio preload="auto" src="example.mp3"></audio> --><audio src="real.mp3"></audio>';
  assert.equal(transformHtml(input).source, '<!-- <audio preload="auto" src="example.mp3"></audio> --><audio src="real.mp3" preload="none"></audio>');
});
