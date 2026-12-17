// Local playback EQ for the two official embeds in the native app.
// Only settings and processing status cross the frame boundary, never media.
(() => {
  'use strict';
  if (window === window.top || window.parent !== window.top) return;
  const youtube = location.origin === 'https://www.youtube.com' && location.pathname.startsWith('/embed/');
  const soundcloud = location.origin === 'https://w.soundcloud.com' && /^\/player\/?$/.test(location.pathname);
  if (!youtube && !soundcloud) return;

  const frequencies = [60, 230, 1000, 4000, 14000];
  const nodes = new WeakMap();
  let context;
  let current;
  let gains;
  let port;
  let reported;

  function status(state) {
    if (!port || state === reported) return;
    reported = state;
    port.postMessage(state);
  }

  const Audio = window.AudioContext || window.webkitAudioContext;
  const createSource = Audio?.prototype.createMediaElementSource;
  function setBands(graph, values) {
    const now = graph.source.context.currentTime;
    graph.filters.forEach((filter, i) => {
      filter.gain.cancelScheduledValues(now);
      filter.gain.setTargetAtTime(values?.[i] ?? 0, now, 0.012);
    });
  }

  function buildFilters(ctx) {
    const filters = frequencies.map((hz, i) => {
      const filter = ctx.createBiquadFilter();
      filter.type = i === 0 ? 'lowshelf' : i === 4 ? 'highshelf' : 'peaking';
      filter.frequency.value = hz;
      filter.Q.value = 1.05;
      return filter;
    });
    for (let i = 1; i < filters.length; i++) filters[i - 1].connect(filters[i]);
    return filters;
  }

  function apply() {
    if (!port || !current) return;
    const media = current;
    const enabled = Array.isArray(gains);
    let graph = nodes.get(media);
    if (!enabled && !graph) return status('off');
    // Cross-origin media routed through Web Audio can become silent. Leave
    // unknown, protected and remote sources on the player's default output.
    if (!media.currentSrc.startsWith('blob:' + location.origin + '/') || media.mediaKeys) {
      if (graph) setBands(graph, null);
      return status(enabled ? 'unavailable' : 'off');
    }
    try {
      if (graph) context = graph.source.context;
      if (!context) {
        context = new Audio({ latencyHint: 'interactive' });
        context.onstatechange = () => {
          if (context.state === 'running') apply();
          else status('waiting');
        };
      }
      if (context.state !== 'running') {
        status('waiting');
        void context.resume().catch(() => status('unavailable'));
        return;
      }
      if (!graph) {
        const filters = buildFilters(context);
        filters[4].connect(context.destination);
        // Connect only once for the lifetime of this element. Zero gains
        // return the signal to unity without recreating the source or seeking.
        const source = createSource.call(context, media);
        source.connect(filters[0]);
        graph = { source, filters };
        nodes.set(media, graph);
      }
      setBands(graph, gains);
      status(enabled ? 'active' : 'off');
    } catch {
      status('unavailable');
    }
  }

  function playing(event) {
    const media = event.target;
    if (!(media instanceof HTMLMediaElement)) return;
    current = media;
    apply();
  }

  document.addEventListener('playing', playing, true);
  if (soundcloud && Audio) {
    // The widget creates a detached audio element and owns its source node.
    // Reuse that graph and keep the widget's volume, fade and output routing.
    Audio.prototype.createMediaElementSource = function (media) {
      const source = createSource.call(this, media);
      try {
        const filters = buildFilters(this);
        const output = filters[4];
        source.connect(filters[0]);
        Object.defineProperties(source, {
          connect: { value: output.connect.bind(output), configurable: true },
          disconnect: { value: output.disconnect.bind(output), configurable: true },
        });
        nodes.set(media, { source, filters });
        media.addEventListener('playing', playing);
        this.addEventListener('statechange', () => {
          if (current === media && this.state === 'running') apply();
        });
        if (!media.paused) { current = media; apply(); }
      } catch {
        status('unavailable');
      }
      return source;
    };
  }

  window.addEventListener('message', event => {
    if (event.source !== parent || event.data !== 'bm-eq:connect' || !event.ports[0]) return;
    if (!['http://tauri.localhost', 'https://tauri.localhost', 'tauri://localhost',
           'http://localhost:1420'].includes(event.origin)) return;
    port?.close();
    port = event.ports[0];
    reported = undefined;
    port.onmessage = ({ data }) => {
      if (data !== null && !(Array.isArray(data) && data.length === 5 &&
          data.every(v => Number.isFinite(v) && Math.abs(v) <= 12))) return;
      gains = data;
      apply();
    };
  });
  parent.postMessage('bm-eq:ready', '*');
  window.addEventListener('pagehide', () => {
    status('unavailable');
    port?.close();
  });
})();
