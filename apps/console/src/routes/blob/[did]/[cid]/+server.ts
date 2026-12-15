import { error, redirect } from '@sveltejs/kit'
import { pdsOf } from '$lib/server/pds.js'
import type { RequestHandler } from './$types'

/** A file from someone's repo, such as a survey's image: sent on to their PDS. */
export const GET: RequestHandler = async ({ params }) => {
  if (!/^did:[a-z]+:[A-Za-z0-9._:%-]+$/.test(params.did) || !/^[a-z2-7]+$/.test(params.cid)) error(400, 'Not a file.')
  const pds = await pdsOf(params.did)
  if (!pds) error(404, 'We couldn’t find where that file lives.')
  redirect(302, `${pds}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(params.did)}&cid=${params.cid}`)
}
