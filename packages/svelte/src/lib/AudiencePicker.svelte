<!--
  Choosing saved audiences for a poll: one toggle per audience, with how many
  people it holds. The app passes its owner's audiences and binds `chosen`
  (their IDs).
-->
<script lang="ts">
  import type { AudienceChoice } from './types.js'

  type Props = {
    audiences: AudienceChoice[]
    chosen: string[]
    label?: string
  }
  let { audiences, chosen = $bindable([]), label = 'Audiences' }: Props = $props()

  const on = $derived(new Set(chosen))
  function toggle(id: string) {
    chosen = on.has(id) ? chosen.filter((c) => c !== id) : [...chosen, id]
  }
</script>

{#if audiences.length}
  <div class="audiences" role="group" aria-label={label}>
    {#each audiences as a (a.id)}
      <button type="button" class="chip" class:on={on.has(a.id)} aria-pressed={on.has(a.id)} onclick={() => toggle(a.id)}>
        {a.name}{#if a.size !== undefined}<span class="size">{a.size}</span>{/if}
      </button>
    {/each}
  </div>
{/if}

<style>
  .audiences { display: flex; flex-wrap: wrap; gap: 0.375rem; }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.375rem 0.75rem;
    border: 1px solid var(--c-surface-border, #ddd);
    border-radius: 9999px;
    background: none;
    color: var(--c-text-secondary, #555);
    font: inherit;
    font-size: 14px;
    cursor: pointer;
  }
  .chip:hover { background: var(--c-surface-hover, #f3f3f3); }
  .chip.on {
    border-color: var(--c-text-primary, #111);
    background: var(--c-text-primary, #111);
    color: var(--c-surface, #fff);
  }
  .size { font-size: 12px; opacity: 0.7; font-variant-numeric: tabular-nums; }
</style>
