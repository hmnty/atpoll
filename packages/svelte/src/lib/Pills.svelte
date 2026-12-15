<!--
  One choice from a few, as a row of pills: the selected one filled with the
  text colour, the rest plain. For three or four short options; a longer list
  wants a menu.
-->
<script lang="ts" generics="T extends string">
  type Props = {
    options: { value: T; label: string }[]
    value: T
    /** What the row chooses, for screen readers ("Who can vote"). */
    label: string
    onchange?: (value: T) => void
  }
  let { options, value = $bindable(), label, onchange }: Props = $props()

  function pick(v: T) {
    value = v
    onchange?.(v)
  }

  // Arrow keys move along the row, as in any radio group.
  function onkeydown(e: KeyboardEvent) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const at = options.findIndex((o) => o.value === value)
    const next = options[(at + step + options.length) % options.length]
    if (!next) return
    pick(next.value)
    ;(e.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-value="${CSS.escape(next.value)}"]`)?.focus()
  }
</script>

<div class="pills" role="radiogroup" aria-label={label} tabindex="-1" {onkeydown}>
  {#each options as o (o.value)}
    <button
      type="button"
      role="radio"
      class="pill"
      class:on={o.value === value}
      aria-checked={o.value === value}
      tabindex={o.value === value ? 0 : -1}
      data-value={o.value}
      onclick={() => pick(o.value)}
    >
      {o.label}
    </button>
  {/each}
</div>

<style>
  .pills {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
  }
  .pill {
    padding: 0.375rem 0.875rem;
    border: 0;
    border-radius: 9999px;
    background: transparent;
    color: var(--c-text-muted, #6b6b73);
    font: inherit;
    font-size: 0.9375rem;
    font-weight: 500;
    cursor: pointer;
    transition: color 0.15s, background-color 0.15s;
  }
  .pill:hover {
    color: var(--c-text-secondary, #3f3f46);
  }
  .pill.on {
    background: var(--c-text-primary, #111);
    color: var(--c-surface, #fff);
  }
  .pill:focus-visible {
    outline: 2px solid var(--c-brand-text, #2563eb);
    outline-offset: 2px;
  }
</style>
