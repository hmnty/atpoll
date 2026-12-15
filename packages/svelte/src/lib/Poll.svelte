<!--
  A one-question choice poll: options, the viewer's vote, and the counts when the
  survey lets this viewer see them. Anything else (more questions, other input
  types) shows its title and a link to answer elsewhere: never a broken form.

  Themed through Zeens' token names (--c-brand, --c-surface-border, …) with
  neutral fallbacks, so it fits Zeens as it is and any other app that sets them.
-->
<script lang="ts">
  import { type ChoiceInput, defs, isQuestion, type Question } from '@atpoll/lexicons'
  import type { PollView } from './types.js'

  type Props = {
    view: PollView
    /** Saves a vote: the chosen option IDs. Throw to show that it failed. */
    onvote?: (choices: string[]) => Promise<void>
    /** Where to answer when this card can't: the survey's page, or sign-in. */
    href?: string
    /** Shown instead of the vote button to someone signed out. */
    signedOut?: boolean
    /** A line in place of the hidden-results note, e.g. who may vote. */
    note?: string
  }
  let { view, onvote, href, signedOut = false, note = '' }: Props = $props()

  const questions = $derived(view.record.pages.flatMap((p) => p.items.filter(isQuestion)))
  const question = $derived<Question | undefined>(questions.length === 1 ? questions[0] : undefined)
  const choice = $derived(
    question?.input.$type === defs('choice') ? (question.input as ChoiceInput) : undefined,
  )
  const multi = $derived((choice?.max ?? 1) > 1)

  const mine = $derived.by(() => {
    const answer = view.viewer?.response?.record.answers.find((a) => a.question === question?.id)
    return new Set((answer?.value as { choices?: string[] } | undefined)?.choices ?? [])
  })
  const voted = $derived(Boolean(view.viewer?.response?.counted))
  const result = $derived(view.results?.questions.find((q) => q.question === question?.id))
  const counts = $derived(new Map(result?.options?.map((o) => [o.key, o.count]) ?? []))
  const total = $derived(result?.answered ?? 0)

  let picked = $state<string[]>([])
  let editing = $state(false)
  let saving = $state(false)
  let failed = $state(false)

  const showResults = $derived(Boolean(result) && (!view.viewer?.mayAnswer || (voted && !editing)))
  const canPick = $derived(Boolean(onvote) && !signedOut && view.viewer?.mayAnswer === true && (!voted || editing))

  function toggle(id: string) {
    if (!canPick) return
    if (!multi) picked = [id]
    else if (picked.includes(id)) picked = picked.filter((p) => p !== id)
    else if (picked.length < (choice?.max ?? 1)) picked = [...picked, id]
  }

  async function submit() {
    if (!onvote || picked.length < (choice?.min ?? 1)) return
    saving = true
    failed = false
    try {
      await onvote(picked)
      editing = false
    } catch {
      failed = true
    } finally {
      saving = false
    }
  }

  function startEditing() {
    picked = [...mine]
    editing = true
  }

  const percent = (n: number) => (total ? Math.round((n / total) * 100) : 0)

  const hiddenNote = $derived.by(() => {
    if (result || !question) return ''
    switch (view.record.settings?.resultsShown ?? 'afterAnswer') {
      case 'afterAnswer':
        return 'Results show after you vote'
      case 'afterClose':
        return 'Results show when the poll closes'
      case 'ownerOnly':
        return 'Only the poll’s owner sees results'
      default:
        return ''
    }
  })

  const closesAt = $derived(view.record.settings?.closesAt)
  const opensAt = $derived(view.record.settings?.opensAt)
  const when = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
</script>

<section class="atpoll" aria-label={view.record.title}>
  <header>
    <p class="title">{question && view.record.kind === 'poll' ? question.prompt : view.record.title}</p>
    {#if view.state === 'closed'}
      <p class="meta">Closed</p>
    {:else if view.state === 'scheduled' && opensAt}
      <p class="meta">Opens {when(opensAt)}</p>
    {:else if closesAt}
      <p class="meta">Closes {when(closesAt)}</p>
    {/if}
  </header>

  {#if !choice}
    {#if href}<a class="open" {href}>Open to answer</a>{/if}
  {:else}
    <ul class="options" role={canPick ? (multi ? 'group' : 'radiogroup') : undefined}>
      {#each choice.options as option (option.id)}
        {@const n = counts.get(option.id) ?? 0}
        {@const selected = canPick ? picked.includes(option.id) : mine.has(option.id)}
        <li>
          <button
            type="button"
            class="option"
            class:selected
            class:results={showResults}
            disabled={!canPick}
            role={canPick ? (multi ? 'checkbox' : 'radio') : undefined}
            aria-checked={canPick ? selected : undefined}
            onclick={() => toggle(option.id)}
            style:--share={showResults ? `${percent(n)}%` : '0%'}
          >
            <span class="label">{option.label}</span>
            {#if showResults}<span class="count">{percent(n)}%</span>{/if}
          </button>
        </li>
      {/each}
    </ul>

    <footer>
      {#if showResults}
        <span class="meta">{total} {total === 1 ? 'vote' : 'votes'}</span>
      {:else if note || hiddenNote}
        <span class="meta">{note || hiddenNote}</span>
      {/if}

      {#if failed}<span class="error" role="status">We couldn’t save your vote</span>{/if}

      {#if canPick}
        <button type="button" class="vote" disabled={saving || picked.length < (choice.min ?? 1)} onclick={submit}>
          {saving ? 'Voting…' : editing ? 'Save vote' : 'Vote'}
        </button>
      {:else if voted && view.viewer?.mayAnswer && onvote}
        <button type="button" class="change" onclick={startEditing}>Change vote</button>
      {:else if signedOut && view.state === 'open' && href}
        <a class="vote" {href}>Sign in to vote</a>
      {/if}
    </footer>
  {/if}
</section>

<style>
  .atpoll {
    --brand: var(--c-brand, #2f6fde);
    --brand-rgb: var(--c-brand-rgb, 47, 111, 222);
    --on-brand: var(--c-brand-contrast, #fff);
    --link: var(--c-brand-text, #2f6fde);
    --text: var(--c-text-primary, #111);
    --text-2: var(--c-text-secondary, #555);
    --text-3: var(--c-text-muted, #777);
    --border: var(--c-surface-border, #ddd);
    --hover: var(--c-surface-hover, #f3f3f3);
    --danger: var(--c-danger, #c62828);

    margin-top: 0.75rem;
    padding: 0.75rem 0.875rem;
    border: 1px solid var(--border);
    border-radius: 12px;
    color: var(--text);
  }
  header {
    display: flex;
    gap: 0.75rem;
    align-items: baseline;
    justify-content: space-between;
  }
  .title {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    line-height: 1.35;
  }
  .meta {
    margin: 0;
    flex-shrink: 0;
    font-size: 12px;
    color: var(--text-3);
  }
  .options {
    list-style: none;
    margin: 0.625rem 0 0;
    padding: 0;
    display: grid;
    gap: 0.375rem;
  }
  .option {
    position: relative;
    width: 100%;
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 14px;
    text-align: left;
    cursor: pointer;
    overflow: hidden;
  }
  .option:not(:disabled):hover {
    background: var(--hover);
  }
  .option:disabled {
    cursor: default;
  }
  .option.selected {
    border-color: var(--brand);
  }
  .option.results::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: var(--share);
    background: rgba(var(--brand-rgb), 0.16);
    transition: width 0.3s ease;
  }
  .option.results.selected::before {
    background: rgba(var(--brand-rgb), 0.28);
  }
  .label,
  .count {
    position: relative;
  }
  .count {
    color: var(--text-2);
    font-variant-numeric: tabular-nums;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 0.75rem;
    align-items: center;
    margin-top: 0.625rem;
  }
  footer :is(.vote, .change) {
    margin-left: auto;
  }
  .error {
    font-size: 12px;
    color: var(--danger);
  }
  .vote {
    padding: 0.375rem 0.875rem;
    border: none;
    border-radius: 999px;
    background: var(--brand);
    color: var(--on-brand);
    font: inherit;
    font-size: 14px;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
  }
  .vote:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .change,
  .open {
    padding: 0;
    border: none;
    background: none;
    color: var(--link);
    font: inherit;
    font-size: 14px;
    cursor: pointer;
    text-decoration: none;
  }
  .open {
    display: inline-block;
    margin-top: 0.5rem;
  }
</style>
