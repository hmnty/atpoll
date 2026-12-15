<!--
  Making or editing a survey: pages of questions, text and images, in order;
  logic as sentences (a question that shows only after some answer, a page
  that sends people elsewhere); who can answer, when results show and when
  it ends; and a preview that answers it as a respondent would. The app
  binds `survey` and `problem` (a short line while it isn't ready, else
  null), and posts it when it chooses. IDs never repeat, even after
  something is deleted, so an edited survey's old answers still match.
-->
<script lang="ts">
  import {
    type Blob,
    type Branch,
    defs,
    DISQUALIFY,
    END,
    isQuestion,
    type Media,
    type MediaBlock,
    type PageItem,
    type Question,
    questionsOf,
    type Settings,
    type Statement,
    type Survey as SurveyRecord,
  } from '@atpoll/lexicons'
  import { untrack } from 'svelte'
  import AudiencePicker from './AudiencePicker.svelte'
  import { builderProblem, freshId, type Kind, KINDS, move, newPage, newQuestion, pruneLogic, usedIds } from './builder.js'
  import ConditionEditor from './ConditionEditor.svelte'
  import ImagePicker from './ImagePicker.svelte'
  import PeoplePicker from './PeoplePicker.svelte'
  import Pills from './Pills.svelte'
  import QuestionEditor from './QuestionEditor.svelte'
  import Survey from './Survey.svelte'
  import Switch from './Switch.svelte'
  import type { AudienceChoice, Person } from './types.js'

  type Access = 'public' | 'group' | 'invite'
  type Props = {
    survey: SurveyRecord
    problem?: string | null
    people?: Person[]
    chosenAudiences?: string[]
    audiences?: AudienceChoice[]
    /** Who can answer, as offered here. Chosen people needs `suggest`. */
    who?: { value: Access; label: string }[]
    suggest?: (query: string) => Promise<Person[]>
    /** Stores an image or file; without it, the builder offers no images. */
    onupload?: (file: File) => Promise<Blob>
    mediaSrc?: (media: Media) => string | undefined
  }
  let {
    survey = $bindable(),
    problem = $bindable(null),
    people = $bindable([]),
    chosenAudiences = $bindable([]),
    audiences = [],
    who = [
      { value: 'public', label: 'Everyone' },
      { value: 'invite', label: 'Chosen people' },
    ],
    suggest,
    onupload,
    mediaSrc,
  }: Props = $props()

  // Every ID the survey has had, kept even after its item is deleted.
  const taken = usedIds(survey)
  function ids() {
    for (const id of usedIds(survey)) taken.add(id)
    return taken
  }
  const fresh = (prefix: string) => freshId(ids(), prefix)

  let mode = $state<'edit' | 'preview'>('edit')
  const questions = $derived(questionsOf(survey))
  const before = (q: Question) => questions.slice(0, questions.findIndex((x) => x.id === q.id))
  const questionsBefore = (pageIndex: number) => survey.pages.slice(0, pageIndex + 1).flatMap((p) => p.items.filter(isQuestion))

  /** After a move or delete, logic that no longer fits goes. */
  const tidy = () => (survey.pages = pruneLogic($state.snapshot(survey) as SurveyRecord).pages)

  // ── Items ──
  function add(pageIndex: number, kind: Kind | 'statement' | 'image') {
    const page = survey.pages[pageIndex]!
    const item: PageItem =
      kind === 'statement'
        ? ({ $type: defs('statement'), text: '' } satisfies Statement)
        : kind === 'image'
          ? { $type: defs('mediaBlock') }
          : newQuestion(kind, ids())
    page.items.push(item)
  }
  function removeItem(pageIndex: number, i: number) {
    survey.pages[pageIndex]!.items.splice(i, 1)
    tidy()
  }
  function moveItem(pageIndex: number, i: number, by: -1 | 1) {
    const page = survey.pages[pageIndex]!
    page.items = move(page.items, i, by)
    tidy()
  }

  // ── Pages ──
  function addPage() {
    survey.pages.push(newPage(ids()))
  }
  function removePage(i: number) {
    if (survey.pages.length <= 1) return
    if (survey.pages[i]!.items.length && !confirm('Delete this page and everything on it?')) return
    survey.pages.splice(i, 1)
    tidy()
  }
  function movePage(i: number, by: -1 | 1) {
    survey.pages = move(survey.pages, i, by)
    tidy()
  }

  // ── Branches ──
  const targets = (pageIndex: number) => [
    ...survey.pages.slice(pageIndex + 1).map((p, n) => ({ value: p.id, label: p.title?.trim() || `Page ${pageIndex + n + 2}` })),
    { value: END, label: 'The end' },
    { value: DISQUALIFY, label: 'Screen out' },
  ]
  function addBranch(pageIndex: number) {
    const page = survey.pages[pageIndex]!
    const branch: Branch = { when: {}, goto: targets(pageIndex)[0]!.value }
    page.next = [...(page.next ?? []), branch]
  }
  function removeBranch(pageIndex: number, i: number) {
    const page = survey.pages[pageIndex]!
    const next = (page.next ?? []).filter((_, n) => n !== i)
    if (next.length) page.next = next
    else delete page.next
  }

  // ── Settings ──
  const settings = $derived<Settings>(survey.settings ?? {})
  const offered = $derived(who.filter((w) => w.value !== 'invite' || suggest))
  const RESULTS = [
    { value: 'afterAnswer', label: 'After answering' },
    { value: 'always', label: 'Always' },
    { value: 'afterClose', label: 'When it ends' },
    { value: 'ownerOnly', label: 'Only me' },
  ]
  const initialEnd = survey.settings?.closesAt
  const ENDS = [
    ...(initialEnd ? [{ value: 'keep', label: `As set: ${new Date(initialEnd).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` }] : []),
    { value: '3', label: '3 days' },
    { value: '7', label: '1 week' },
    { value: '30', label: '30 days' },
    { value: 'none', label: 'No end' },
  ]
  let ends = $state(initialEnd ? 'keep' : '7')
  const setting = <K extends keyof Settings>(key: K, value: Settings[K] | undefined) => {
    const next = { ...(survey.settings ?? {}) }
    if (value === undefined) delete next[key]
    else next[key] = value
    survey.settings = next
  }
  // Only the choice drives this: writing the settings mustn't run it again.
  $effect(() => {
    if (ends === 'keep') return
    const closesAt = ends === 'none' ? undefined : new Date(Date.now() + Number(ends) * 86_400_000).toISOString()
    untrack(() => setting('closesAt', closesAt))
  })

  $effect(() => {
    problem =
      builderProblem(survey) ??
      (settings.access === 'invite' && !people.length && !chosenAudiences.length ? 'Add the people who can answer.' : null)
  })

  const previewView = $derived({
    uri: 'preview',
    record: $state.snapshot(survey) as SurveyRecord,
    state: 'open' as const,
    viewer: { isOwner: false, mayAnswer: true },
  })
</script>

<div class="builder">
  <Pills options={[{ value: 'edit', label: 'Edit' }, { value: 'preview', label: 'Preview' }]} label="Mode" bind:value={mode} />

  {#if mode === 'preview'}
    <div class="preview">
      {#key previewView}
        <Survey view={previewView} onsave={async () => {}} {mediaSrc} />
      {/key}
      <p class="note">A preview: nothing is saved.</p>
    </div>
  {:else}
    <section class="card head">
      <input class="field title" placeholder="Title" aria-label="Title" maxlength="300" bind:value={survey.title} />
      <textarea
        class="field"
        rows="2"
        placeholder="What it's about, and how long it takes (optional)"
        aria-label="Description"
        value={survey.description ?? ''}
        oninput={(e) => {
          const v = e.currentTarget.value
          if (v.trim()) survey.description = v
          else delete survey.description
        }}
      ></textarea>
    </section>

    {#each survey.pages as page, p (page.id)}
      <section class="card page">
        <header>
          <h3>Page {p + 1}</h3>
          <div class="tools">
            <button type="button" class="icon" aria-label="Move page up" disabled={p === 0} onclick={() => movePage(p, -1)}>↑</button>
            <button type="button" class="icon" aria-label="Move page down" disabled={p === survey.pages.length - 1} onclick={() => movePage(p, 1)}>↓</button>
            {#if survey.pages.length > 1}<button type="button" class="icon" aria-label="Delete page {p + 1}" onclick={() => removePage(p)}>×</button>{/if}
          </div>
        </header>
        {#if survey.pages.length > 1}
          <input
            class="field"
            placeholder="Page title (optional)"
            aria-label="Page {p + 1} title"
            value={page.title ?? ''}
            oninput={(e) => {
              const v = e.currentTarget.value
              if (v.trim()) page.title = v
              else delete page.title
            }}
          />
        {/if}

        {#each page.items as item, i (isQuestion(item) ? item.id : `${page.id}-${i}`)}
          <div class="item">
            <div class="item-tools">
              <button type="button" class="icon" aria-label="Move up" disabled={i === 0} onclick={() => moveItem(p, i, -1)}>↑</button>
              <button type="button" class="icon" aria-label="Move down" disabled={i === page.items.length - 1} onclick={() => moveItem(p, i, 1)}>↓</button>
              <button type="button" class="icon" aria-label="Delete" onclick={() => removeItem(p, i)}>×</button>
            </div>
            {#if isQuestion(item)}
              <QuestionEditor bind:question={page.items[i] as Question} {survey} before={before(item)} {fresh} {onupload} {mediaSrc} />
            {:else if item.$type === defs('statement')}
              <p class="kind">Paragraph</p>
              <textarea class="field" rows="2" placeholder="Something to read, between questions" aria-label="Paragraph" bind:value={(item as Statement).text}></textarea>
            {:else if item.$type === defs('mediaBlock') && onupload}
              {@const block = item as MediaBlock}
              <p class="kind">Image</p>
              <ImagePicker
                bind:image={() => (block.media as never), (img) => (img ? (block.media = img) : removeItem(p, i))}
                {onupload}
                {mediaSrc}
                label="Choose the image"
              />
              <input
                class="field"
                placeholder="Caption (optional)"
                aria-label="Caption"
                value={block.caption ?? ''}
                oninput={(e) => {
                  const v = e.currentTarget.value
                  if (v.trim()) block.caption = v
                  else delete block.caption
                }}
              />
            {:else}
              <p class="kind">Made elsewhere: this app keeps it as it is.</p>
            {/if}
          </div>
        {/each}

        <div class="add" role="group" aria-label="Add to page {p + 1}">
          {#each KINDS as k (k.type)}<button type="button" class="chip" onclick={() => add(p, k.type)}>+ {k.label}</button>{/each}
          <button type="button" class="chip" onclick={() => add(p, 'statement')}>+ Paragraph</button>
          {#if onupload}<button type="button" class="chip" onclick={() => add(p, 'image')}>+ Image</button>{/if}
        </div>

        {#if p < survey.pages.length - 1 || page.next?.length}
          <div class="branches">
            <p class="kind">After this page</p>
            {#each page.next ?? [] as branch, b (b)}
              <div class="branch">
                <span>If</span>
                <ConditionEditor {survey} before={questionsBefore(p)} condition={branch.when} onchange={(c) => (branch.when = c)} />
                <span>go to</span>
                <select class="field goto" aria-label="Go to" value={branch.goto} onchange={(e) => (branch.goto = e.currentTarget.value)}>
                  {#each targets(p) as t (t.value)}<option value={t.value}>{t.label}</option>{/each}
                </select>
                <button type="button" class="icon" aria-label="Remove this rule" onclick={() => removeBranch(p, b)}>×</button>
              </div>
            {/each}
            <p class="note">{page.next?.length ? 'Otherwise' : 'Everyone goes'} to {p < survey.pages.length - 1 ? 'the next page' : 'the end'}.</p>
            <button type="button" class="link" onclick={() => addBranch(p)}>Send some people elsewhere</button>
          </div>
        {/if}
      </section>
    {/each}

    <button type="button" class="btn ghost" onclick={addPage}>Add a page</button>

    <section class="card settings">
      {#if offered.length > 1}
        <h3>Who can answer</h3>
        <Pills options={offered} label="Who can answer" bind:value={() => (settings.access ?? 'public') as Access, (v) => setting('access', v)} />
        {#if settings.access === 'invite' && suggest}
          <AudiencePicker {audiences} bind:chosen={chosenAudiences} />
          <PeoplePicker bind:people {suggest} />
        {/if}
      {/if}
      <h3>Results show</h3>
      <Pills options={RESULTS} label="Results show" bind:value={() => settings.resultsShown ?? 'afterAnswer', (v) => setting('resultsShown', v)} />
      <h3>Ends</h3>
      <Pills options={ENDS} label="Ends" bind:value={ends} />
      <Switch bind:checked={() => settings.allowResume ?? false, (v) => setting('allowResume', v || undefined)} label="People can save and finish later" />
      <Switch bind:checked={() => settings.allowEdit ?? true, (v) => setting('allowEdit', v)} label="People can change their answers" />
      <label class="limit">
        Stop after
        <input
          class="field num"
          type="number"
          min="1"
          placeholder="any"
          value={settings.maxResponses ?? ''}
          oninput={(e) => setting('maxResponses', e.currentTarget.value ? Math.max(1, Math.floor(Number(e.currentTarget.value))) : undefined)}
        />
        responses
      </label>
    </section>
  {/if}
</div>

<style>
  .builder { display: grid; gap: 1rem; }
  .card {
    display: grid;
    gap: 0.75rem;
    padding: 1rem;
    border: 1px solid var(--c-surface-border, #ddd);
    border-radius: 1rem;
    background: var(--c-surface-elevated, #fff);
  }
  header { display: flex; align-items: center; justify-content: space-between; }
  h3 { margin: 0; font-size: 15px; font-weight: 600; }
  .tools, .item-tools { display: flex; gap: 0.125rem; }
  .item {
    position: relative;
    display: grid;
    gap: 0.5rem;
    padding: 0.875rem;
    border: 1px solid var(--c-surface-border, #ddd);
    border-radius: 0.75rem;
  }
  .item-tools { position: absolute; top: 0.375rem; right: 0.375rem; }
  .kind { margin: 0; font-size: 12px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--c-text-muted, #777); }
  .add { display: flex; flex-wrap: wrap; gap: 0.375rem; }
  .chip {
    padding: 0.3125rem 0.75rem;
    border: 1px solid var(--c-surface-border, #ddd);
    border-radius: 9999px;
    background: none;
    color: var(--c-text-secondary, #555);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }
  .chip:hover { background: var(--c-surface-hover, #f3f3f3); color: var(--c-text-primary, #111); }
  .branches { display: grid; gap: 0.5rem; padding-top: 0.75rem; border-top: 1px solid var(--c-surface-border, #ddd); }
  .branch { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; font-size: 14px; }
  .goto { width: auto; }
  .settings h3 { margin-top: 0.25rem; }
  .limit { display: flex; align-items: center; gap: 0.5rem; font-size: 0.9375rem; }
  .num { width: 6rem; }
  .note { margin: 0; font-size: 13px; color: var(--c-text-muted, #777); }
  .preview { display: grid; gap: 0.5rem; }
  .icon {
    width: 2rem;
    height: 2rem;
    border: 0;
    border-radius: 9999px;
    background: none;
    color: var(--c-text-muted, #777);
    font: inherit;
    cursor: pointer;
  }
  .icon:hover:not(:disabled) { background: var(--c-surface-hover, #f3f3f3); color: var(--c-text-primary, #111); }
  .icon:disabled { opacity: 0.3; cursor: default; }
  .link { justify-self: start; padding: 0; border: 0; background: none; color: var(--c-brand-text, #2563eb); font: inherit; font-size: 14px; cursor: pointer; }
  .btn {
    justify-self: start;
    padding: 0.5rem 1rem;
    border: 1px solid var(--c-surface-border, #ddd);
    border-radius: 9999px;
    background: none;
    color: var(--c-text-primary, #111);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }
  .field {
    box-sizing: border-box;
    width: 100%;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--c-input-border, #ccc);
    border-radius: 0.5rem;
    background: var(--c-field-bg, #fff);
    color: var(--c-text-primary, #111);
    font: inherit;
    font-size: 15px;
  }
  .field::placeholder { color: var(--c-field-placeholder, #a1a1aa); }
  .field:focus { outline: none; border-color: var(--c-brand-text, #2563eb); }
  .title { font-size: 1.125rem; font-weight: 600; }
  textarea.field { resize: vertical; }
</style>
