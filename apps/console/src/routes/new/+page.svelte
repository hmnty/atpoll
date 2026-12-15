<script lang="ts">
  import { goto } from '$app/navigation'
  import { NSID, type SimplePollInput, type Survey } from '@atpoll/lexicons'
  import { type Person, Pills, PollEditor, SurveyBuilder } from '@atpoll/svelte'
  import { mediaFrom, post, upload } from '$lib/api.js'
  import { suggest } from '$lib/suggest.js'

  let { data } = $props()
  let kind = $state<'poll' | 'survey'>('poll')
  let input = $state<SimplePollInput>()
  let survey = $state<Survey>({ $type: NSID.survey, kind: 'survey', title: '', pages: [{ id: 'p1', items: [] }], createdAt: '' })
  let people = $state<Person[]>([])
  let chosenAudiences = $state<string[]>([])
  let problem = $state<string | null>(null)
  let busy = $state(false)
  let error = $state('')
  const mediaSrc = $derived(mediaFrom(data.viewer?.did ?? ''))

  const chosen = () => ({ dids: people.map((p) => p.did), audiences: chosenAudiences })

  async function send() {
    if (problem || busy) return
    busy = true
    error = ''
    try {
      const { path } =
        kind === 'poll'
          ? await post<{ path: string }>('/api/polls', { input, ...chosen() }, 'We couldn’t post the poll.')
          : await post<{ path: string }>('/api/surveys', { survey: $state.snapshot(survey), ...chosen() }, 'We couldn’t post the survey.')
      await goto(path)
    } catch (e) {
      error = (e as Error).message
    } finally {
      busy = false
    }
  }
</script>

<svelte:head><title>New {kind} · atpoll console</title></svelte:head>

<main>
  <h1>New {kind}</h1>
  <Pills options={[{ value: 'poll', label: 'Poll' }, { value: 'survey', label: 'Survey' }]} label="Make a" bind:value={kind} />
  <p class="muted lead">{kind === 'poll' ? 'One question, answered in a tap.' : 'Pages of questions of any kind, with logic.'}</p>
  {#if kind === 'poll'}
    <div class="card"><PollEditor bind:input bind:people bind:chosenAudiences bind:problem {suggest} audiences={data.audiences} /></div>
  {:else}
    <SurveyBuilder bind:survey bind:problem bind:people bind:chosenAudiences {suggest} audiences={data.audiences} onupload={upload} {mediaSrc} />
  {/if}
  <div class="actions">
    <a class="btn ghost" href="/">Cancel</a>
    <button class="btn" disabled={!!problem || busy} onclick={send}>{busy ? 'Posting…' : `Post ${kind}`}</button>
  </div>
  {#if error}<p class="error">{error}</p>{:else if problem}<p class="muted">{problem}</p>{/if}
</main>

<style>
  .lead { margin: 0.5rem 0 1rem; }
  .actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 1rem; }
  p:not(.lead) { text-align: right; }
</style>
