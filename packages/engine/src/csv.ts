/**
 * A report as a spreadsheet: one row per person, one column per question,
 * answers in the question's own words. RFC 4180, with formula-looking cells
 * quoted so a spreadsheet won't run them.
 */
import { answerText, questionsOf, type Survey } from '@atpoll/lexicons'
import type { ReportRow } from './engine.js'

export function reportCsv(survey: Survey, rows: ReportRow[], names: ReadonlyMap<string, string> = new Map()): string {
  const questions = questionsOf(survey)
  const head = ['handle', 'did', 'status', 'counted', 'started', 'updated', ...questions.map((q) => q.prompt)]
  const body = rows.map((r) => {
    const byId = new Map(r.answers.map((a) => [a.question, a.value]))
    return [
      names.get(r.did) ?? '',
      r.did,
      r.status,
      r.counted ? 'yes' : 'no',
      r.startedAt,
      r.updatedAt,
      ...questions.map((q) => {
        const v = byId.get(q.id)
        return v ? (answerText(q, v) ?? '') : ''
      }),
    ]
  })
  return [head, ...body].map((line) => line.map(cell).join(',')).join('\r\n') + '\r\n'
}

function cell(value: string): string {
  // A leading =, +, - or @ is a formula to a spreadsheet: keep it text.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) || safe !== value ? `"${safe.replace(/"/g, '""')}"` : safe
}
