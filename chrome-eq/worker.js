const origin = 'https://blackmamer-music.vercel.app';
let busy = false;

async function badge(tabId, text, title) {
  await Promise.all([
    chrome.action.setBadgeText({ tabId, text }),
    chrome.action.setBadgeBackgroundColor({ tabId, color: text === 'EQ' ? '#08755a' : '#ad4221' }),
    chrome.action.setTitle({ tabId, title }),
  ]).catch(() => {});
}

async function hasAudioPage() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  return contexts.length > 0;
}

async function release(tabId) {
  if (await hasAudioPage()) await chrome.offscreen.closeDocument();
  if (tabId != null) await badge(tabId, '', 'Blackmamer Music · Aktifkan EQ tab');
}

// One tab per activation. Only the user's toolbar click can start audio processing.
chrome.action.onClicked.addListener(async tab => {
  if (busy || !tab.id) return;
  if (!tab.url?.startsWith(origin + '/')) {
    await badge(tab.id, '!', 'Klik di tab blackmamer-music.vercel.app');
    return;
  }
  busy = true;
  try {
    if (await hasAudioPage()) {
      const previous = await chrome.runtime.sendMessage({ type: 'status' }).catch(() => null);
      await release(previous?.tabId);
      if (previous?.tabId === tab.id) return;
    }
    const ready = await chrome.tabs.sendMessage(tab.id, { type: 'ready' });
    if (!ready) throw new Error('Reload required');
    await chrome.offscreen.createDocument({
      url: 'audio.html', reasons: ['USER_MEDIA'],
      justification: 'Proses suara tab Blackmamer Music secara lokal dengan lima filter EQ.',
    });
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
    const ok = await chrome.runtime.sendMessage({ type: 'start', streamId, tabId: tab.id });
    if (!ok || !await chrome.tabs.sendMessage(tab.id, { type: 'connect' })) throw new Error('EQ unavailable');
    await badge(tab.id, 'EQ', 'Blackmamer Music · Matikan EQ tab');
  } catch {
    await release(tab.id);
    await badge(tab.id, '!', 'Muat ulang Blackmamer Music, putar lagu, lalu klik lagi');
  } finally {
    busy = false;
  }
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.type !== 'ended' || sender.url !== chrome.runtime.getURL('audio.html')) return;
  void badge(message.tabId, '', 'Blackmamer Music · Aktifkan EQ tab');
});
