import { error } from '@sveltejs/kit'
import { NSID } from '@atpoll/lexicons'
import { EngineError, reportCsv } from '@atpoll/engine'
import { engine } from '$lib/server/db.js'
import { profiles } from '$lib/server/profiles.js'
import type { RequestHandler } from './$types'

/** GET ?format=csv|json — every response, for the owner to keep. */
export const GET: RequestHandler = async ({ params, locals, url }) => {
  if (!locals.viewer) error(401, 'Sign in first.')
  const uri = `at://${params.did}/${NSID.survey}/${params.rkey}`
  const [view] = await engine.getSurveys([uri], locals.viewer.did)
  if (!view) error(404, 'No such poll here.')
  const report = await engine.report(uri, locals.viewer.did).catch((e) => {
    if (e instanceof EngineError) error(403, 'Only the person who made it can export its responses.')
    throw e
  })
  const people = await profiles(report.rows.map((r) => r.did))
  const name = view.record.title.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'responses'
  if (url.searchParams.get('format') === 'json') {
    const rows = report.rows.map((r) => ({ handle: people.get(r.did)?.handle, ...r }))
    return new Response(JSON.stringify({ survey: { uri: view.uri, cid: view.cid, record: view.record }, results: view.results, responses: rows }, null, 2), {
      headers: { 'content-type': 'application/json', 'content-disposition': `attachment; filename="${name}.json"` },
    })
  }
  return new Response(reportCsv(view.record, report.rows, new Map([...people].map(([did, p]) => [did, p.handle]))), {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${name}.csv"` },
  })
}
