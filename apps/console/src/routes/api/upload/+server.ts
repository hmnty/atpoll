import { error, json } from '@sveltejs/kit'
import { oauth } from '$lib/server/oauth.js'
import type { RequestHandler } from './$types'

/** POST a file's bytes — stored in the signed-in person's repo, for an answer to point at. */
export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.viewer) error(401, 'Sign in to add a file.')
  const type = request.headers.get('content-type') ?? 'application/octet-stream'
  const session = await oauth.restore(locals.viewer.did)
  const res = await session.fetchHandler('/xrpc/com.atproto.repo.uploadBlob', {
    method: 'POST',
    headers: { 'content-type': type },
    body: await request.arrayBuffer(),
  })
  if (!res.ok) error(res.status === 413 ? 413 : 502, res.status === 413 ? 'That file is too big.' : 'We couldn’t store that file.')
  const { blob } = (await res.json()) as { blob: unknown }
  return json(blob)
}
