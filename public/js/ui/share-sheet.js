import { escapeHtml } from '../constants.js';
import { mountLoopingCategoryStrip } from './looping-category-strip.js';

const svg = (body) => `<svg class="share-platform-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const SHARE_PLATFORMS = [
  { id: 'whatsapp', label: 'WhatsApp', color: '#1F9D55', mode: 'url', icon: svg('<path d="M21 11.5a8.4 8.4 0 0 1-12.5 7.3L3 20l1.3-5.2A8.4 8.4 0 1 1 21 11.5Z"/><path d="M9.5 9.2c.2 1.8 1.5 3.6 3.5 4.4l1.2-1 .9.7"/>') },
  { id: 'sms', label: 'SMS', color: '#2D8A4E', mode: 'url', icon: svg('<path d="M21 14a3 3 0 0 1-3 3H8l-5 4V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3Z"/>') },
  { id: 'instagram', label: 'Instagram', color: '#D62976', mode: 'copy', copyNote: 'Copied for Instagram — paste in your story or DM!', icon: svg('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".7" fill="currentColor" stroke="none"/>') },
  { id: 'snapchat', label: 'Snapchat', color: '#B59B00', mode: 'copy', copyNote: 'Copied for Snapchat — paste in a Snap or chat!', icon: svg('<path d="M12 3c3 0 5 2.2 5 5.4 0 1.4-.2 2.4.2 3.1.4.8 1.6 1 2.2 1.2-.3.7-1.2 1.1-2.2 1.4-.2 1.2.4 2.1 1.4 2.7-1 .7-2.2.8-3 .7-.9 1.1-2.2 1.8-3.6 1.8s-2.7-.7-3.6-1.8c-.8.1-2 0-3-.7 1-.6 1.6-1.5 1.4-2.7-1-.3-1.9-.7-2.2-1.4.6-.2 1.8-.4 2.2-1.2.4-.7.2-1.7.2-3.1C7 5.2 9 3 12 3Z"/>') },
  { id: 'facebook', label: 'Facebook', color: '#1877F2', mode: 'url', icon: svg('<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v5h4v-5h3l1-4h-4V8Z"/>') },
  { id: 'messenger', label: 'Messenger', color: '#0078FF', mode: 'copy', copyNote: 'Copied for Messenger — paste in your chat!', icon: svg('<path d="M12 3C7 3 3 6.7 3 11.3c0 2.5 1.2 4.8 3.2 6.3V21l3-1.7c.9.2 1.8.4 2.8.4 5 0 9-3.7 9-8.4S17 3 12 3Z"/><path d="m8 13.5 2.8-3 2.4 2 2.8-3"/>') },
  { id: 'x', label: 'X', color: '#19241D', mode: 'url', icon: svg('<path d="M5 4l14 16M19 4L5 20"/>') },
  { id: 'tiktok', label: 'TikTok', color: '#19241D', mode: 'copy', copyNote: 'Copied for TikTok — paste in your caption or DM!', icon: svg('<path d="M14 4v10.2a3.8 3.8 0 1 1-3-3.7"/><path d="M14 4c.6 2.2 2.2 3.8 4.5 4"/>') },
  { id: 'gmail', label: 'Gmail', color: '#D93025', mode: 'url', icon: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>') },
  { id: 'telegram', label: 'Telegram', color: '#1C8ADB', mode: 'url', icon: svg('<path d="M21 4 3 11l6.5 2.5L18 7l-6.5 8.5L17 20l4-16Z"/>') },
  { id: 'email', label: 'Email', color: '#5A6B61', mode: 'url', icon: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>') },
  { id: 'linkedin', label: 'LinkedIn', color: '#0A66C2', mode: 'url', icon: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10v7M8 7v.1M12 17v-7M12 13a2.5 2.5 0 0 1 5 0v4"/>') },
  { id: 'reddit', label: 'Reddit', color: '#E03D00', mode: 'url', icon: svg('<circle cx="12" cy="13.5" r="6"/><circle cx="10" cy="13" r=".7" fill="currentColor" stroke="none"/><circle cx="14" cy="13" r=".7" fill="currentColor" stroke="none"/><path d="M9.5 15.8c1 .7 4 .7 5 0M12 7.5 14 4l3 1"/>') },
  { id: 'copy', label: 'Copy link', color: '#2D5A3D', mode: 'copy', copyNote: 'Link copied!', icon: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5"/>') },
];

const NATIVE_PLATFORM = {
  id: 'native',
  label: 'More apps',
  color: '#4F5F56',
  mode: 'native',
  icon: svg('<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>'),
};

export function getSharePlatforms() {
  return typeof navigator?.share === 'function'
    ? [...SHARE_PLATFORMS, NATIVE_PLATFORM]
    : [...SHARE_PLATFORMS];
}

export function buildPlatformShareUrl(platformId, { title = '', text = '', url = '' } = {}) {
  const cleanTitle = String(title || '').trim();
  const cleanText = String(text || '').trim();
  const cleanUrl = String(url || '').trim();
  const fullText = [cleanText, cleanUrl].filter(Boolean).join('\n');
  const enc = encodeURIComponent;
  switch (platformId) {
    case 'whatsapp': return `https://wa.me/?text=${enc(fullText)}`;
    case 'sms': return `sms:?&body=${enc(fullText)}`;
    case 'facebook': return `https://www.facebook.com/sharer/sharer.php?u=${enc(cleanUrl)}&quote=${enc(cleanText)}`;
    case 'x': return `https://twitter.com/intent/tweet?text=${enc(cleanText)}&url=${enc(cleanUrl)}`;
    case 'gmail': return `https://mail.google.com/mail/?view=cm&fs=1&su=${enc(cleanTitle)}&body=${enc(fullText)}`;
    case 'telegram': return `https://t.me/share/url?url=${enc(cleanUrl)}&text=${enc(cleanText)}`;
    case 'email': return `mailto:?subject=${enc(cleanTitle)}&body=${enc(fullText)}`;
    case 'linkedin': return `https://www.linkedin.com/sharing/share-offsite/?url=${enc(cleanUrl)}`;
    case 'reddit': return `https://www.reddit.com/submit?url=${enc(cleanUrl)}&title=${enc(cleanTitle)}`;
    default: return null;
  }
}

function formatNames(names) {
  if (names.length <= 1) return names[0] || '';
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

export function summarizeMultiShare(selectedPlatforms = [], { opened = [], blocked = [], copied = false } = {}) {
  const copyLabels = selectedPlatforms
    .filter(p => p.mode === 'copy' && p.id !== 'copy')
    .map(p => p.label);
  const parts = [];
  if (opened.length) parts.push(`Opened ${formatNames(opened)}`);
  if (copied) {
    if (copyLabels.length) parts.push(`Copied for ${formatNames(copyLabels)}`);
    else if (!opened.length && !blocked.length) parts.push('Link copied');
  }
  if (blocked.length) parts.push(`Tap below for ${formatNames(blocked)}`);
  if (!parts.length) return 'Ready to share.';
  const joined = parts.join(' · ');
  return `${joined}${copyLabels.length && copied && !opened.length && !blocked.length ? ' — paste to share!' : '.'}`;
}

async function copyShareText(payload) {
  const fullText = [payload.text, payload.url].filter(Boolean).join('\n');
  try {
    await navigator.clipboard.writeText(fullText);
    return true;
  } catch {
    return false;
  }
}

function getPreviewHost(url) {
  try { return new URL(url).host; } catch { return ''; }
}

export async function openShareSheet({ heading = 'Share', title = '', text = '', url = '', copyToast = 'Link copied!' } = {}, ctx) {
  const payload = { title: String(title || '').trim(), text: String(text || '').trim(), url: String(url || '').trim() };
  if (typeof ctx?.showModal !== 'function') {
    if (typeof navigator?.share === 'function') {
      try { await navigator.share(payload); return; } catch (err) { if (err?.name === 'AbortError') return; }
    }
    const ok = await copyShareText(payload);
    ctx?.showToast?.(ok ? copyToast : 'Could not copy link.', !ok);
    return;
  }

  const platforms = getSharePlatforms();
  const byId = new Map(platforms.map(p => [p.id, p]));
  const host = getPreviewHost(payload.url);
  ctx.showModal(`<div class="share-sheet stack-md" id="share-sheet-dialog">
    <div class="share-sheet-head">
      <h3 class="modal-title">${escapeHtml(heading)}</h3>
      <p class="hint compact-copy">Swipe and tap one or more platforms.</p>
    </div>
    ${payload.title || host ? `<div class="share-sheet-preview">
      ${payload.title ? `<strong class="share-sheet-preview-title">${escapeHtml(payload.title)}</strong>` : ''}
      ${host ? `<span class="hint share-sheet-preview-url">${escapeHtml(host)}</span>` : ''}
    </div>` : ''}
    <div class="share-wheel-window">
      <div class="share-wheel-strip" id="share-wheel-strip" role="group" aria-label="Sharing platforms — swipe or use arrow keys">
        <div class="discovery-interest-cycle" data-loop-content>
          ${platforms.map(p => `<button type="button" class="share-platform-pill" data-share-platform="${escapeHtml(p.id)}" aria-label="Add ${escapeHtml(p.label)}">
            <span class="share-platform-icon" style="--share-color:${escapeHtml(p.color)}">${p.icon}</span>
            <span class="share-platform-label">${escapeHtml(p.label)}</span>
          </button>`).join('')}
        </div>
      </div>
    </div>
    <div class="share-selected-row hidden" id="share-selected-row" role="list" aria-label="Selected platforms"></div>
    <div class="share-fallback-links hidden" id="share-fallback-links"></div>
    <div class="share-sheet-actions">
      <button type="button" class="btn btn-primary btn-sm" id="share-sheet-primary">Copy link</button>
      <button type="button" class="btn btn-outline btn-sm" id="share-sheet-done">Done</button>
    </div>
  </div>`);

  const dialog = document.getElementById('share-sheet-dialog');
  const scroller = dialog?.querySelector('#share-wheel-strip');
  const selectedRow = dialog?.querySelector('#share-selected-row');
  const fallbackBox = dialog?.querySelector('#share-fallback-links');
  const primaryBtn = dialog?.querySelector('#share-sheet-primary');
  if (!dialog || !scroller || !selectedRow || !fallbackBox || !primaryBtn) return;

  const abort = new AbortController();
  let observer;
  const dispose = () => {
    observer?.disconnect();
    abort.abort();
  };
  if (typeof MutationObserver === 'function' && dialog.parentElement) {
    observer = new MutationObserver(() => {
      if (!dialog.isConnected) dispose();
    });
    observer.observe(dialog.parentElement, { childList: true, subtree: true });
  }

  const selected = [];
  const strip = mountLoopingCategoryStrip(scroller, { signal: abort.signal });

  const syncSelectedUI = () => {
    strip.setAvailable(item => !selected.includes(item.dataset.sharePlatform));
    fallbackBox.classList.add('hidden');
    fallbackBox.innerHTML = '';
    if (!selected.length) {
      selectedRow.classList.add('hidden');
      selectedRow.innerHTML = '';
      primaryBtn.textContent = 'Copy link';
      return;
    }
    selectedRow.classList.remove('hidden');
    selectedRow.innerHTML = selected.map(id => {
      const p = byId.get(id);
      if (!p) return '';
      return `<span class="share-selected-pill" role="listitem">
        <span class="share-platform-icon share-platform-icon-sm" style="--share-color:${escapeHtml(p.color)}">${p.icon}</span>
        <span>${escapeHtml(p.label)}</span>
        <button type="button" class="share-selected-remove" data-remove-platform="${escapeHtml(p.id)}" aria-label="Remove ${escapeHtml(p.label)}">×</button>
      </span>`;
    }).join('');
    if (selected.length === 1) {
      const only = byId.get(selected[0]);
      primaryBtn.textContent = only?.id === 'copy' ? 'Copy link' : `Share to ${only?.label || 'platform'}`;
    } else {
      primaryBtn.textContent = `Share to ${selected.length} platforms`;
    }
  };

  const close = () => {
    dispose();
    ctx.closeModal?.();
  };

  scroller.addEventListener('click', event => {
    const button = event.target.closest?.('[data-share-platform]');
    if (!button || !scroller.contains(button)) return;
    const id = button.dataset.sharePlatform;
    if (!byId.has(id) || selected.includes(id)) return;
    selected.push(id);
    syncSelectedUI();
  }, { signal: abort.signal });

  selectedRow.addEventListener('click', event => {
    const removeBtn = event.target.closest?.('[data-remove-platform]');
    if (!removeBtn || !selectedRow.contains(removeBtn)) return;
    const idx = selected.indexOf(removeBtn.dataset.removePlatform);
    if (idx < 0) return;
    selected.splice(idx, 1);
    syncSelectedUI();
  }, { signal: abort.signal });

  primaryBtn.addEventListener('click', async () => {
    if (!selected.length) {
      close();
      const ok = await copyShareText(payload);
      ctx.showToast?.(ok ? copyToast : 'Could not copy link.', !ok);
      return;
    }

    const chosen = selected.map(id => byId.get(id)).filter(Boolean);
    const opened = [];
    const blocked = [];
    const directLinks = [];
    let wantsCopy = false;
    let wantsNative = false;

    for (const p of chosen) {
      if (p.mode === 'url') {
        const targetUrl = buildPlatformShareUrl(p.id, payload);
        if (!targetUrl) continue;
        if (targetUrl.startsWith('sms:') || targetUrl.startsWith('mailto:')) {
          const anchor = document.createElement('a');
          anchor.href = targetUrl;
          anchor.style.display = 'none';
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          opened.push(p.label);
        } else {
          const win = window.open(targetUrl, '_blank', 'noopener,noreferrer');
          if (win) opened.push(p.label);
          else {
            blocked.push(p.label);
            directLinks.push({ label: p.label, color: p.color, url: targetUrl });
          }
        }
      } else if (p.mode === 'copy') {
        wantsCopy = true;
      } else if (p.mode === 'native') {
        wantsNative = true;
      }
    }

    const copied = (wantsCopy || blocked.length > 0) ? await copyShareText(payload) : false;

    if (wantsNative) {
      try {
        await navigator.share(payload);
      } catch (err) {
        if (err?.name !== 'AbortError' && !copied) await copyShareText(payload);
      }
    }

    if (blocked.length > 0) {
      fallbackBox.classList.remove('hidden');
      fallbackBox.innerHTML = `<span class="hint compact-copy">Browser blocked extra tabs — tap to open:</span>
        <div class="share-fallback-row">${directLinks.map(item =>
          `<a class="btn btn-outline btn-sm share-fallback-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.label)}</a>`
        ).join('')}</div>`;
      ctx.showToast?.(summarizeMultiShare(chosen, { opened, blocked, copied }));
      return;
    }

    close();
    ctx.showToast?.(summarizeMultiShare(chosen, { opened, blocked, copied }));
  }, { signal: abort.signal });

  dialog.querySelector('#share-sheet-done')?.addEventListener('click', close, { signal: abort.signal });
}
