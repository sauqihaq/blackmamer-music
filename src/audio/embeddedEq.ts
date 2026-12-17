import { isTauri } from '../services/platform';

type Provider = 'youtube' | 'soundcloud';
type EqStatus = 'waiting' | 'active' | 'off' | 'unavailable';
type Connection = { port: MessagePort; frame: HTMLIFrameElement; status: EqStatus };

const connections = new Map<Provider, Connection>();
let provider: Provider | undefined;
let gains: number[] | null = null;

function publishStatus() {
  const connection = provider && connections.get(provider);
  const state = connection?.frame.isConnected ? connection.status : 'waiting';
  if (document.documentElement.dataset.bmNativeEq === state) return;
  document.documentElement.dataset.bmNativeEq = state;
  window.dispatchEvent(new Event('bm-eq-status'));
}

if (isTauri()) {
  window.addEventListener('message', event => {
    if (event.data !== 'bm-eq:ready') return;
    const kind = event.origin === 'https://www.youtube.com' ? 'youtube'
      : event.origin === 'https://w.soundcloud.com' ? 'soundcloud' : null;
    if (!kind) return;
    const frame = Array.from(document.querySelectorAll('iframe')).find(f => f.contentWindow === event.source);
    if (!frame?.contentWindow || !frame.src.startsWith(event.origin + (kind === 'youtube' ? '/embed/' : '/player/'))) return;
    connections.get(kind)?.port.close();
    const { port1, port2 } = new MessageChannel();
    const connection: Connection = { port: port1, frame, status: 'waiting' };
    connections.set(kind, connection);
    port1.onmessage = ({ data }) => {
      if (connections.get(kind) !== connection || !['waiting', 'active', 'off', 'unavailable'].includes(data)) return;
      connection.status = data;
      if (provider === kind) publishStatus();
    };
    frame.contentWindow.postMessage('bm-eq:connect', event.origin, [port2]);
    port1.postMessage(kind === provider ? gains : null);
    publishStatus();
  });
}

export function syncEmbeddedEq(source: string | undefined, bands: number[] | null) {
  if (!isTauri()) return;
  provider = source === 'youtube' || source === 'soundcloud' ? source : undefined;
  gains = bands;
  for (const [kind, connection] of connections) {
    if (!connection.frame.isConnected) {
      connection.port.close();
      connections.delete(kind);
    } else {
      connection.port.postMessage(provider === kind ? gains : null);
    }
  }
  publishStatus();
}
