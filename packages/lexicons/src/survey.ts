import { type Condition, DISQUALIFY, END, isQuestion, type Survey } from './types.js'

/**
 * The problems that make apps refuse a survey, beyond what the lexicon checks:
 * duplicate or reserved IDs, logic that names a later question, and branches that
 * go backwards. An empty list means the survey is usable.
 */
export function checkSurvey(survey: Survey): string[] {
  const problems: string[] = []
  const pageIds = new Map<string, number>()
  survey.pages.forEach((page, i) => {
    if (page.id === END || page.id === DISQUALIFY) problems.push(`page id "${page.id}" is reserved`)
    if (pageIds.has(page.id)) problems.push(`page id "${page.id}" is used twice`)
    pageIds.set(page.id, i)
  })

  const seen = new Set<string>()
  survey.pages.forEach((page, pageIndex) => {
    for (const item of page.items) {
      if (!isQuestion(item)) continue
      if (seen.has(item.id)) problems.push(`question id "${item.id}" is used twice`)
      if (item.visibleIf) {
        for (const id of conditionQuestions(item.visibleIf)) {
          if (!seen.has(id)) problems.push(`question "${item.id}" depends on "${id}", which isn't before it`)
        }
      }
      seen.add(item.id)
      const input = item.input as { options?: { id: string }[]; rows?: { id: string }[]; columns?: { id: string }[] }
      for (const list of [input.options, input.rows, input.columns]) {
        if (!list) continue
        const ids = new Set<string>()
        for (const o of list) {
          if (ids.has(o.id)) problems.push(`question "${item.id}" has option id "${o.id}" twice`)
          ids.add(o.id)
        }
      }
    }
    for (const branch of page.next ?? []) {
      for (const id of conditionQuestions(branch.when)) {
        if (!seen.has(id)) problems.push(`a branch on page "${page.id}" depends on "${id}", which isn't before it`)
      }
      if (branch.goto === END || branch.goto === DISQUALIFY) continue
      const target = pageIds.get(branch.goto)
      if (target === undefined) problems.push(`a branch on page "${page.id}" goes to unknown page "${branch.goto}"`)
      else if (target <= pageIndex) problems.push(`a branch on page "${page.id}" goes back to "${branch.goto}"`)
    }
  })
  return problems
}

/** Every question a condition names. */
export function conditionQuestions(condition: Condition): string[] {
  const out: string[] = []
  const walk = (c: Condition) => {
    if (c.question !== undefined) out.push(c.question)
    c.all?.forEach(walk)
    c.any?.forEach(walk)
    if (c.not) walk(c.not)
  }
  walk(condition)
  return out
}
