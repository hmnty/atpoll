<script lang="ts">
  let { data, form } = $props()
</script>

<svelte:head><title>Audiences · atpoll console</title></svelte:head>

<main>
  <a href="/" class="muted">← Your polls</a>
  <h1>Audiences</h1>
  <p class="muted">Saved sets of people, to choose in one go when a poll is for chosen people.</p>

  <form method="POST" action="?/create" class="new">
    <input class="field" name="name" placeholder="Name a new audience" value={form?.name ?? ''} aria-label="Audience name" />
    <button class="btn">Create</button>
  </form>
  {#if form?.error}<p class="error">{form.error}</p>{/if}

  {#if data.audiences.length}
    <ul class="list">
      {#each data.audiences as a (a.id)}
        <li>
          <a class="card" href="/audiences/{a.id}">
            <span class="name">{a.name}</span>
            <span class="muted">{a.size} {a.size === 1 ? 'person' : 'people'}</span>
          </a>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="muted">No audiences yet.</p>
  {/if}
</main>

<style>
  .new { display: flex; gap: 0.5rem; margin: 1rem 0; }
  .list { list-style: none; margin: 1rem 0 0; padding: 0; display: grid; gap: 0.5rem; }
  .list a { display: flex; justify-content: space-between; align-items: baseline; color: inherit; text-decoration: none; }
  .list a:hover { border-color: var(--c-text-muted); }
  .name { font-weight: 500; }
</style>
