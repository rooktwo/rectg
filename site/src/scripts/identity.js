const hues = [202, 160, 35, 257, 9, 184, 223, 334];

function publicUsername(url) {
  const username = url.match(/^https?:\/\/t\.me\/([a-zA-Z0-9_]+)\/?(?:[?#].*)?$/i)?.[1];
  return username && !['joinchat', 'c'].includes(username.toLowerCase()) ? username : '';
}

export function portrait({ id, title, url }) {
  const username = publicUsername(url);
  let hash = 0;
  for (const c of id) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  const letter = Array.from(title.match(/[\p{L}\p{N}]/u)?.[0] || title || '?')[0].toUpperCase();
  const src = username ? `https://unavatar.io/telegram/${username}?fallback=false` : undefined;
  return { style: `--hue: ${hues[hash % hues.length]}`, letter, src };
}

export function telegramLabel(url) {
  const username = publicUsername(url);
  return username ? `@${username}` : url;
}
