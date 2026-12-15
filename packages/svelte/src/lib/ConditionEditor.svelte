<!--
  One condition, as a sentence: [question] [is / includes / …] [answer].
  Only questions before this point can be named. A condition made elsewhere
  with and/or/not is shown in words, to keep or remove.
-->
<script lang="ts">
  import { type Condition, defs, describeCondition, type Option, type Question, type Survey } from '@atpoll/lexicons'

  type Props = {
    survey: Survey
    /** The questions it may name: those before it. */
    before: Question[]
    condition: Condition
    /** Called with the condition as changed. */
    onchange: (condition: Condition) => void
  }
  let { survey, before, condition, onchange }: Props = $props()

  const usable = $derived(before.filter((q) => opsFor(q).length))
  const q = $derived(before.find((x) => x.id === condition.question))
  const compound = $derived(Boolean(condition.all || condition.any || condition.not))
  const options = $derived((q?.input as { options?: Option[] } | undefined)?.options)

  function opsFor(question: Question): { value: string; label: string }[] {
    const answered = { value: 'answered', label: 'is answered' }
    switch (question.input.$type) {
      case defs('choice'): {
        const multi = ((question.input as { max?: number }).max ?? 1) > 1
        return [{ value: multi ? 'includes' : 'equals', label: multi ? 'includes' : 'is' }, answered]
      }
      case defs('scale'):
      case defs('number'):
        return [
          { value: 'equals', label: 'is' },
          { value: 'lt', label: 'is less than' },
          { value: 'gt', label: 'is more than' },
          { value: 'between', label: 'is between' },
          answered,
        ]
      case defs('text'):
        return [{ value: 'equals', label: 'is exactly' }, answered]
      default:
        return [answered]
    }
  }

  function pickQuestion(id: string) {
    const next = before.find((x) => x.id === id)
    if (!next) return
    onchange({ question: id, op: opsFor(next)[0]!.value, values: [] })
  }
  const setOp = (op: string) => onchange({ ...condition, op, values: op === 'answered' ? [] : (condition.values ?? []) })
  const setValue = (i: number, v: string) => {
    const values = [...(condition.values ?? [])]
    values[i] = v.trim()
    onchange({ ...condition, values })
  }
  function toggle(id: string) {
    const values = condition.values ?? []
    const single = condition.op === 'equals'
    onchange({ ...condition, values: values.includes(id) ? values.filter((v) => v !== id) : single ? [id] : [...values, id] })
  }
</script>

{#if compound}
  <p class="said">{describeCondition(survey, condition)}</p>
{:else if !usable.length}
  <p class="said">Add a question before this one to show it depending on the answer.</p>
{:else}
  <div class="sentence">
    <select class="field" aria-label="Question" value={condition.question ?? ''} onchange={(e) => pickQuestion(e.currentTarget.value)}>
      <option value="" disabled>Choose a question</option>
      {#each usable as x (x.id)}<option value={x.id}>{x.prompt || 'Untitled question'}</option>{/each}
    </select>
    {#if q}
      <select class="field" aria-label="How" value={condition.op ?? ''} onchange={(e) => setOp(e.currentTarget.value)}>
        {#each opsFor(q) as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
      </select>
      {#if condition.op !== 'answered'}
        {#if options}
          <div class="values" role="group" aria-label="Answers">
            {#each options as o (o.id)}
              {@const on = (condition.values ?? []).includes(o.id)}
              <button type="button" class="chip" class:on aria-pressed={on} onclick={() => toggle(o.id)}>{o.label || 'Blank answer'}</button>
            {/each}
          </div>
        {:else if condition.op === 'between'}
          <input class="field num" inputmode="decimal" aria-label="From" value={condition.values?.[0] ?? ''} onchange={(e) => setValue(0, e.currentTarget.value)} />
          <span>and</span>
          <input class="field num" inputmode="decimal" aria-label="To" value={condition.values?.[1] ?? ''} onchange={(e) => setValue(1, e.currentTarget.value)} />
        {:else}
          <input class="field" class:num={q.input.$type !== defs('text')} aria-label="Answer" value={condition.values?.[0] ?? ''} onchange={(e) => setValue(0, e.currentTarget.value)} />
        {/if}
      {/if}
    {/if}
  </div>
{/if}

<style>
  .sentence { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  .sentence > select { width: auto; max-width: 100%; }
  .num { width: 6rem; }
  .said { margin: 0; font-size: 14px; color: var(--c-text-secondary, #555); }
  .values { display: flex; flex-wrap: wrap; gap: 0.375rem; }
  .chip {
    padding: 0.25rem 0.625rem;
    border: 1px solid var(--c-surface-border, #ddd);
    border-radius: 9999px;
    background: none;
    color: var(--c-text-secondary, #555);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }
  .chip.on { border-color: var(--c-text-primary, #111); background: var(--c-text-primary, #111); color: var(--c-surface, #fff); }
  .field {
    padding: 0.375rem 0.625rem;
    border: 1px solid var(--c-input-border, #ccc);
    border-radius: 0.5rem;
    background: var(--c-field-bg, #fff);
    color: var(--c-text-primary, #111);
    font: inherit;
    font-size: 14px;
  }
  .field:focus { outline: none; border-color: var(--c-brand-text, #2563eb); }
</style>
