<!--
  A link to a poll the viewer can't see: a lock and one short line, in place of
  a link card. The host app picks the line ("This poll is for invited people",
  "This poll is for the group's members").
-->
<script lang="ts">
  type Props = { message?: string }
  let { message = 'This poll is for invited people' }: Props = $props()
</script>

<div class="atpoll-locked" role="note">
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
    <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
  </svg>
  <span>{message}</span>
</div>

<style>
  .atpoll-locked {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-top: 0.75rem;
    padding: 0.75rem 0.875rem;
    border: 1px solid var(--c-surface-border, #ddd);
    border-radius: 12px;
    color: var(--c-text-secondary, #555);
    font-size: 14px;
  }
  svg {
    flex-shrink: 0;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.75;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
