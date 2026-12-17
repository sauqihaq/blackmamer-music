let session;

function stop() {
  if (!session) return;
  const { tabId, media, context, port, timer } = session;
  session = null;
  clearTimeout(timer);
  port?.disconnect();
  media.getTracks().forEach(track => track.stop());
  void context.close();
  void chrome.runtime.sendMessage({ type: 'ended', tabId }).catch(() => {});
}

async function start(tabId, streamId) {
  const media = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } },
    video: false,
  });
  const context = new AudioContext({ latencyHint: 'interactive' });
  const input = context.createMediaStreamSource(media);
  const filters = [60, 230, 1000, 4000, 14000].map((hz, i) => {
    const filter = context.createBiquadFilter();
    filter.type = i === 0 ? 'lowshelf' : i === 4 ? 'highshelf' : 'peaking';
    filter.frequency.value = hz;
    filter.Q.value = 1.05;
    return filter;
  });
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -3;
  limiter.knee.value = 4;
  limiter.ratio.value = 12;
  const dry = context.createGain();
  const wet = context.createGain();
  wet.gain.value = 0;
  input.connect(dry).connect(context.destination);
  filters.reduce((node, filter) => node.connect(filter), input).connect(limiter).connect(wet).connect(context.destination);
  session = { tabId, media, context, dry, wet, filters, timer: setTimeout(stop, 5000) };
  media.getAudioTracks()[0].addEventListener('ended', stop);
  await context.resume();
  return context.state === 'running';
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.tab || sender.id !== chrome.runtime.id) return;
  if (message.type === 'status') reply({ tabId: session?.tabId });
  if (message.type === 'start') {
    start(message.tabId, message.streamId).then(reply).catch(() => { stop(); reply(false); });
    return true;
  }
});

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'eq' || !session || session.port || port.sender.tab?.id !== session.tabId ||
      port.sender.origin !== 'https://blackmamer-music.vercel.app' || port.sender.frameId !== 0) return port.disconnect();
  const { filters, context, dry, wet, timer } = session;
  clearTimeout(timer);
  session.port = port;
  port.onDisconnect.addListener(stop);
  port.onMessage.addListener(gains => {
    const apply = Array.isArray(gains) && gains.length === 5 &&
      gains.every(v => Number.isFinite(v) && Math.abs(v) <= 12) && gains.some(v => v !== 0);
    const now = context.currentTime;
    dry.gain.setTargetAtTime(apply ? 0 : 1, now, 0.008);
    wet.gain.setTargetAtTime(apply ? 1 : 0, now, 0.008);
    filters.forEach((filter, i) => filter.gain.setTargetAtTime(apply ? gains[i] : 0, now, 0.012));
  });
  port.postMessage('ready');
});
window.addEventListener('pagehide', stop);
