import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  checkResponse,
  checkSurvey,
  defs,
  evalCondition,
  rankWinner,
  responseKey,
  type Survey,
  tally,
} from '../src/index.js'

const example = (name: string) => JSON.parse(readFileSync(new URL(`../../../examples/${name}.json`, import.meta.url), 'utf8'))
const survey: Survey = example('survey')
const poll: Survey = example('poll')

const q = (id: string, input: object, extra: object = {}) => ({ $type: defs('question'), id, prompt: id, input, ...extra })
const choice = (...ids: string[]) => ({ $type: defs('choice'), options: ids.map((id) => ({ id, label: id })) })
const pick = (...choices: string[]) => ({ $type: defs('choiceAnswer'), choices })
const rank = (...order: string[]) => ({ $type: defs('rankingAnswer'), order })

describe('responseKey', () => {
  it('matches the standard’s test vector', async () => {
    expect(await responseKey('at://did:plc:exampleowneraaaaaaaaaaaa/space.atpoll.survey/3lxyzabc2222a')).toBe(
      'lzcgice3s6qdko6liv5cfanjgy',
    )
  })
})

describe('checkSurvey', () => {
  it('accepts the examples', () => {
    expect(checkSurvey(survey)).toEqual([])
    expect(checkSurvey(poll)).toEqual([])
  })

  it('refuses reserved and repeated IDs, later questions in logic, and branches back', () => {
    const bad: Survey = {
      title: 'x',
      createdAt: '2026-12-15T00:00:00Z',
      pages: [
        {
          id: 'a',
          items: [q('q1', choice('x', 'x'), { visibleIf: { question: 'q2', op: 'answered' } }), q('q2', choice('y'))],
        },
        { id: 'end', items: [q('q2', choice('z'))], next: [{ when: { all: [] }, goto: 'a' }] },
      ],
    }
    const problems = checkSurvey(bad).join('\n')
    expect(problems).toMatch(/"end" is reserved/)
    expect(problems).toMatch(/option id "x" twice/)
    expect(problems).toMatch(/depends on "q2"/)
    expect(problems).toMatch(/"q2" is used twice/)
    expect(problems).toMatch(/goes back to "a"/)
  })
})

describe('evalCondition', () => {
  const answers = new Map<string, never>([
    ['c', pick('a', 'b') as never],
    ['s', { $type: defs('scaleAnswer'), value: 7 } as never],
    ['n', { $type: defs('numberAnswer'), number: '2.5' } as never],
    ['t', { $type: defs('textAnswer'), text: 'hi' } as never],
  ])
  it.each([
    [{ question: 'c', op: 'equals', values: ['b', 'a'] }, true],
    [{ question: 'c', op: 'equals', values: ['a'] }, false],
    [{ question: 'c', op: 'includes', values: ['a'] }, true],
    [{ question: 's', op: 'gt', values: ['6'] }, true],
    [{ question: 's', op: 'between', values: ['7', '9'] }, true],
    [{ question: 'n', op: 'lt', values: ['3'] }, true],
    [{ question: 't', op: 'equals', values: ['hi'] }, true],
    [{ question: 'none', op: 'answered' }, false],
    [{ question: 'none', op: 'lt', values: ['1'] }, false],
    [{ not: { question: 'none', op: 'answered' } }, true],
    [{ all: [] }, true],
    [{ any: [] }, false],
    [{ question: 'c', op: 'someday', values: [] }, false],
  ])('%j → %s', (condition, expected) => {
    expect(evalCondition(condition, answers)).toBe(expected)
  })
})

describe('checkResponse', () => {
  const s: Survey = {
    title: 'screener',
    createdAt: '2026-12-15T00:00:00Z',
    pages: [
      {
        id: 'p1',
        items: [q('role', choice('pro', 'hobby', 'none'), { required: true })],
        next: [
          { when: { question: 'role', op: 'equals', values: ['none'] }, goto: 'disqualify' },
          { when: { question: 'role', op: 'equals', values: ['hobby'] }, goto: 'p3' },
        ],
      },
      { id: 'p2', items: [q('clients', { $type: defs('number') }, { required: true })] },
      {
        id: 'p3',
        items: [
          q('score', { $type: defs('scale'), min: 1, max: 5 }, { required: true }),
          q('why', { $type: defs('text') }, { visibleIf: { question: 'score', op: 'lt', values: ['3'] } }),
          q('future', { $type: 'com.example.poll#newThing' }),
        ],
      },
    ],
  }
  const answer = (question: string, value: object) => ({ question, value: value as never })

  it('follows branches: a skipped page’s answers and required questions don’t count', () => {
    const r = checkResponse(s, {
      answers: [answer('role', pick('hobby')), answer('clients', { $type: defs('numberAnswer'), number: '3' }), answer('score', { $type: defs('scaleAnswer'), value: 4 })],
    })
    expect(r.valid).toBe(true)
    expect([...r.answers.keys()]).toEqual(['role', 'score'])
  })

  it('ignores answers to hidden questions and unknown types', () => {
    const r = checkResponse(s, {
      answers: [
        answer('role', pick('hobby')),
        answer('score', { $type: defs('scaleAnswer'), value: 5 }),
        answer('why', { $type: defs('textAnswer'), text: 'hidden' }),
        answer('future', { $type: 'com.example.poll#newAnswer' }),
      ],
    })
    expect(r.valid).toBe(true)
    expect([...r.answers.keys()]).toEqual(['role', 'score'])
  })

  it('marks a screened-out path invalid', () => {
    const r = checkResponse(s, { answers: [answer('role', pick('none'))] })
    expect(r.ended).toBe('disqualify')
    expect(r.valid).toBe(false)
  })

  it('reports missing required answers, unless checking an older version', () => {
    expect(checkResponse(s, { answers: [answer('role', pick('pro'))] }).problems).toContain('"clients" is required')
    expect(checkResponse(s, { answers: [answer('role', pick('pro'))] }, false).valid).toBe(true)
  })

  it.each([
    ['too many choices', answer('role', pick('pro', 'hobby'))],
    ['unknown option', answer('role', pick('ceo'))],
    ['wrong answer type', answer('role', { $type: defs('textAnswer'), text: 'pro' })],
    ['other not offered', answer('role', { $type: defs('choiceAnswer'), choices: [], other: 'x' })],
  ])('refuses %s', (_, a) => {
    expect(checkResponse(s, { answers: [a] }).valid).toBe(false)
  })

  it('refuses a scale value off its step', () => {
    const stepped: Survey = { ...s, pages: [{ id: 'p', items: [q('x', { $type: defs('scale'), min: 0, max: 10, step: 5 })] }] }
    expect(checkResponse(stepped, { answers: [answer('x', { $type: defs('scaleAnswer'), value: 5 })] }).valid).toBe(true)
    expect(checkResponse(stepped, { answers: [answer('x', { $type: defs('scaleAnswer'), value: 3 })] }).valid).toBe(false)
  })
})

describe('tally', () => {
  it('counts choices per option, zeros included', () => {
    const [result] = tally(poll, [new Map([['theme', pick('b') as never]])])
    expect(result?.answered).toBe(1)
    expect(result?.options?.map((o) => o.count).reduce((a, b) => a + b)).toBe(1)
  })

  it('skips options the survey no longer has', () => {
    const [result] = tally(poll, [new Map([['theme', pick('b', 'gone') as never]])])
    expect(result?.options?.find((o) => o.key === 'gone')).toBeUndefined()
    expect(result?.options?.find((o) => o.key === 'b')?.count).toBe(1)
  })

  const input = (t: 'irv' | 'borda' | 'average') => ({
    $type: defs('ranking'),
    tally: t,
    options: ['a', 'b', 'c'].map((id) => ({ id, label: id })),
  })

  it('irv moves eliminated votes on', () => {
    // First preferences a 2, b 2, c 1: c goes.
    // c's voter goes to b: b 3 of 5 wins.
    const orders = [['a'], ['a'], ['b'], ['b'], ['c', 'b']]
    expect(rankWinner(input('irv') as never, orders)).toBe('b')
  })

  it('irv drops the option listed later on a tie', () => {
    // a 1, b 1, c 1: c goes first, then b (its voter has no next choice), a wins.
    expect(rankWinner(input('irv') as never, [['a'], ['b'], ['c']])).toBe('a')
  })

  it('borda scores n − 1 for a first choice, 0 for unranked', () => {
    // a: 2+0+0=2, b: 1+2+2=5, c: 0+1+1=2
    expect(rankWinner(input('borda') as never, [['a', 'b', 'c'], ['b', 'c'], ['b', 'c', 'a']])).toBe('b')
  })

  it('average takes the lowest mean position', () => {
    // a: (1+3)/2=2, b: (2+1)/2=1.5, c: 3/1=3
    expect(rankWinner(input('average') as never, [['a', 'b'], ['b', 'c', 'a']])).toBe('b')
  })

  it('has no winner without rankings', () => {
    expect(rankWinner(input('irv') as never, [])).toBeUndefined()
  })
})
