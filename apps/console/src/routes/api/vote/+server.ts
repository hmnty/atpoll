import { error, json } from '@sveltejs/kit'
import { defs, NSID, responseKey } from '@atpoll/lexicons'
import { engine } from '$lib/server/db.js'
import { write } from '$lib/server/repo.js'
import type { RequestHandler } from './$types'

/** POST { survey, question, choices } — the signed-in person's vote, in their own repo. */
export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.viewer) error(401, 'Sign in to vote.')
  const { survey, question, choices } = (await request.json()) as { survey: string; question: string; choices: string[] }
  const [view] = await engine.getSurveys([survey], locals.viewer.did)
  if (!view) error(404, 'That poll is gone.')
  if (!view.viewer?.mayAnswer) error(403, 'This poll isn’t taking votes from you.')
  const now = new Date().toISOString()
  const previous = view.viewer.response?.record
  await write(
    locals.viewer.did,
    NSID.response,
    {
      $type: NSID.response,
      survey: { uri: view.uri, cid: view.cid },
      answers: [{ question, value: { $type: defs('choiceAnswer'), choices } }],
      status: 'complete',
      createdAt: previous?.createdAt ?? now,
      ...(previous ? { updatedAt: now } : {}),
    },
    await responseKey(view.uri),
  )
  return json({ ok: true })
}
