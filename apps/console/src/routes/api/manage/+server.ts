import { error, json } from '@sveltejs/kit'
import { NSID, type Survey } from '@atpoll/lexicons'
import { engine } from '$lib/server/db.js'
import { write } from '$lib/server/repo.js'
import type { RequestHandler } from './$types'

type Action = 'close' | 'reopen' | 'duplicate' | 'publish'

/**
 * POST { survey, action } — the signed-in person's own poll or survey:
 * end it now, open it again, make a copy, or publish its results as a record
 * any app can read.
 */
export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.viewer) error(401, 'Sign in first.')
  const me = locals.viewer.did
  const { survey, action } = (await request.json()) as { survey: string; action: Action }
  const [view] = await engine.getSurveys([survey], me)
  if (!view || view.did !== me) error(403, 'Only the person who made it can change it.')
  const rkey = survey.split('/').at(-1)!
  const now = new Date().toISOString()
  const settings = view.record.settings ?? {}
  const put = (record: Survey) => write(me, NSID.survey, record as unknown as Record<string, unknown>, rkey)

  switch (action) {
    case 'close':
      await put({ ...view.record, settings: { ...settings, closesAt: now }, updatedAt: now })
      return json({ ok: true })

    case 'reopen': {
      // Answers sent while it was closed stay uncounted: counting goes by when each was seen.
      const { closesAt: _closed, ...open } = settings
      await put({ ...view.record, settings: open, updatedAt: now })
      return json({ ok: true })
    }

    case 'duplicate': {
      // A fresh copy: no dates, no ballot (a private one gets its own), the same chosen people.
      const { closesAt: _c, opensAt: _o, ballot: _b, ...rest } = settings
      const { updatedAt: _u, ...record } = view.record
      const copy = await write(me, NSID.survey, { ...record, settings: rest, createdAt: now } as unknown as Record<string, unknown>)
      if (settings.access === 'invite') await engine.setAccess(copy.uri, me, await engine.getAccess(survey, me))
      const [, , did, , key] = copy.uri.split('/')
      return json({ href: `/p/${did}/${key}` })
    }

    case 'publish': {
      const shown = settings.resultsShown ?? 'afterAnswer'
      const ended = view.state === 'closed'
      if (!(shown === 'always' || (shown === 'afterClose' && ended))) {
        error(400, shown === 'afterClose' ? 'These results can be published once it ends.' : 'Only results everyone may see can be published.')
      }
      if (!view.results) error(500, 'We couldn’t count the answers.')
      const { total, questions } = view.results
      await write(
        me,
        NSID.results,
        { $type: NSID.results, survey: { uri: view.uri, cid: view.cid }, total, questions, final: ended, updatedAt: now },
        rkey,
      )
      return json({ ok: true })
    }
  }
  error(400, 'Unknown action.')
}
