/** The console's own API, from the browser: one way to post, upload and read a refusal. */
import type { Blob, Media } from '@atpoll/lexicons'

/** The message a refused request gave, else `fallback`. */
export const reason = async (res: Response, fallback: string): Promise<string> => (await res.json().catch(() => ({}))).message ?? fallback

/** POSTs JSON; resolves with the answer, or throws with what went wrong in words. */
export async function post<T = unknown>(url: string, body: unknown, fallback = 'That didn’t work. Try again.', method = 'POST'): Promise<T> {
  const res = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  if (!res.ok) throw new Error(await reason(res, fallback))
  return res.json()
}

/** Stores a file in the signed-in person's repo, for a record to point at. */
export async function upload(file: File): Promise<Blob> {
  const res = await fetch('/api/upload', { method: 'POST', headers: { 'content-type': file.type || 'application/octet-stream' }, body: file })
  if (!res.ok) throw new Error(await reason(res, 'We couldn’t store that file.'))
  return res.json()
}

/** An image in `did`'s repo, through the console. */
export const mediaFrom = (did: string) => (media: Media) => {
  const ref = (media as { image?: { ref?: { $link?: string } } }).image?.ref?.$link
  return ref ? `/blob/${did}/${ref}` : undefined
}
