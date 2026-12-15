<script lang="ts">
  import { page } from '$app/state'
  let { data, form } = $props()
  const when = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '')
</script>

<svelte:head><title>atpoll console</title></svelte:head>

<main>
  {#if !data.viewer}
    <h1>Sign in</h1>
    <form method="POST" action="?/signin" class="card signin">
      <input class="field" name="handle" placeholder="you.bsky.social" autocomplete="username" value={form?.handle ?? ''} />
      <button class="btn">Sign in</button>
      {#if form?.error}<p class="error">{form.error}</p>{:else if page.url.searchParams.get('signin') === 'failed'}<p class="error">Sign-in didn’t finish. Try again.</p>{/if}
      <p class="muted">The console asks to write polls, answers and the files people attach to your account, nothing else.</p>
    </form>
  {:else}
    <div class="top">
      <h1>Your polls</h1>
      <div class="links">
        <a class="btn ghost" href="/audiences">Audiences</a>
        <a class="btn" href="/new">New poll</a>
      </div>
    </div>
    {#if data.polls.length}
      <ul class="polls">
        {#each data.polls as p (p.uri)}
          {@const [, , did, , rkey] = p.uri.split('/')}
          <li>
            <a class="card" href="/p/{did}/{rkey}">
              <span class="q">{p.record.title}</span>
              <span class="muted">
                {p.state === 'closed' ? 'Ended' : p.state === 'scheduled' ? 'Not open yet' : 'Open'}
                · {p.results?.total ?? 0} {p.results?.total === 1 ? 'vote' : 'votes'}
                · {when(p.record.createdAt)}
              </span>
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="muted">No polls yet.</p>
    {/if}
  {/if}
</main>

<style>
  .signin { display: grid; gap: 0.75rem; }
  .signin .btn { justify-self: start; }
  .top { display: flex; align-items: center; justify-content: space-between; }
  .links { display: flex; gap: 0.5rem; }
  .polls { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .polls a { display: grid; gap: 0.25rem; color: inherit; text-decoration: none; }
  .polls a:hover { border-color: var(--c-text-muted); }
  .q { font-weight: 500; }
</style>
