import { error, json } from '@sveltejs/kit'
import { EngineError } from '@atpoll/engine'
import { engine } from '$lib/server/db.js'
import type { RequestHandler } from './$types'

/** POST { survey, dids, audiences } — who may answer a poll for chosen people. Changes while it's open. */
export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.viewer) error(401, 'Sign in first.')
  const { survey, dids, audiences } = (await request.json()) as { survey: string; dids: string[]; audiences: string[] }
  await engine.setAccess(survey, locals.viewer.did, { dids, audiences }).catch((e) => {
    if (e instanceof EngineError) error(403, e.message)
    throw e
  })
  return json({ ok: true })
}
