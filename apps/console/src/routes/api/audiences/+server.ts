import { error, json } from '@sveltejs/kit'
import { EngineError } from '@atpoll/engine'
import { engine } from '$lib/server/db.js'
import type { RequestHandler } from './$types'

const refused = (e: unknown) => {
  if (e instanceof EngineError) error(400, e.message)
  throw e
}

/** POST { id?, name, members } — save one of the signed-in person's audiences. */
export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.viewer) error(401, 'Sign in first.')
  const { id, name, members } = (await request.json()) as { id?: string; name: string; members: string[] }
  if (members.length > 1000) error(400, 'An audience holds up to 1,000 people.')
  const saved = await engine.saveAudience(locals.viewer.did, { ...(id ? { id } : {}), name, members }).catch(refused)
  return json({ id: saved.id })
}

/** DELETE { id } — remove one. Polls using it stop letting its people answer. */
export const DELETE: RequestHandler = async ({ request, locals }) => {
  if (!locals.viewer) error(401, 'Sign in first.')
  const { id } = (await request.json()) as { id: string }
  await engine.deleteAudience(locals.viewer.did, id).catch(refused)
  return json({ ok: true })
}
