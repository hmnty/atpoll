<script lang="ts">
  import { onMount } from 'svelte'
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

  // A poll for chosen people needs a private ballot, which Bluesky asks about once.
  const DRAFT = 'atpoll-new-draft'
  let asking = $state(false)
  let restored = $state(0)
  const forChosen = () => (kind === 'poll' ? input?.access : survey.settings?.access) === 'invite'

  function allowBallots() {
    sessionStorage.setItem(DRAFT, JSON.stringify($state.snapshot({ kind, input, survey, people, chosenAudiences })))
    location.href = '/oauth/ballots?return=/new'
  }

  onMount(() => {
    const saved = sessionStorage.getItem(DRAFT)
    if (!saved) return
    sessionStorage.removeItem(DRAFT)
    ;({ kind, input, survey, people, chosenAudiences } = JSON.parse(saved))
    restored++
  })

  async function send() {
    if (problem || busy) return
    if (forChosen() && !data.ballots) {
      asking = true
      return
    }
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
  {#key restored}
    {#if kind === 'poll'}
      <div class="card"><PollEditor bind:input bind:people bind:chosenAudiences bind:problem {suggest} audiences={data.audiences} /></div>
    {:else}
      <SurveyBuilder bind:survey bind:problem bind:people bind:chosenAudiences {suggest} audiences={data.audiences} onupload={upload} {mediaSrc} />
    {/if}
  {/key}
  {#if asking}
    <div class="card ask">
      <p>Answers to a {kind} for chosen people go in a private ballot in your account. Bluesky asks you to allow that once, with a warning, as it does for any app that keeps spaces in your account.</p>
      <div class="actions">
        <button class="btn ghost" onclick={() => (asking = false)}>Not now</button>
        <button class="btn" onclick={allowBallots}>Continue to Bluesky</button>
      </div>
    </div>
  {:else}
    <div class="actions">
      <a class="btn ghost" href="/">Cancel</a>
      <button class="btn" disabled={!!problem || busy} onclick={send}>{busy ? 'Posting…' : `Post ${kind}`}</button>
    </div>
  {/if}
  {#if error}<p class="error">{error}</p>{:else if problem}<p class="muted">{problem}</p>{/if}
</main>

<style>
  .lead { margin: 0.5rem 0 1rem; }
  .actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 1rem; }
  p:not(.lead) { text-align: right; }
  .ask { margin-top: 1rem; }
  .ask p { text-align: left; margin: 0; }
</style>
