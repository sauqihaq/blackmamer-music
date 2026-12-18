import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const api = {};
const script = ts.transpileModule(readFileSync(new URL('../src/audio/audioMatch.ts', import.meta.url), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2021, module: ts.ModuleKind.CommonJS }
});
vm.runInNewContext(script.outputText, { exports: api });
const yt = { title: 'Forss – Flickermood (Official Music Video)', artist: 'ForssVEVO', youtubeId: 'video', source: 'youtube', duration: 214 };
const recording = { title: 'Flickermood', artist: 'Forss', source: 'soundcloud', duration: 214, soundcloudUrl: 'https://soundcloud.com/forss/flickermood' };

test('matches an audio source by title and artist, including Topic and VEVO names', () => {
  assert.equal(api.matchAudio(yt, [yt,recording]), recording);
  assert.equal(api.matchAudio({...yt, title: 'Flickermood', artist:'Forss - Topic'}, [recording]), recording);
  assert.equal(api.matchAudio({...yt, title: 'Flickermood'}, [recording]), recording);
});

test('rejects lookalikes, clips, playlists and different recordings', () => {
  for (const invalid of [{artist:'Other'}, {title:'Flickermood (Cover)'}, {title:'Flickermood (Remix)'},
    {duration:30}, {isPreview:true}, {soundcloudUrl:'https://soundcloud.com/forss/sets/playlist'},
    {source:'stream', audioUrl:'https://example.org/audio', duration:172}, {source:'youtube'}]) {
    assert.equal(api.matchAudio(yt, [{...recording,...invalid}]), undefined);
  }
});

test('manual choice overrides names for just the paired video', () => {
  const chosen = {title:'filename',artist:'Local File',source:'local',audioUrl:'blob:music',audioFor:['video']};
  assert.equal(api.matchAudio(yt,[recording,chosen]),chosen);
  assert.equal(api.matchAudio({...yt,youtubeId:'different'},[chosen]),undefined);
});
