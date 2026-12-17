import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../src-tauri/src/player-eq.js', import.meta.url), 'utf8');
const preset = [6.5, 4, -0.5, 1, 2];

function fixture(url = 'https://www.youtube.com/embed/demo') {
  const location = new URL(url);
  const events = {};
  const statuses = [];
  const filters = [];
  const sources = [];
  class Media {
    paused = true;
    currentSrc = 'blob:' + location.origin + '/track';
    addEventListener(name, cb) { this[name] = cb; }
  }
  class Node {
    connect(output) { this.output = output; return output; }
    disconnect() { this.output = null; }
  }
  class AudioContext {
    currentTime = 1;
    state = 'running';
    destination = new Node();
    createBiquadFilter() {
      const gain = {
        value: 0, cancelScheduledValues() {},
        setTargetAtTime(value) { this.value = value; },
      };
      const filter = Object.assign(new Node(), { frequency: {}, Q: {}, gain });
      filters.push(filter);
      return filter;
    }
    createMediaElementSource() {
      const source = Object.assign(new Node(), { context: this });
      sources.push(source);
      return source;
    }
  }
  const parent = { postMessage() {} };
  const window = { AudioContext, parent, top: parent, addEventListener(name, cb) { events[name] = cb; } };
  runInNewContext(script, { window, parent, location, HTMLMediaElement: Media, document: window });
  const media = new Media();
  const port = { postMessage(value) { statuses.push(value); } };
  return {
    media, sources, filters, AudioContext, statuses,
    connect(origin = 'http://tauri.localhost') {
      events.message?.({ source: parent, data: 'bm-eq:connect', ports: [port], origin });
      return Boolean(port.onmessage);
    },
    send(data) { port.onmessage({ data }); },
    play() { (media.playing ?? events.playing)({ target: media }); },
    gains() { return filters.map(f => f.gain.value); },
  };
}

test('only official player frames and trusted app origins connect', () => {
  assert.equal(fixture('https://example.org/embed/demo').connect(), false);
  assert.equal(fixture('https://www.youtube.com/watch').connect(), false);
  assert.equal(fixture().connect('https://example.org'), false);
  assert.ok(fixture().connect('tauri://localhost'));
  assert.ok(fixture().connect('https://tauri.localhost'));
});

test('preset changes reuse a single source and bypass returns all five bands to unity', () => {
  const f = fixture();
  f.connect();
  f.play();
  f.send(preset);
  assert.deepEqual(f.gains(), preset);
  f.send([1, 1, 1, 1, Infinity]);
  f.send([1, 1, 1, 1, 13]);
  f.send([2]);
  assert.deepEqual(f.gains(), preset);
  f.send(null);
  assert.deepEqual(f.gains(), [0, 0, 0, 0, 0]);
  f.send(preset);
  f.play();
  assert.equal(f.sources.length, 1);
  assert.equal(f.statuses.at(-1), 'active');
  f.media.mediaKeys = {};
  f.play();
  assert.deepEqual(f.gains(), [0, 0, 0, 0, 0]);
  assert.equal(f.statuses.at(-1), 'unavailable');
});

test('unknown, remote and protected media do not acquire a Web Audio source', () => {
  const f = fixture();
  f.connect();
  f.send(preset);
  for (const src of ['', 'https://example.org/song', 'blob:https://www.youtube.com.example.org/track']) {
    f.media.currentSrc = src;
    f.play();
  }
  f.media.currentSrc = 'blob:https://www.youtube.com/track';
  f.media.mediaKeys = {};
  f.play();
  assert.equal(f.sources.length, 0);
  assert.equal(f.statuses.at(-1), 'unavailable');
});

test('SoundCloud uses the widget source and preserves its downstream routing', () => {
  const f = fixture('https://w.soundcloud.com/player/');
  const context = new f.AudioContext();
  const source = context.createMediaElementSource(f.media);
  source.connect(context.destination);
  f.connect();
  f.send(preset);
  f.play();
  assert.equal(f.sources.length, 1);
  assert.deepEqual(f.gains(), preset);
  assert.equal(source.output, f.filters[0]);
  assert.equal(f.filters[4].output, context.destination);
  source.disconnect();
  assert.equal(f.filters[4].output, null);
});
