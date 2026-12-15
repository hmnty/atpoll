// @vitest-environment happy-dom
import { NSID, type Survey } from '@atpoll/lexicons'
import { flushSync, mount, unmount } from 'svelte'
import { afterEach, describe, expect, it } from 'vitest'
import SurveyBuilder from '../src/lib/SurveyBuilder.svelte'

let app: Record<string, unknown> | undefined
afterEach(() => {
  if (app) unmount(app)
  app = undefined
  document.body.innerHTML = ''
})

const click = (el: Element | null | undefined) => {
  ;(el as HTMLElement).click()
  flushSync()
}
const type = (el: Element | null | undefined, text: string) => {
  const input = el as HTMLInputElement
  input.value = text
  input.dispatchEvent(new Event('input', { bubbles: true }))
  flushSync()
}
/** Picks an option as a person would: the option becomes selected, then the select changes. */
const choose = (el: Element | null | undefined, value: string) => {
  const select = el as HTMLSelectElement
  for (const o of select.options) o.selected = o.value === value
  select.dispatchEvent(new Event('change', { bubbles: true }))
  flushSync()
}
const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)

describe('SurveyBuilder in a browser', () => {
  it('builds a two-page survey with a branch, and says when it is ready', () => {
    const props = $state({
      survey: { $type: NSID.survey, kind: 'survey', title: '', pages: [{ id: 'p1', items: [] }], createdAt: '' } as Survey,
      problem: null as string | null,
    })
    app = mount(SurveyBuilder, { target: document.body, props })
    flushSync()
    expect(props.problem).toBe('Give it a title.')

    type(document.querySelector('[aria-label="Title"]'), 'Coffee')
    expect(props.problem).toBe('Add a question.')

    click(button('+ Choice'))
    type(document.querySelector('[aria-label="Question"]'), 'Tea or coffee?')
    type(document.querySelector('[aria-label="Answer 1"]'), 'Tea')
    type(document.querySelector('[aria-label="Answer 2"]'), 'Coffee')
    expect(props.problem).toBeNull()

    click(button('Add a page'))
    expect(props.survey.pages.map((p) => p.id)).toEqual(['p1', 'p2'])
    expect(props.problem).toBe('Page 2 is empty.')
    const adds = [...document.querySelectorAll('button')].filter((b) => b.textContent?.trim() === '+ Paragraph')
    click(adds[1])
    type(document.querySelector('[aria-label="Paragraph"]'), 'Thanks!')
    expect(props.problem).toBeNull()

    // A rule on page 1: tea drinkers end the survey early.
    click(button('Send some people elsewhere'))
    const q = props.survey.pages[0]!.items[0] as { id: string; input: { options: { id: string }[] } }
    choose(document.querySelector('select[aria-label="Question"]'), q.id)
    click(button('Tea'))
    choose(document.querySelector('[aria-label="Go to"]'), 'end')
    expect(props.survey.pages[0]!.next).toEqual([{ when: { question: q.id, op: 'equals', values: [q.input.options[0]!.id] }, goto: 'end' }])

    // Pages move with their rules; one that ends the survey still fits.
    const rule = $state.snapshot(props.survey.pages[0]!.next)
    click(document.querySelector('[aria-label="Move page down"]'))
    expect(props.survey.pages.map((p) => p.id)).toEqual(['p2', 'p1'])
    expect(props.survey.pages[1]!.next).toEqual(rule)
    expect(props.problem).toBeNull()
  })

  it('never reuses a deleted question’s ID', () => {
    const props = $state({
      survey: { $type: NSID.survey, kind: 'survey', title: 'T', pages: [{ id: 'p1', items: [] }], createdAt: '' } as Survey,
    })
    app = mount(SurveyBuilder, { target: document.body, props })
    click(button('+ Paragraph'))
    click(button('+ Scale'))
    const first = (props.survey.pages[0]!.items[1] as { id: string }).id
    click(document.querySelectorAll('[aria-label="Delete"]')[1])
    click(button('+ Scale'))
    expect((props.survey.pages[0]!.items[1] as { id: string }).id).not.toBe(first)
  })
})
