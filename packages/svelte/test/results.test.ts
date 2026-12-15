import { readFileSync } from 'node:fs'
import type { Survey } from '@atpoll/lexicons'
import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import Results from '../src/lib/Results.svelte'

const survey: Survey = JSON.parse(readFileSync(new URL('../../../examples/survey.json', import.meta.url), 'utf8'))
const results = {
  total: 4,
  questions: [
    { question: 'role', answered: 4, options: [{ key: 'hobby', count: 3 }, { key: 'pro', count: 1 }] },
    { question: 'tools', answered: 1, options: [{ key: 'lr', count: 1 }], winner: 'lr' },
    { question: 'ease', answered: 2, values: [{ key: '1', count: 0 }, { key: '4', count: 1 }, { key: '5', count: 1 }] },
  ],
}
const html = (props = {}) => render(Results, { props: { survey, results, ...props } }).body

describe('Results', () => {
  it('draws bars in the question’s words', () => {
    const out = html()
    expect(out).toContain('4 responses')
    expect(out).toContain('I shoot for fun')
    expect(out).toContain('3 · 75%')
    expect(out).toContain('Average 4.5')
  })
  it('names a ranking’s winner and how it was found', () => {
    expect(html()).toMatch(/Top: <strong>[^<]+<\/strong>, by /)
  })
  it('shows written answers only when given them', () => {
    const text = { ...survey, pages: [{ id: 'p', items: [{ $type: 'space.atpoll.defs#question', id: 't', prompt: 'Why?', input: { $type: 'space.atpoll.defs#text' } }] }] } as Survey
    const r = { total: 1, questions: [{ question: 't', answered: 1 }] }
    expect(render(Results, { props: { survey: text, results: r } }).body).not.toContain('Because')
    expect(render(Results, { props: { survey: text, results: r, written: { t: ['Because'] } } }).body).toContain('Because')
  })
})
