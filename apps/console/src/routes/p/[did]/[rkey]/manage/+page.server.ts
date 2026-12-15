import { error, redirect } from '@sveltejs/kit'
import { answerText, NSID, questionsOf } from '@atpoll/lexicons'
import { EngineError } from '@atpoll/engine'
import { engine } from '$lib/server/db.js'
import { handles } from '$lib/server/profiles.js'
import type { PageServerLoad } from './$types'

export const load: PageServerLoad = async ({ params, locals }) => {
  if (!locals.viewer) redirect(303, '/')
  const uri = `at://${params.did}/${NSID.survey}/${params.rkey}`
  const [view] = await engine.getSurveys([uri], locals.viewer.did)
  if (!view) error(404, 'No such poll here.')
  const report = await engine.report(uri, locals.viewer.did).catch((e) => {
    if (e instanceof EngineError) error(403, 'Only the person who made it can see its responses.')
    throw e
  })
  const names = await handles(report.rows.map((r) => r.did))
  const questions = questionsOf(view.record)

  // Written answers, in words, from the responses that count: the tallies only say how many.
  const written: Record<string, string[]> = {}
  for (const row of report.rows) {
    if (!row.counted) continue
    for (const a of row.answers) {
      const q = questions.find((x) => x.id === a.question)
      const tallied = view.results?.questions.find((r) => r.question === a.question)
      if (!q || tallied?.options || tallied?.values || tallied?.cells) continue
      const text = answerText(q, a.value)
      if (text) (written[q.id] ??= []).push(text)
    }
  }

  const pageTitle = (id: string) => {
    const i = view.record.pages.findIndex((p) => p.id === id)
    return view.record.pages[i]?.title ?? `Page ${i + 1}`
  }
  const shown = view.record.settings?.resultsShown ?? 'afterAnswer'
  return {
    view,
    written,
    stats: {
      total: report.total,
      complete: report.complete,
      inProgress: report.inProgress,
      disqualified: report.disqualified,
      medianSeconds: report.medianSeconds,
      stoppedOn: report.stoppedOn.map((s) => ({ page: pageTitle(s.page), count: s.count })),
    },
    responses: report.rows.map((r) => ({
      did: r.did,
      handle: names.get(r.did),
      status: r.status,
      counted: r.counted,
      updatedAt: r.updatedAt,
      ...(r.page ? { page: pageTitle(r.page) } : {}),
      answers: questions.flatMap((q) => {
        const a = r.answers.find((x) => x.question === q.id)
        const text = a && answerText(q, a.value)
        return text ? [{ prompt: q.prompt, text }] : []
      }),
    })),
    publishable: shown === 'always' || (shown === 'afterClose' && view.state === 'closed'),
  }
}
