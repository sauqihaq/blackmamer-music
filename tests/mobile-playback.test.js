import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/audio/mobilePlayback.ts', import.meta.url), 'utf8');
function load(window = {}) {
  const exports = {};
  const code = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2021, module: ts.ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(code, { exports, window, Blob });
  return exports;
}

test('the native Android demo catalog ships with ten Opus loops', () => {
  for (let i = 1; i <= 10; i++) {
    const id = 'bm-' + String(i).padStart(2, '0');
    const bytes = readFileSync(new URL('../public/loops/' + id + '.ogg', import.meta.url));
    assert.equal(bytes.toString('ascii', 0, 4), 'OggS');
    assert.ok(bytes.subarray(0, 100).includes('OpusHead'));
  }
});

test('mobile songs have exact finite duration, repeated stereo samples and no silent tail', async () => {
  const buffer = {
    length: 2, sampleRate: 8000, numberOfChannels: 2,
    getChannelData: ch => ch ? [-1, 0.5] : [1, -0.5],
  };
  const binary = load().mobileSong(buffer, 5 / 8000);
  const bytes = Buffer.from(await binary.arrayBuffer());
  assert.equal(binary.type, 'audio/wav');
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.readUInt32LE(4), bytes.length - 8);
  assert.equal(bytes.readUInt32LE(24), 8000);
  assert.equal(bytes.readUInt32LE(40), 20);
  assert.equal(bytes.length, 64);
  assert.equal(bytes.readInt16LE(44), 32767);
  assert.equal(bytes.readInt16LE(46), -32767);
  assert.deepEqual(bytes.subarray(44, 52), bytes.subarray(52, 60));
  assert.deepEqual(bytes.subarray(44, 48), bytes.subarray(60));
  assert.throws(() => load().mobileSong(buffer, Infinity));
});

test('only an active app track opens a native session, and YouTube releases it', () => {
  const sent = [];
  const port = { postMessage: message => sent.push(message) };
  const window = { BlackmamerPlayback: port };
  window.top = window;
  const actions = [];
  const playback = new (load(window).AndroidPlayback)((...args) => actions.push(args));
  assert.equal(playback.connected, true);
  assert.equal(new (load().AndroidPlayback)(() => {}).connected, false);
  const track = { title: 'Song', artist: 'Artist', source: 'soundcloud' };
  playback.sync(track, false, 0, 180);
  assert.equal(sent.length, 0);
  playback.sync(track, true, 13.2, 180);
  playback.sync(track, true, 13.2, 180);
  assert.equal(sent.length, 1);
  assert.equal(JSON.parse(sent[0]).position, 13200);
  port.onmessage({data:'seekto:65.75'});
  assert.deepEqual(actions, [['seekto', 65.75]]);
  playback.sync(track, false, 17, 180);
  assert.equal(JSON.parse(sent[1]).playing, false);
  playback.sync({...track, source:'youtube'}, true, 0, 200);
  assert.equal(sent[2], 'stop');
  playback.dispose();
  assert.equal(port.onmessage, null);
  assert.equal(sent.length, 3);
});

test('subframes cannot publish playback state', () => {
  const window = { top: {}, BlackmamerPlayback: {postMessage: () => assert.fail('unexpected message')} };
  const playback = new (load(window).AndroidPlayback)(() => {});
  playback.sync({title:'X',artist:'Y',source:'stream'}, true, 0, 200);
});
