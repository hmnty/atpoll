/**
 * People on the network, from the public Bluesky AppView: profiles for DIDs,
 * 25 to a request, and the members of a Bluesky list. Unknown ones are left out.
 */
import type { Person } from '@atpoll/svelte'

type Profile = { did: string; handle: string; displayName?: string; avatar?: string }
const API = 'https://public.api.bsky.app/xrpc'

export const person = (p: Profile): Person => ({
  did: p.did,
  handle: p.handle,
  ...(p.displayName ? { displayName: p.displayName } : {}),
  ...(p.avatar ? { avatar: p.avatar } : {}),
})

export async function profiles(dids: string[]): Promise<Map<string, Person>> {
  const unique = [...new Set(dids)]
  const chunks = Array.from({ length: Math.ceil(unique.length / 25) }, (_, i) => unique.slice(i * 25, i * 25 + 25))
  const found = await Promise.all(
    chunks.map(async (chunk) => {
      const q = new URLSearchParams()
      for (const did of chunk) q.append('actors', did)
      const res = await fetch(`${API}/app.bsky.actor.getProfiles?${q}`).catch(() => undefined)
      if (!res?.ok) return []
      return ((await res.json()) as { profiles: Profile[] }).profiles
    }),
  )
  return new Map(found.flat().map((p) => [p.did, person(p)]))
}

/**
 * Everyone on a Bluesky list, from its link (bsky.app/profile/…/lists/…) or
 * its at:// URI, up to `max`. Undefined when it isn't a list we can read.
 */
export async function listMembers(link: string, max = 1000): Promise<{ name: string; people: Person[] } | undefined> {
  const uri = await listUri(link.trim())
  if (!uri) return undefined
  const people: Person[] = []
  let name = ''
  let cursor: string | undefined
  do {
    const q = new URLSearchParams({ list: uri, limit: '100', ...(cursor ? { cursor } : {}) })
    const res = await fetch(`${API}/app.bsky.graph.getList?${q}`).catch(() => undefined)
    if (!res?.ok) return people.length ? { name, people } : undefined
    const page = (await res.json()) as { list: { name: string }; items: { subject: Profile }[]; cursor?: string }
    name = page.list.name
    people.push(...page.items.map((i) => person(i.subject)))
    cursor = page.cursor
  } while (cursor && people.length < max)
  return { name, people: people.slice(0, max) }
}

async function listUri(link: string): Promise<string | undefined> {
  if (/^at:\/\/[^/]+\/app\.bsky\.graph\.list\/[^/]+$/.test(link)) return link
  const m = link.match(/^https:\/\/bsky\.app\/profile\/([^/]+)\/lists\/([^/?#]+)/)
  if (!m) return undefined
  let [, actor, rkey] = m as unknown as [string, string, string]
  if (!actor.startsWith('did:')) {
    const res = await fetch(`${API}/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(actor)}`).catch(() => undefined)
    if (!res?.ok) return undefined
    actor = ((await res.json()) as { did: string }).did
  }
  return `at://${actor}/app.bsky.graph.list/${rkey}`
}
