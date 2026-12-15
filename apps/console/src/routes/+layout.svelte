<script lang="ts">
  import '../app.css'
  let { data, children } = $props()
</script>

<header>
  <a href="/" class="name">atpoll console</a>
  {#if data.viewer}
    <form method="POST" action="/?/signout">
      <span class="muted">@{data.viewer.handle}</span>
      <button class="link">Sign out</button>
    </form>
  {/if}
</header>

{@render children()}

<style>
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    max-width: 40rem;
    margin: 0 auto;
    padding: 1rem;
  }
  .name { color: var(--c-text-primary); font-weight: 600; }
  form { display: flex; align-items: center; gap: 0.75rem; }
  .link { border: 0; background: none; color: var(--c-brand-text); font: inherit; font-size: 0.875rem; cursor: pointer; padding: 0; }
</style>
