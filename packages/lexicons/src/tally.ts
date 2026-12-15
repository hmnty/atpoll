import {
  type AnswerValue,
  type CellCount,
  type Count,
  defs,
  isQuestion,
  type MatrixAnswer,
  type Question,
  type QuestionResult,
  type RankingAnswer,
  type RankingInput,
  type Survey,
} from './types.js'

/**
 * Count a survey's answers, one map of counted answers per response (as
 * `checkResponse` returns them). Answers are counted by ID against this version
 * of the survey: an option or question it no longer has isn't counted. The shape
 * is the results record's, so an app can publish it as it is.
 */
export function tally(survey: Survey, responses: ReadonlyMap<string, AnswerValue>[]): QuestionResult[] {
  return survey.pages.flatMap((page) => page.items.filter(isQuestion)).map((q) => tallyQuestion(q, responses))
}

function tallyQuestion(question: Question, responses: ReadonlyMap<string, AnswerValue>[]): QuestionResult {
  const values = responses.map((r) => r.get(question.id)).filter((v): v is AnswerValue => v !== undefined)
  const result: QuestionResult = { question: question.id, answered: values.length }
  const input = question.input

  if (input.$type === defs('choice')) {
    const { options } = input as { options: { id: string }[] }
    const counts = new Map(options.map((o) => [o.id, 0]))
    for (const v of values) {
      for (const c of (v as { choices?: string[] }).choices ?? []) {
        const n = counts.get(c)
        if (n !== undefined) counts.set(c, n + 1)
      }
    }
    result.options = toCounts(counts)
  } else if (input.$type === defs('ranking')) {
    const ranking = input as RankingInput
    const orders = values.map((v) => (v as RankingAnswer).order)
    const firsts = new Map(ranking.options.map((o) => [o.id, 0]))
    for (const order of orders) {
      const first = order.find((id) => firsts.has(id))
      if (first !== undefined) firsts.set(first, (firsts.get(first) ?? 0) + 1)
    }
    result.options = toCounts(firsts)
    const winner = rankWinner(ranking, orders)
    if (winner !== undefined) result.winner = winner
  } else if (input.$type === defs('scale')) {
    const { min, max, step = 1 } = input as { min: number; max: number; step?: number }
    const counts = new Map<string, number>()
    for (let n = min; n <= max; n += step) counts.set(String(n), 0)
    for (const v of values) {
      const key = String((v as { value: number }).value)
      const n = counts.get(key)
      if (n !== undefined) counts.set(key, n + 1)
    }
    result.values = toCounts(counts)
  } else if (input.$type === defs('matrix')) {
    const { rows, columns } = input as { rows: { id: string }[]; columns: { id: string }[] }
    const rowIds = new Set(rows.map((r) => r.id))
    const columnIds = new Set(columns.map((c) => c.id))
    const counts = new Map<string, CellCount>()
    for (const v of values) {
      for (const cell of (v as MatrixAnswer).cells) {
        if (!rowIds.has(cell.row)) continue
        for (const column of cell.columns) {
          if (!columnIds.has(column)) continue
          const key = `${cell.row}\u0000${column}`
          const entry = counts.get(key) ?? { row: cell.row, column, count: 0 }
          entry.count++
          counts.set(key, entry)
        }
      }
    }
    result.cells = [...counts.values()]
  }
  // Text, number, date and upload: only how many answered. Their content is the
  // owner's to read, not to publish as counts.
  return result
}

const toCounts = (m: Map<string, number>): Count[] => [...m].map(([key, count]) => ({ key, count }))

/** The winner of a ranking question by its `tally`, or undefined with no rankings. */
export function rankWinner(input: RankingInput, orders: string[][]): string | undefined {
  const ids = input.options.map((o) => o.id)
  const known = new Set(ids)
  const clean = orders.map((o) => o.filter((id) => known.has(id))).filter((o) => o.length > 0)
  if (clean.length === 0) return undefined
  switch (input.tally) {
    case 'irv':
      return irv(ids, clean)
    case 'borda':
      return borda(ids, clean)
    default:
      return average(ids, clean)
  }
}

/**
 * Instant runoff: drop the option with the fewest first preferences, move its
 * votes to each voter's next choice, until one has more than half of the votes
 * still in play. Ties drop the option listed later in the question.
 */
function irv(ids: string[], orders: string[][]): string | undefined {
  const left = new Set(ids)
  while (left.size > 0) {
    const firsts = new Map([...left].map((id) => [id, 0]))
    let live = 0
    for (const order of orders) {
      const first = order.find((id) => left.has(id))
      if (first === undefined) continue
      firsts.set(first, (firsts.get(first) ?? 0) + 1)
      live++
    }
    if (live === 0) return undefined
    for (const [id, n] of firsts) if (n * 2 > live) return id
    if (left.size === 1) return [...left][0]
    let drop: string | undefined
    for (const id of ids) {
      if (!left.has(id)) continue
      if (drop === undefined || (firsts.get(id) ?? 0) <= (firsts.get(drop) ?? 0)) drop = id
    }
    left.delete(drop as string)
  }
  return undefined
}

/** Borda count: with n options, a first choice scores n − 1, then n − 2, … Ties go to the option listed first. */
function borda(ids: string[], orders: string[][]): string | undefined {
  const scores = new Map(ids.map((id) => [id, 0]))
  for (const order of orders) {
    order.forEach((id, i) => scores.set(id, (scores.get(id) ?? 0) + (ids.length - 1 - i)))
  }
  return best(ids, (id) => scores.get(id) ?? 0, 'high')
}

/** The mean position each option was given by the people who ranked it; the lowest wins. */
function average(ids: string[], orders: string[][]): string | undefined {
  const sum = new Map<string, number>()
  const n = new Map<string, number>()
  for (const order of orders) {
    order.forEach((id, i) => {
      sum.set(id, (sum.get(id) ?? 0) + i + 1)
      n.set(id, (n.get(id) ?? 0) + 1)
    })
  }
  return best(
    ids.filter((id) => n.has(id)),
    (id) => (sum.get(id) ?? 0) / (n.get(id) ?? 1),
    'low',
  )
}

function best(ids: string[], score: (id: string) => number, want: 'high' | 'low'): string | undefined {
  let winner: string | undefined
  for (const id of ids) {
    if (winner === undefined) winner = id
    else if (want === 'high' ? score(id) > score(winner) : score(id) < score(winner)) winner = id
  }
  return winner
}
