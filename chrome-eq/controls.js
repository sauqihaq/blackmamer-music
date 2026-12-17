const root = document.documentElement;
let connection;

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || sender.tab) return;
  if (message.type === 'ready') return reply(root.hasAttribute('data-bm-gains'));
  if (message.type !== 'connect') return;

  const port = chrome.runtime.connect({ name: 'eq' });
  connection = port;
  const sync = () => {
    const value = root.dataset.bmGains;
    port.postMessage(value ? value.split(',').map(Number) : null);
  };
  const watch = new MutationObserver(sync);
  let active = false;
  port.onMessage.addListener(status => {
    if (status !== 'ready') return;
    active = true;
    watch.observe(root, { attributes: true, attributeFilter: ['data-bm-gains'] });
    root.dataset.bmEq = 'on';
    window.dispatchEvent(new Event('bm-eq-status'));
    sync();
    reply(true);
  });
  port.onDisconnect.addListener(() => {
    watch.disconnect();
    if (connection === port) {
      connection = null;
      delete root.dataset.bmEq;
      window.dispatchEvent(new Event('bm-eq-status'));
    }
    if (!active) reply(false);
  });
  return true;
});

window.addEventListener('pagehide', () => connection?.disconnect());
