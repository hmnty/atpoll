import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkSurvey, defs, isSimplePoll, type SimplePollInput, simplePoll, simplePollProblem, type Survey } from '../src/index.js'

const now = new Date('2026-12-15T12:00:00Z')
const base: SimplePollInput = { question: 'Where next?', options: ['Coast', 'Hills', ''] }
const later = (days: number) => new Date(now.getTime() + days * 86_400_000).toISOString()

describe('simplePollProblem', () => {
  it('passes a plain poll, leaving out blank answers', () => {
    expect(simplePollProblem(base, {}, now)).toBeNull()
  })
  it('wants a question and two different answers', () => {
    expect(simplePollProblem({ ...base, question: '  ' }, {}, now)).toBe('Ask a question.')
    expect(simplePollProblem({ ...base, options: ['Coast', ' '] }, {}, now)).toBe('Give at least two answers.')
    expect(simplePollProblem({ ...base, options: ['Coast', 'coast'] }, {}, now)).toBe('Two answers are the same.')
  })
  it('keeps the standard’s limits, and an app’s tighter ones', () => {
    const many = Array.from({ length: 101 }, (_, i) => `a${i}`)
    expect(simplePollProblem({ ...base, options: many }, {}, now)).toBe('100 answers at most.')
    expect(simplePollProblem({ ...base, options: many }, { options: 500 }, now)).toBe('100 answers at most.')
    expect(simplePollProblem({ ...base, options: ['a', 'b', 'c'] }, { options: 2 }, now)).toBe('2 answers at most.')
    expect(simplePollProblem({ ...base, question: 'é'.repeat(301) }, {}, now)).toBe('That question is too long.')
    // Graphemes, not code units: 300 flags are within the limit.
    expect(simplePollProblem({ ...base, question: '🇮🇳'.repeat(300) }, {}, now)).toBeNull()
  })
  it('wants an end in the future, within the app’s longest run', () => {
    expect(simplePollProblem({ ...base, closesAt: later(-1) }, {}, now)).toBe('Pick an end time in the future.')
    expect(simplePollProblem({ ...base, closesAt: later(91) }, { days: 90 }, now)).toBe('A poll can run for 90 days at most.')
    expect(simplePollProblem({ ...base, results: 'afterClose' }, {}, now)).toBe('Pick when it ends, so the results can show.')
    expect(simplePollProblem({ ...base, results: 'afterClose', closesAt: later(7) }, {}, now)).toBeNull()
  })
  it('wants the group for a group poll, and the ballot for a private one', () => {
    expect(simplePollProblem({ ...base, access: 'group' }, {}, now)).toBe('Pick the group.')
    expect(simplePollProblem({ ...base, privacy: 'private' }, {}, now)).toBe('A private poll needs its ballot space.')
  })
})

describe('simplePoll', () => {
  it('makes a valid survey with fixed IDs', () => {
    const s = simplePoll({ ...base, multi: true, access: 'group', group: 'did:plc:group', closesAt: later(3) }, now)
    expect(checkSurvey(s)).toEqual([])
    const q = s.pages[0].items[0] as { id: string; input: { $type: string; options: { id: string; label: string }[]; max?: number } }
    expect(q.id).toBe('q1')
    expect(q.input.$type).toBe(defs('choice'))
    expect(q.input.options).toEqual([{ id: 'o1', label: 'Coast' }, { id: 'o2', label: 'Hills' }])
    expect(q.input.max).toBe(2)
    expect(s.settings).toMatchObject({ access: 'group', privacy: 'public', resultsShown: 'afterAnswer', allowEdit: true, closesAt: later(3) })
    expect(s.group).toBe('did:plc:group')
    expect(s.createdAt).toBe(now.toISOString())
  })
})

describe('isSimplePoll', () => {
  const read = (name: string): Survey => JSON.parse(readFileSync(new URL(`../../../examples/${name}`, import.meta.url), 'utf8'))
  it('tells a poll card’s shape from a survey’s', () => {
    expect(isSimplePoll(simplePoll(base, now))).toBe(true)
    expect(isSimplePoll(read('poll.json'))).toBe(true)
    expect(isSimplePoll(read('survey.json'))).toBe(false)
  })
})
