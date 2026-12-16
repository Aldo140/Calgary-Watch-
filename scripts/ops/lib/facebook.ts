// Facebook Page Reels: the viral reels that go to Instagram also go to the
// brand's Facebook Page (Aldo, Dec 14 2026). Needs a Facebook-login token
// (a system-user token) whose user can create content on that Page; the Page
// is matched by name through /me/accounts, so a post can't land on the wrong Page.

const FB = 'https://graph.facebook.com/v25.0';

async function call(url: string, init?: RequestInit): Promise<any> {
  const res = await fetch(url, init);
  const text = await res.text();
  let body: any = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = {}; }
  if (!res.ok || body.error) {
    // Graph errors carry error.message; the rupload host answers with debug_info instead.
    const detail = body.error?.message ?? body.debug_info?.message ?? (text.slice(0, 200) || 'no body');
    const host = new URL(url).host;
    throw new Error(`Facebook (${host}): HTTP ${res.status}: ${detail}`);
  }
  return body;
}

/** The Page's id and Page token, found by name among the Pages this token reaches. */
export async function facebookPage(token: string, name: string): Promise<{ id: string; token: string }> {
  const r = await call(`${FB}/me/accounts?${new URLSearchParams({ fields: 'id,name,access_token,tasks', limit: '100', access_token: token })}`);
  const pages: any[] = r.data ?? [];
  const page = pages.find(p => String(p.name).toLowerCase() === name.toLowerCase());
  if (!page) throw new Error(`Facebook: this token doesn't reach the "${name}" Page (it reaches ${pages.map(p => `"${p.name}"`).join(', ') || 'no Pages'}). Assign the Page to the system user in Business settings.`);
  if (!page.access_token) throw new Error(`Facebook: no Page token for "${name}"; the system user needs content access to the Page.`);
  return { id: String(page.id), token: page.access_token };
}

/** Publishes a hosted MP4 as a Facebook Reel on the Page. Returns the video id. */
export async function publishFacebookReel(pageId: string, pageToken: string, videoUrl: string, description: string): Promise<{ videoId: string }> {
  const start = await call(`${FB}/${pageId}/video_reels`, { method: 'POST', body: new URLSearchParams({ upload_phase: 'start', access_token: pageToken }) });
  const videoId = String(start.video_id);
  const uploadUrl = start.upload_url ?? `https://rupload.facebook.com/video-upload/v25.0/${videoId}`;
  try {
    await call(uploadUrl, { method: 'POST', headers: { Authorization: `OAuth ${pageToken}`, file_url: videoUrl } });
  } catch (hosted) {
    // Facebook couldn't fetch the hosted file: send the bytes ourselves instead.
    const file = await fetch(videoUrl);
    if (!file.ok) throw hosted;
    const bytes = new Uint8Array(await file.arrayBuffer());
    await call(uploadUrl, {
      method: 'POST',
      headers: { Authorization: `OAuth ${pageToken}`, offset: '0', file_size: String(bytes.length), 'Content-Type': 'application/octet-stream' },
      body: bytes,
    });
  }
  // Facebook fetches the file in the background; finishing too early fails, so retry briefly.
  let lastError: unknown = null;
  for (let i = 0; i < 6; i++) {
    try {
      await call(`${FB}/${pageId}/video_reels`, { method: 'POST', body: new URLSearchParams({ upload_phase: 'finish', video_id: videoId, video_state: 'PUBLISHED', description, access_token: pageToken }) });
      return { videoId };
    } catch (e) { lastError = e; await new Promise(r => setTimeout(r, 10_000)); }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/**
 * Publishes one photo or a multi-photo post (Facebook's carousel equivalent) on
 * the Page: each image is uploaded unpublished, then one feed post attaches them
 * in order. Returns the post id.
 */
export async function publishFacebookPhotos(pageId: string, pageToken: string, imageUrls: string[], message: string): Promise<{ postId: string }> {
  if (imageUrls.length === 1) {
    const r = await call(`${FB}/${pageId}/photos`, { method: 'POST', body: new URLSearchParams({ url: imageUrls[0], message, access_token: pageToken }) });
    return { postId: String(r.post_id ?? r.id) };
  }
  const ids: string[] = [];
  for (const url of imageUrls) {
    const r = await call(`${FB}/${pageId}/photos`, { method: 'POST', body: new URLSearchParams({ url, published: 'false', access_token: pageToken }) });
    ids.push(String(r.id));
  }
  const body = new URLSearchParams({ message, access_token: pageToken });
  ids.forEach((id, i) => body.set(`attached_media[${i}]`, JSON.stringify({ media_fbid: id })));
  const r = await call(`${FB}/${pageId}/feed`, { method: 'POST', body });
  return { postId: String(r.id) };
}
