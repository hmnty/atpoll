import type { Person } from '@atpoll/svelte'

/** Bluesky's public typeahead: anyone on the network, by handle or name. */
export async function suggest(q: string): Promise<Person[]> {
  const res = await fetch(`https://public.api.bsky.app/xrpc/app.bsky.actor.searchActorsTypeahead?q=${encodeURIComponent(q)}&limit=8`)
  if (!res.ok) return []
  const { actors } = (await res.json()) as { actors: { did: string; handle: string; displayName?: string; avatar?: string }[] }
  return actors.map((a) => ({ did: a.did, handle: a.handle, ...(a.displayName ? { displayName: a.displayName } : {}), ...(a.avatar ? { avatar: a.avatar } : {}) }))
}
