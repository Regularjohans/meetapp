import { escapeHtml } from '../constants.js';
import { store } from '../store.js';

const COLOR_KEY = 'wannajoin_like_hues_v1';
const STYLE_KEY = 'wannajoin_like_styles_v2';
const MAX_SAVED = 256;
const RECENT_LIMIT = 100;

export const HEART_STYLE_KINDS = [
  'solid',
  'rainbow',
  'chessboard',
  'tiger',
  'zebra',
  'dots',
  'diagonal',
  'horizontal',
  'vertical',
  'gradient2',
  'aurora',
  'split',
  'radial',
  'plaid',
  'diamonds',
];

const likeHues = new Map();
const likeStyles = new Map();
const recentSignatures = [];
let drawCounter = 0;
let svgDefCounter = 0;

try {
  const savedHues = JSON.parse(globalThis.localStorage?.getItem(COLOR_KEY) || '[]');
  if (Array.isArray(savedHues)) {
    for (const entry of savedHues.slice(-MAX_SAVED)) {
      if (Array.isArray(entry) && typeof entry[0] === 'string' && Number.isInteger(entry[1]) && entry[1] >= 0 && entry[1] < 360) {
        likeHues.set(entry[0], entry[1]);
      }
    }
  }
} catch { /* Color memory is optional; actual likes still come from the store. */ }

try {
  const savedStyles = JSON.parse(globalThis.localStorage?.getItem(STYLE_KEY) || '[]');
  if (Array.isArray(savedStyles)) {
    for (const entry of savedStyles.slice(-MAX_SAVED)) {
      if (Array.isArray(entry) && typeof entry[0] === 'string' && entry[1] && HEART_STYLE_KINDS.includes(entry[1].kind)) {
        const s = entry[1];
        likeStyles.set(entry[0], {
          hue: ((Number(s.hue) || 0) % 360 + 360) % 360,
          kind: s.kind,
          hue2: ((Number(s.hue2) || 0) % 360 + 360) % 360,
          hue3: ((Number(s.hue3) || 0) % 360 + 360) % 360,
          angle: Number.isFinite(Number(s.angle)) ? Number(s.angle) : 45,
          variant: Number.isInteger(Number(s.variant)) ? Number(s.variant) : 0,
        });
      }
    }
  }
} catch { /* Pattern memory is optional. */ }

function mixSeed(n) {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

function signatureOf(style) {
  return `${style.kind}:${Math.floor(style.hue / 18)}:${style.variant % 4}`;
}

function persistLikes() {
  try { globalThis.localStorage?.setItem(COLOR_KEY, JSON.stringify([...likeHues])); } catch {}
  try { globalThis.localStorage?.setItem(STYLE_KEY, JSON.stringify([...likeStyles])); } catch {}
}

function drawStyle(previousHue, r) {
  const hue = previousHue === undefined
    ? Math.floor(r * 360)
    : (previousHue + 45 + Math.floor(r * 271)) % 360;
  let style = null;
  const baseSeed = Math.floor(r * 0x1000000) ^ Math.imul(++drawCounter, 0x45d9f3b);
  for (let attempt = 0; attempt < 48; attempt += 1) {
    const h1 = mixSeed(baseSeed + attempt * 17);
    const h2 = mixSeed(h1 + 0x27d4eb2d);
    const h3 = mixSeed(h2 + 0x165667b1);
    const kind = HEART_STYLE_KINDS[(h1 + attempt) % HEART_STYLE_KINDS.length];
    const hue2 = (hue + 55 + (h2 % 250)) % 360;
    const hue3 = (hue2 + 55 + (h3 % 200)) % 360;
    const angle = [0, 30, 45, 60, 90, 120, 135, 150][h3 % 8];
    const variant = (h1 >>> 8) % 6;
    const candidate = { hue, kind, hue2, hue3, angle, variant };
    const sig = signatureOf(candidate);
    if (!recentSignatures.includes(sig) || attempt === 47) {
      style = candidate;
      recentSignatures.push(sig);
      if (recentSignatures.length > RECENT_LIMIT) recentSignatures.shift();
      break;
    }
  }
  return style;
}

export function getLikeHeartStyle(key, fresh = false) {
  const id = String(key);
  const existing = likeStyles.get(id);
  if (fresh || !existing) {
    const previousHue = likeHues.has(id) ? likeHues.get(id) : existing?.hue;
    // Call Math.random() exactly once per fresh like for deterministic tests.
    const style = drawStyle(previousHue, Math.random());
    likeHues.delete(id);
    likeHues.set(id, style.hue);
    if (likeHues.size > MAX_SAVED) likeHues.delete(likeHues.keys().next().value);
    likeStyles.delete(id);
    likeStyles.set(id, style);
    if (likeStyles.size > MAX_SAVED) likeStyles.delete(likeStyles.keys().next().value);
    persistLikes();
  }
  return likeStyles.get(id);
}

export function getLikeHeartColor(key, fresh = false) {
  const style = getLikeHeartStyle(key, fresh);
  return `hsl(${style.hue} 72% 32%)`;
}

function buildHeartDefs(style, defId) {
  const c1 = `hsl(${style.hue} 86% ${style.variant % 2 === 0 ? 48 : 40}%)`;
  const c2 = `hsl(${style.hue2} 88% 52%)`;
  const c3 = `hsl(${style.hue3} 86% 54%)`;
  const dark = style.variant % 3 === 0 ? '#111613' : `hsl(${style.hue2} 65% 16%)`;
  const light = style.variant % 2 === 0 ? '#FFFFFF' : `hsl(${style.hue3} 95% 92%)`;

  switch (style.kind) {
    case 'rainbow': {
      const stopOffset = style.variant % 6;
      const hues = [0, 32, 54, 130, 215, 285].map(h => (h + stopOffset * 60 + style.hue) % 360);
      return `<linearGradient id="${defId}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="24" y2="24" gradientTransform="rotate(${style.angle} 12 12)">${hues.map((h, i) => `<stop offset="${Math.round((i / 5) * 100)}%" stop-color="hsl(${h} 90% 50%)"/>`).join('')}</linearGradient>`;
    }
    case 'chessboard': {
      const a = style.variant % 2 === 0 ? '#111613' : c1;
      const b = style.variant % 2 === 0 ? '#FFFFFF' : light;
      const size = style.variant >= 3 ? 6 : 8;
      const half = size / 2;
      return `<pattern id="${defId}" patternUnits="userSpaceOnUse" width="${size}" height="${size}" patternTransform="rotate(${style.variant % 3 === 2 ? 45 : 0})"><rect width="${size}" height="${size}" fill="${b}"/><rect width="${half}" height="${half}" fill="${a}"/><rect x="${half}" y="${half}" width="${half}" height="${half}" fill="${a}"/></pattern>`;
    }
    case 'tiger': {
      const base = style.variant % 3 === 0 ? '#F97316' : c1;
      const stripe = '#16110D';
      return `<pattern id="${defId}" patternUnits="userSpaceOnUse" width="12" height="12" patternTransform="rotate(${style.angle})"><rect width="12" height="12" fill="${base}"/><path d="M-1 2 Q3 0.5 6 2.5 T13 2" stroke="${stripe}" stroke-width="2.1" fill="none"/><path d="M-1 7.5 Q4 9 7 7 T13 8" stroke="${stripe}" stroke-width="2.2" fill="none"/></pattern>`;
    }
    case 'zebra': {
      const bg = style.variant % 2 === 0 ? '#FFFFFF' : light;
      const fg = style.variant % 3 === 0 ? '#111613' : dark;
      return `<pattern id="${defId}" patternUnits="userSpaceOnUse" width="10" height="10" patternTransform="rotate(${style.angle})"><rect width="10" height="10" fill="${bg}"/><path d="M0 1.5 Q3 0.5 5 2 T10 1.5 M0 6.5 Q2.5 8 5 6 T10 6.5" stroke="${fg}" stroke-width="2.4" fill="none"/></pattern>`;
    }
    case 'dots': {
      const bg = c1;
      const dot = style.variant % 2 === 0 ? '#FFFFFF' : c2;
      const r = style.variant >= 3 ? 1.9 : 1.5;
      return `<pattern id="${defId}" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(${style.variant % 2 === 0 ? 0 : 25})"><rect width="6" height="6" fill="${bg}"/><circle cx="1.8" cy="1.8" r="${r}" fill="${dot}"/><circle cx="4.8" cy="4.8" r="${r * 0.8}" fill="${dot}"/></pattern>`;
    }
    case 'diagonal':
      return `<pattern id="${defId}" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)"><rect width="6" height="6" fill="${light}"/><rect width="3" height="6" fill="${c1}"/><rect x="3" width="1.2" height="6" fill="${c2}"/></pattern>`;
    case 'horizontal':
      return `<pattern id="${defId}" patternUnits="userSpaceOnUse" width="24" height="6"><rect width="24" height="6" fill="${c2}"/><rect width="24" height="3" fill="${c1}"/></pattern>`;
    case 'vertical':
      return `<pattern id="${defId}" patternUnits="userSpaceOnUse" width="6" height="24"><rect width="6" height="24" fill="${c2}"/><rect width="3" height="24" fill="${c1}"/></pattern>`;
    case 'gradient2':
      return `<linearGradient id="${defId}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="24" y2="24" gradientTransform="rotate(${style.angle} 12 12)"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient>`;
    case 'aurora':
      return `<linearGradient id="${defId}" gradientUnits="userSpaceOnUse" x1="0" y1="24" x2="24" y2="0" gradientTransform="rotate(${style.angle} 12 12)"><stop offset="0%" stop-color="${c1}"/><stop offset="50%" stop-color="${c2}"/><stop offset="100%" stop-color="${c3}"/></linearGradient>`;
    case 'split':
      return `<linearGradient id="${defId}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="24" y2="0" gradientTransform="rotate(${style.angle} 12 12)"><stop offset="0%" stop-color="${c1}"/><stop offset="50%" stop-color="${c1}"/><stop offset="50%" stop-color="${c2}"/><stop offset="100%" stop-color="${c2}"/></linearGradient>`;
    case 'radial':
      return `<radialGradient id="${defId}" cx="50%" cy="45%" r="60%"><stop offset="0%" stop-color="${light}"/><stop offset="45%" stop-color="${c2}"/><stop offset="100%" stop-color="${c1}"/></radialGradient>`;
    case 'plaid':
      return `<pattern id="${defId}" patternUnits="userSpaceOnUse" width="8" height="8"><rect width="8" height="8" fill="${c1}"/><rect width="3" height="8" fill="${c2}" fill-opacity="0.55"/><rect width="8" height="3" fill="${light}" fill-opacity="0.55"/><rect x="5" width="1.2" height="8" fill="${dark}" fill-opacity="0.65"/></pattern>`;
    case 'diamonds':
      return `<pattern id="${defId}" patternUnits="userSpaceOnUse" width="8" height="8"><rect width="8" height="8" fill="${c1}"/><polygon points="4,0 8,4 4,8 0,4" fill="${c2}"/><circle cx="4" cy="4" r="1" fill="${light}"/></pattern>`;
    case 'solid':
    default:
      return '';
  }
}

export function renderHeartSvg(key, liked, { className = '' } = {}) {
  const cls = className ? ` class="${escapeHtml(className)}"` : '';
  if (!liked) {
    return `<svg${cls} viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" /></svg>`;
  }
  const style = getLikeHeartStyle(key);
  const strokeColor = `hsl(${style.hue} 72% 32%)`;
  if (style.kind === 'solid') {
    const solidFill = `hsl(${style.hue} 80% 42%)`;
    return `<svg${cls} viewBox="0 0 24 24" aria-hidden="true" style="--like-heart-color:${strokeColor};--like-heart-fill:${solidFill}"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" /></svg>`;
  }
  const defId = `hf-${++svgDefCounter}`;
  const defs = buildHeartDefs(style, defId);
  return `<svg${cls} viewBox="0 0 24 24" aria-hidden="true" style="--like-heart-color:${strokeColor};--like-heart-fill:url(#${defId})"><defs>${defs}</defs><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" /></svg>`;
}

function count(item) { return Math.max(0, Number(item.like_count) || 0); }
function label(activity) { return `${activity.liked_by_me ? 'Unlike' : 'Like'} ${activity.title}. ${count(activity)} ${count(activity) === 1 ? 'like' : 'likes'}`; }
function postLikeLabel(post) { return `${post.liked_by_me ? 'Unlike' : 'Like'} post by ${post.author_name || 'Member'}. ${count(post)} ${count(post) === 1 ? 'like' : 'likes'}`; }

export function renderActivityLike(activity) {
  return `<button type="button" class="activity-like" data-like-activity="${escapeHtml(activity.id)}" aria-pressed="${Boolean(activity.liked_by_me)}" aria-label="${escapeHtml(label(activity))}">${renderHeartSvg(activity.id, Boolean(activity.liked_by_me))}<span>${count(activity)}</span></button>`;
}

export function renderPostLike(post) {
  const id = String(post.id);
  return `<button type="button" class="activity-like" data-like-post="${escapeHtml(id)}" aria-pressed="${Boolean(post.liked_by_me)}" aria-label="${escapeHtml(postLikeLabel(post))}">${renderHeartSvg(`post:${id}`, Boolean(post.liked_by_me))}<span>${count(post)}</span></button>`;
}

export function bindPostLike(button, post, user, ctx) {
  if (!button) return;
  let pending = false;
  const key = `post:${post.id}`;
  button.onclick = async event => {
    event.preventDefault();
    event.stopPropagation();
    if (!user) { ctx.requireAuth('feed', { postId: post.id }); return; }
    if (pending || button.disabled) return;
    pending = true;
    button.setAttribute('aria-disabled', 'true');
    button.setAttribute('aria-busy', 'true');
    try {
      const liked = !post.liked_by_me;
      const result = await store.setPostLiked(post.id, liked);
      post.liked_by_me = result.liked_by_me;
      post.like_count = result.like_count;
      if (liked && post.liked_by_me) getLikeHeartStyle(key, true);
      button.innerHTML = `${renderHeartSvg(key, Boolean(post.liked_by_me))}<span>${count(post)}</span>`;
      button.setAttribute('aria-pressed', String(Boolean(post.liked_by_me)));
      button.setAttribute('aria-label', postLikeLabel(post));
    } catch (err) { ctx.showToast(err.message || 'Could not change your like. Try again.', true); }
    finally {
      pending = false;
      button.removeAttribute('aria-disabled');
      button.removeAttribute('aria-busy');
    }
  };
}

export function bindActivityLike(button, activity, user, ctx, { from = 'explore', onChange } = {}) {
  if (!button) return;
  let pending = false;
  button.onclick = async event => {
    event.preventDefault();
    event.stopPropagation();
    if (!user) { ctx.requireAuth('comments', { activityId: activity.id, from }); return; }
    if (pending || button.disabled) return;
    pending = true;
    button.setAttribute('aria-disabled', 'true');
    button.setAttribute('aria-busy', 'true');
    try {
      const liked = !activity.liked_by_me;
      const result = await store.setActivityLiked(activity.id, liked);
      activity.liked_by_me = result.liked_by_me;
      activity.like_count = result.like_count;
      if (liked && activity.liked_by_me) getLikeHeartStyle(activity.id, true);
      button.innerHTML = `${renderHeartSvg(activity.id, Boolean(activity.liked_by_me))}<span>${count(activity)}</span>`;
      button.setAttribute('aria-pressed', String(Boolean(activity.liked_by_me)));
      button.setAttribute('aria-label', label(activity));
      if (liked && activity.liked_by_me) Promise.resolve(ctx.onJoined?.()).catch(() => {});
      await onChange?.(activity);
    } catch (err) { ctx.showToast(err.message || 'Could not change your like. Try again.', true); }
    finally {
      pending = false;
      button.removeAttribute('aria-disabled');
      button.removeAttribute('aria-busy');
    }
  };
}
