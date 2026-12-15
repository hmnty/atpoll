/**
 * What the survey builder does to a survey, without drawing it: new IDs that
 * never reuse an old one, a new question of each type, moving things, and
 * what still stops the survey from being posted, in plain words.
 */
import {
  checkSurvey,
  type Condition,
  conditionQuestions,
  defs,
  type Input,
  isQuestion,
  type Option,
  type Page,
  type PageItem,
  type Question,
  questionsOf,
  type Survey,
} from '@atpoll/lexicons'

/** The question types the builder offers, in the order it offers them. */
export const KINDS = [
  { type: 'choice', label: 'Choice' },
  { type: 'ranking', label: 'Ranking' },
  { type: 'scale', label: 'Scale' },
  { type: 'matrix', label: 'Grid' },
  { type: 'text', label: 'Written answer' },
  { type: 'number', label: 'Number' },
  { type: 'date', label: 'Date' },
  { type: 'upload', label: 'File' },
  { type: 'consent', label: 'Consent' },
] as const
export type Kind = (typeof KINDS)[number]['type']

/** Every ID in the survey, so a new one is never one used before (an edit must not reuse IDs). */
export function usedIds(survey: Survey): Set<string> {
  const ids = new Set<string>()
  for (const page of survey.pages) {
    ids.add(page.id)
    for (const item of page.items) {
      if (!isQuestion(item)) continue
      ids.add(item.id)
      const input = item.input as { options?: Option[]; rows?: Option[]; columns?: Option[] }
      for (const list of [input.options, input.rows, input.columns]) for (const o of list ?? []) ids.add(o.id)
    }
  }
  return ids
}

/** The next free ID with `prefix` (`q`, `o`, `p`, …), noting it as used. */
export function freshId(used: Set<string>, prefix: string): string {
  let n = 1
  while (used.has(`${prefix}${n}`)) n++
  const id = `${prefix}${n}`
  used.add(id)
  return id
}

const options = (used: Set<string>, labels: string[]): Option[] => labels.map((label) => ({ id: freshId(used, 'o'), label }))

export function newInput(kind: Kind, used: Set<string>): Input {
  switch (kind) {
    case 'choice':
      return { $type: defs('choice'), options: options(used, ['', '']) }
    case 'ranking':
      return { $type: defs('ranking'), options: options(used, ['', '', '']) }
    case 'scale':
      return { $type: defs('scale'), min: 1, max: 5 }
    case 'matrix':
      return { $type: defs('matrix'), rows: options(used, ['', '']), columns: options(used, ['', '']) }
    case 'text':
      return { $type: defs('text') }
    case 'number':
      return { $type: defs('number') }
    case 'date':
      return { $type: defs('date'), mode: 'date' }
    case 'upload':
      return { $type: defs('upload'), maxFiles: 1, accept: ['image/*'] }
    case 'consent':
      return { $type: defs('consent'), statement: '', mustAgree: true }
  }
}

export function newQuestion(kind: Kind, used: Set<string>): Question {
  return { $type: defs('question'), id: freshId(used, 'q'), prompt: '', required: true, input: newInput(kind, used) }
}

export function newPage(used: Set<string>): Page {
  return { id: freshId(used, 'p'), items: [] }
}

/** `list` with the item at `from` moved one place up (-1) or down (+1). */
export function move<T>(list: T[], from: number, by: -1 | 1): T[] {
  const to = from + by
  if (to < 0 || to >= list.length) return list
  const out = [...list]
  const [item] = out.splice(from, 1)
  out.splice(to, 0, item as T)
  return out
}

/** The kind of a question, for the builder's labels. */
export function kindOf(item: PageItem): Kind | undefined {
  if (!isQuestion(item)) return undefined
  const t = item.input.$type.replace('space.atpoll.defs#', '')
  return KINDS.some((k) => k.type === t) ? (t as Kind) : undefined
}

/**
 * Logic that no longer fits after something moved or was removed: a
 * condition on a question that isn't before it any more, or a branch to a
 * page that's gone or earlier. The builder drops these, rather than refuse.
 */
export function pruneLogic(survey: Survey): Survey {
  const before = new Set<string>()
  const pageIndex = new Map(survey.pages.map((p, i) => [p.id, i]))
  const fits = (c: Condition) => conditionQuestions(c).every((id) => before.has(id))
  const pages = survey.pages.map((page, i) => {
    const items = page.items.map((item) => {
      if (!isQuestion(item)) return item
      const { visibleIf, ...rest } = item
      const kept = visibleIf && fits(visibleIf) ? { ...rest, visibleIf } : rest
      before.add(item.id)
      return kept
    })
    const next = (page.next ?? []).filter((b) => fits(b.when) && (b.goto === 'end' || b.goto === 'disqualify' || (pageIndex.get(b.goto) ?? -1) > i))
    const { next: _old, ...base } = page
    return next.length ? { ...base, items, next } : { ...base, items }
  })
  return { ...survey, pages }
}

/** What still stops the survey being posted, in a short line for its maker; null when ready. */
export function builderProblem(survey: Survey): string | null {
  if (!survey.title.trim()) return 'Give it a title.'
  const questions = questionsOf(survey)
  if (!questions.length) return 'Add a question.'
  for (const [i, page] of survey.pages.entries()) {
    if (!page.items.length) return `Page ${i + 1} is empty.`
  }
  for (const [n, q] of questions.entries()) {
    const which = `Question ${n + 1}`
    if (!q.prompt.trim()) return `${which} needs a question.`
    const input = q.input as { options?: Option[]; rows?: Option[]; columns?: Option[]; min?: number; max?: number; statement?: string }
    if (input.options) {
      const labels = input.options.map((o) => o.label.trim())
      if (labels.filter(Boolean).length < 2) return `${which} needs at least two answers.`
      if (labels.some((l) => !l)) return `${which} has a blank answer.`
      if (new Set(labels.map((l) => l.toLowerCase())).size !== labels.length) return `${which} has the same answer twice.`
    }
    if (input.rows && input.rows.some((r) => !r.label.trim())) return `${which} has a blank row.`
    if (input.columns && input.columns.some((c) => !c.label.trim())) return `${which} has a blank column.`
    if (q.input.$type === defs('scale') && !(Number(input.max) > Number(input.min))) return `${which}: the scale’s top must be above its bottom.`
    if (q.input.$type === defs('consent') && !input.statement?.trim()) return `${which} needs the statement people agree to.`
  }
  for (const page of survey.pages) {
    for (const item of page.items) {
      if (item.$type === defs('statement') && !(item as { text: string }).text.trim()) return 'A paragraph is empty.'
    }
  }
  // Anything the builder itself let through, in the standard's own words.
  const [left] = checkSurvey(survey)
  return left ? `This can’t be posted yet: ${left}.` : null
}
