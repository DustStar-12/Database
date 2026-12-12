/** Stable comparison key, without protocol, for Facebook profile links. */
export function normUrl(value?: string | null): string {
  const raw = value?.trim();
  if (!raw || /[\\\s]/.test(raw)) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
    if (url.username || url.password || url.port ||
        !/^(?:(?:www|m|web|mbasic|mobile)\.)?(?:facebook|fb)\.com$/i.test(url.hostname)) return '';
    const path = url.pathname.replace(/\/+$/, '').toLowerCase();
    const numeric = path === '/profile.php' ? url.searchParams.get('id')
      : path.match(/^\/(?:people\/[^/]+\/)?(\d+)$/)?.[1];
    if (numeric && /^\d+$/.test(numeric)) return 'facebook.com/profile.php?id=' + numeric;
    if (!/^\/[a-z0-9]+(?:\.[a-z0-9]+)*$/.test(path) ||
        /^\/(?:profile\.php|groups|pages|people|events|messages|friends|marketplace|login|share|watch|reel|reels|stories|photo|photos|videos|gaming|settings|notifications|help|search|home|public|posts|permalink|story|sharer|.*\.php)$/.test(path)) return '';
    return 'facebook.com' + path;
  } catch { return ''; }
}

export function facebookLink(value?: string | null) {
  const key = normUrl(value);
  return key ? 'https://' + key : '';
}
