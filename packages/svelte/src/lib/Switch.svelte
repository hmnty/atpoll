<!-- An on/off switch with its label: a checkbox with the switch role, drawn as a track. -->
<script lang="ts">
  type Props = { checked: boolean; label: string; disabled?: boolean; onchange?: (checked: boolean) => void }
  let { checked = $bindable(false), label, disabled = false, onchange }: Props = $props()
</script>

<label class="switch">
  <input type="checkbox" role="switch" bind:checked {disabled} onchange={() => onchange?.(checked)} />
  <span class="track" aria-hidden="true"><span class="knob"></span></span>
  {label}
</label>

<style>
  .switch {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    color: var(--c-text-primary, #111);
    font-size: 0.9375rem;
    cursor: pointer;
  }
  .switch input {
    position: absolute;
    opacity: 0;
    width: 1px;
    height: 1px;
  }
  .track {
    position: relative;
    flex-shrink: 0;
    width: 2.75rem;
    height: 1.5rem;
    border-radius: 9999px;
    background: var(--c-surface-border, #d4d4d8);
    transition: background-color 0.15s;
  }
  .knob {
    position: absolute;
    top: 0.125rem;
    left: 0.125rem;
    width: 1.25rem;
    height: 1.25rem;
    border-radius: 9999px;
    background: var(--c-toggle-on-contrast, #fff);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
    transition: transform 0.15s;
  }
  .switch input:checked + .track {
    background: var(--c-toggle-on, #22c55e);
  }
  .switch input:checked + .track .knob {
    transform: translateX(1.25rem);
  }
  .switch input:focus-visible + .track {
    outline: 2px solid var(--c-brand-text, #2563eb);
    outline-offset: 2px;
  }
</style>
