<!--
  Answering a survey, page by page: questions show when their conditions hold,
  each page is checked before moving on, branches pick the next page, and the
  answers are saved through the app. A survey that lets people come back
  later saves a draft on each page, so they resume where they left off, in
  any app.
-->
<script lang="ts">
  import {
    type Answer,
    type AnswerValue,
    type Blob,
    checkAnswer,
    defs,
    DISQUALIFY,
    END,
    evalCondition,
    isQuestion,
    type Media,
    nextPage,
    type Question,
    type Response,
  } from '@atpoll/lexicons'
  import QuestionField from './QuestionField.svelte'
  import type { PollView } from './types.js'

  type Status = 'inProgress' | 'complete' | 'disqualified'
  type Props = {
    view: PollView
    /** Saves the answers. `page` is where to resume a draft. Throw to show that it failed. */
    onsave?: (answers: Answer[], status: Status, page?: string) => Promise<void>
    /** Stores a file for an upload question. */
    onupload?: (file: File) => Promise<Blob>
    mediaSrc?: (media: Media) => string | undefined
    /** Shown instead of the form to someone signed out, with `href` to sign in. */
    signedOut?: boolean
    href?: string
  }
  let { view, onsave, onupload, mediaSrc, signedOut = false, href }: Props = $props()

  const survey = $derived(view.record)
  const mine = $derived(view.viewer?.response?.record as Response | undefined)
  const resume = $derived(survey.settings?.allowResume ?? false)

  /**
   * Where this person starts, from their earlier answers: a draft resumes on
   * its page, with the pages before it on the path the answers took.
   */
  function start() {
    const given = Object.fromEntries((mine?.answers ?? []).map((a) => [a.question, a.value]))
    const first = survey.pages[0]?.id ?? ''
    const path: string[] = []
    const draft = mine?.status === 'inProgress' ? mine.page : undefined
    if (draft && survey.pages.some((p) => p.id === draft)) {
      const known = new Map(Object.entries(given))
      let at = first
      while (at !== draft && !path.includes(at)) {
        const p = survey.pages.find((x) => x.id === at)
        if (!p) break
        path.push(at)
        at = nextPage(survey, p, known)
      }
      if (at === draft) return { given, path, at, done: false }
    }
    return { given, path: [] as string[], at: first, done: mine?.status === 'complete' }
  }
  const begin = start()

  let answers = $state<Record<string, AnswerValue | undefined>>(begin.given)
  let pageId = $state(begin.at)
  let trail = $state<string[]>(begin.path)
  let errors = $state<Record<string, string>>({})
  let saving = $state(false)
  let failed = $state('')
  let ended = $state<Status | null>(begin.done ? 'complete' : null)

  const page = $derived(survey.pages.find((p) => p.id === pageId))
  const known = $derived(new Map(Object.entries(answers).filter(([, a]) => a !== undefined) as [string, AnswerValue][]))
  const shown = (q: Question) => !q.visibleIf || evalCondition(q.visibleIf, known)
  const index = $derived(survey.pages.findIndex((p) => p.id === pageId))
  const open = $derived(view.state === 'open' && view.viewer?.mayAnswer === true)

  /** Why an answer can't stand, in words for the person answering. */
  function problem(q: Question): string {
    const a = answers[q.id]
    if (a === undefined) return q.required ? (q.input.$type === defs('consent') ? 'Agree to go on.' : 'Answer this to go on.') : ''
    if (!checkAnswer(q, a)) return ''
    const input = q.input as Record<string, any>
    switch (q.input.$type) {
      case defs('choice'): {
        const min = input.min ?? 1
        const max = input.max ?? 1
        return min === max ? `Pick ${min}.` : `Pick ${min} to ${max}.`
      }
      case defs('ranking'): return 'Rank every option.'
      case defs('text'): return (a as { text: string }).text.trim() ? 'That’s longer than this question takes.' : 'Answer this to go on.'
      case defs('number'): {
        const lo = input.minValue
        const hi = input.maxValue
        return lo !== undefined && hi !== undefined ? `Enter a number from ${lo} to ${hi}.` : lo !== undefined ? `Enter ${lo} or more.` : hi !== undefined ? `Enter ${hi} or less.` : 'Enter a number.'
      }
      case defs('date'): return 'Pick a date.'
      case defs('upload'): return `Add up to ${input.maxFiles ?? 1} ${(input.maxFiles ?? 1) === 1 ? 'file' : 'files'}.`
      case defs('consent'): return 'Agree to go on.'
      default: return 'Check this answer.'
    }
  }

  /** The answers on the path so far, for the record: only questions shown. */
  function collected(): Answer[] {
    const out: Answer[] = []
    for (const p of [...trail.map((id) => survey.pages.find((x) => x.id === id)), page]) {
      for (const item of p?.items ?? []) {
        if (isQuestion(item) && shown(item) && answers[item.id] !== undefined) out.push({ question: item.id, value: answers[item.id]! })
      }
    }
    return out
  }

  async function save(status: Status, resumeAt?: string) {
    if (!onsave) return
    saving = true
    failed = ''
    try {
      await onsave(collected(), status, resumeAt)
    } catch (e) {
      failed = (e as Error).message || 'We couldn’t save your answers.'
      throw e
    } finally {
      saving = false
    }
  }

  async function next() {
    if (!page) return
    const found: Record<string, string> = {}
    for (const item of page.items) if (isQuestion(item) && shown(item)) {
      const p = problem(item)
      if (p) found[item.id] = p
    }
    errors = found
    if (Object.keys(found).length) return
    const goto = nextPage(survey, page, known)
    try {
      if (goto === END || goto === DISQUALIFY) {
        const status = goto === END ? 'complete' : 'disqualified'
        await save(status)
        ended = status
        return
      }
      if (resume) await save('inProgress', goto)
    } catch {
      return
    }
    trail = [...trail, pageId]
    pageId = goto
  }

  function back() {
    const prev = trail.at(-1)
    if (!prev) return
    trail = trail.slice(0, -1)
    pageId = prev
    errors = {}
  }

  const last = $derived(page ? nextPage(survey, page, known) === END : false)
</script>

<article class="survey">
  <header>
    <h2>{survey.title}</h2>
    {#if survey.description && index <= 0 && !ended}<p class="desc">{survey.description}</p>{/if}
  </header>

  {#if ended === 'complete'}
    <p class="done">Thanks, your answers are in.</p>
    {#if open && survey.settings?.allowEdit}
      <button type="button" class="link" onclick={() => { ended = null; trail = []; pageId = survey.pages[0]?.id ?? '' }}>Change your answers</button>
    {/if}
  {:else if ended === 'disqualified'}
    <p class="done">Thanks for your time. This survey is for a different group of people.</p>
  {:else if view.state === 'closed'}
    <p class="done">This survey has ended.</p>
  {:else if view.state === 'scheduled'}
    <p class="done">This survey isn’t open yet.</p>
  {:else if signedOut}
    <p class="done">Sign in to answer.</p>
    {#if href}<a class="btn" {href}>Sign in</a>{/if}
  {:else if !open}
    <p class="done">This survey isn’t taking answers from you.</p>
  {:else if page}
    {#if survey.pages.length > 1}<p class="progress">Page {trail.length + 1}</p>{/if}
    {#if page.title}<h3>{page.title}</h3>{/if}
    {#if page.description}<p class="desc">{page.description}</p>{/if}
    <div class="items">
      {#each page.items as item, i (isQuestion(item) ? item.id : `item-${i}`)}
        {#if isQuestion(item)}
          {#if shown(item)}
            <QuestionField question={item} bind:value={answers[item.id]} error={errors[item.id] ?? ''} {mediaSrc} {onupload} disabled={saving} />
          {/if}
        {:else if item.$type === defs('statement')}
          <p class="statement">{(item as { text: string }).text}</p>
        {:else if item.$type === defs('mediaBlock')}
          {@const m = (item as { media: Media; caption?: string })}
          {@const src = mediaSrc?.(m.media)}
          <figure>
            {#if src}<img {src} alt={(m.media as { alt?: string }).alt ?? ''} />{/if}
            {#if m.caption}<figcaption>{m.caption}</figcaption>{/if}
          </figure>
        {/if}
      {/each}
    </div>
    <div class="nav">
      {#if trail.length}<button type="button" class="btn ghost" disabled={saving} onclick={back}>Back</button>{/if}
      <button type="button" class="btn" disabled={saving || !onsave} onclick={next}>{saving ? 'Saving…' : last ? 'Submit' : 'Next'}</button>
    </div>
    {#if failed}<p class="error">{failed}</p>{/if}
    {#if resume && !failed}<p class="hint">Your answers are saved as you go, so you can finish later.</p>{/if}
  {/if}
</article>

<style>
  .survey { display: grid; gap: 1.25rem; color: var(--c-text-primary, #111); }
  header { display: grid; gap: 0.375rem; }
  h2 { margin: 0; font-size: 1.375rem; }
  h3 { margin: 0; font-size: 1.125rem; }
  .desc, .statement { margin: 0; color: var(--c-text-secondary, #3f3f46); white-space: pre-line; }
  .progress, .hint { margin: 0; color: var(--c-text-muted, #6b6b73); font-size: 0.8125rem; }
  .items { display: grid; gap: 1.75rem; }
  figure { margin: 0; display: grid; gap: 0.375rem; }
  figure img { max-width: 100%; border-radius: 0.75rem; }
  figcaption { color: var(--c-text-muted, #6b6b73); font-size: 0.875rem; }
  .nav { display: flex; justify-content: flex-end; gap: 0.5rem; }
  .done { margin: 0; color: var(--c-text-secondary, #3f3f46); }
  .error { margin: 0; color: var(--c-danger, #c62828); font-size: 0.875rem; text-align: right; }
  .btn {
    padding: 0.5rem 1.125rem; border: 0; border-radius: 9999px; background: var(--c-brand, #4d4bd1);
    color: var(--c-brand-contrast, #fff); font: inherit; font-weight: 500; cursor: pointer; text-decoration: none; justify-self: start;
  }
  .btn:disabled { opacity: 0.5; cursor: default; }
  .btn.ghost { background: transparent; color: var(--c-text-primary, #111); border: 1px solid var(--c-surface-border, #ddd); }
  .link { justify-self: start; border: 0; background: none; padding: 0; color: var(--c-brand-text, #2563eb); font: inherit; cursor: pointer; }
</style>
