import { describe, expect, it } from 'vitest'
import { answerText, defs, describeCondition, type Input, type Question } from '../src/index.js'

const q = (input: Input): Question => ({ $type: defs('question'), id: 'q', prompt: 'Q', input })
const opts = [{ id: 'a', label: 'Apple' }, { id: 'b', label: 'Pear' }]

describe('answerText', () => {
  it('gives each answer in its question’s words', () => {
    expect(answerText(q({ $type: defs('choice'), options: opts }), { $type: defs('choiceAnswer'), choices: ['b'], other: 'Fig' })).toBe('Pear; Fig')
    expect(answerText(q({ $type: defs('ranking'), options: opts }), { $type: defs('rankingAnswer'), order: ['b', 'a'] })).toBe('Pear > Apple')
    expect(
      answerText(q({ $type: defs('matrix'), rows: opts, columns: [{ id: 'y', label: 'Yes' }] }), {
        $type: defs('matrixAnswer'),
        cells: [{ row: 'a', columns: ['y'] }],
      }),
    ).toBe('Apple: Yes')
    expect(answerText(q({ $type: defs('number'), unit: 'km' }), { $type: defs('numberAnswer'), number: '4.5' })).toBe('4.5 km')
    expect(answerText(q({ $type: defs('date'), range: true }), { $type: defs('dateAnswer'), start: '2026-01-01', end: '2026-01-03' })).toBe('2026-01-01 to 2026-01-03')
    expect(answerText(q({ $type: defs('consent'), statement: 'ok' }), { $type: defs('consentAnswer'), agreed: true })).toBe('Agreed')
  })
  it('leaves an unknown type alone', () => {
    expect(answerText(q({ $type: 'com.example.x' }), { $type: 'com.example.xAnswer' })).toBeUndefined()
  })
})

describe('describeCondition', () => {
  const survey = {
    title: 'S',
    createdAt: '',
    pages: [{ id: 'p', items: [q({ $type: defs('choice'), options: opts }), { ...q({ $type: defs('scale'), min: 1, max: 5 }), id: 'r', prompt: 'How much?' }] }],
  }
  it('says the logic in the survey’s words', () => {
    expect(describeCondition(survey, { question: 'q', op: 'equals', values: ['b'] })).toBe('“Q” is “Pear”')
    expect(describeCondition(survey, { question: 'r', op: 'between', values: ['2', '4'] })).toBe('“How much?” is between 2 and 4')
    expect(describeCondition(survey, { all: [{ question: 'q', op: 'answered' }, { question: 'r', op: 'gt', values: ['3'] }] })).toBe(
      '“Q” is answered and “How much?” is more than 3',
    )
  })
})
