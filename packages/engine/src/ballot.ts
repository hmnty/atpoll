import { BALLOT_KEY, NSID } from '@atpoll/lexicons'
import { P256Keypair } from '@atproto/crypto'
import { parseCid } from '@atproto/lex-data'
import {
  createSpaceSigHeaders,
  encapsulate,
  formatMacRequest,
  parseSpaceToken,
  RECORD_MAC_PROFILE,
  verifyRecordMac,
} from '@atproto/space'

/** Reads a ballot space as its owner. */
export interface SpaceReader {
  /**
   * The repos in the space's writer set; `removed` for those taken out of it.
   * `writtenAt` is when the authority recorded a writer's latest write.
   */
  listWriters(space: string): Promise<{ repo: string; removed: boolean; writtenAt?: string }[]>
  /** One writer's response in the space, or undefined if they have none. */
  getResponse(space: string, repo: string): Promise<{ cid: string; record: unknown } | undefined>
}

/** Where a DID's repo is hosted, and its key for MACs. */
export type DidInfo = { pds: string; kemKey?: string }

export type HttpSpaceReaderOptions = {
  /**
   * A delegation token for the space, from `com.atproto.space.getDelegationToken`
   * on the PDS of an account the space lets read: the survey's owner, or for a
   * group's survey, the group. The app holds that session.
   */
  delegationToken: (space: string) => Promise<string>
  /** Resolve a DID. Defaults to plc.directory and did:web. */
  resolveDid?: (did: string) => Promise<DidInfo>
  fetch?: typeof fetch
}

type Credential = { token: string; key: P256Keypair; exp: number }

/**
 * A SpaceReader over XRPC. It asks the space authority's PDS for a read credential
 * (`authorizeSpaceSync`), lists writers there, and reads each response from the
 * writer's own PDS, checking the record's MAC.
 *
 * Every request with the credential is signed with the credential's key. Its
 * audience is the PDS's account being asked: the authority for `listWriters`, the
 * writer for `getRecord`.
 */
export function createHttpSpaceReader(opts: HttpSpaceReaderOptions): SpaceReader {
  const doFetch = opts.fetch ?? fetch
  const resolveDid = opts.resolveDid ?? ((did: string) => resolveDidDefault(did, doFetch))
  const credentials = new Map<string, Credential>()

  const authorityOf = (space: string) => {
    const did = space.replace(/^at:space\//, '').split('/')[0]
    if (!did?.startsWith('did:')) throw new Error(`Not a space: ${space}`)
    return did
  }

  async function credential(space: string): Promise<Credential> {
    const cached = credentials.get(space)
    if (cached && cached.exp - 60 > Date.now() / 1000) return cached
    const { pds } = await resolveDid(authorityOf(space))
    const key = await P256Keypair.create()
    const res = await doFetch(new URL('/xrpc/com.atproto.space.authorizeSpaceSync', pds), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ space, credentialKey: key.did(), delegationToken: await opts.delegationToken(space) }),
    })
    const body = (await res.json()) as { credential?: string; error?: string; message?: string }
    if (!res.ok || !body.credential) throw new Error(`authorizeSpaceSync: ${body.error ?? res.status} ${body.message ?? ''}`)
    const exp = Number(parseSpaceToken('credential', body.credential).payload.exp)
    const fresh = { token: body.credential, key, exp }
    credentials.set(space, fresh)
    return fresh
  }

  async function signed(space: string, audience: string) {
    const c = await credential(space)
    const { headers } = await createSpaceSigHeaders({
      authorization: `Atproto-Space-Credential ${c.token}`,
      audience: audience as `did:${string}:${string}`,
      keypair: c.key,
    })
    return headers
  }

  return {
    async listWriters(space) {
      const authority = authorityOf(space)
      const { pds } = await resolveDid(authority)
      const out: { repo: string; removed: boolean; writtenAt?: string }[] = []
      let cursor: string | undefined
      do {
        const url = new URL('/xrpc/com.atproto.space.listWriters', pds)
        url.searchParams.set('space', space)
        url.searchParams.set('limit', '100')
        if (cursor) url.searchParams.set('cursor', cursor)
        const res = await doFetch(url, { headers: await signed(space, authority) })
        const body = (await res.json()) as { repos?: { $type?: string; repo: string; spaceRev?: string }[]; cursor?: string; error?: string }
        if (!res.ok) throw new Error(`listWriters: ${body.error ?? res.status}`)
        const page = body.repos ?? []
        for (const r of page) {
          const removed = Boolean(r.$type?.endsWith('#repoRemoved'))
          const at = r.spaceRev ? tidTime(r.spaceRev) : undefined
          out.push({ repo: r.repo, removed, ...(at && !removed ? { writtenAt: at } : {}) })
        }
        cursor = page.length ? body.cursor : undefined
      } while (cursor)
      return out
    },

    async getResponse(space, repo) {
      const { pds, kemKey } = await resolveDid(repo)
      if (!kemKey) throw new Error(`${repo} has no #atproto_kem key`)
      const enc = await encapsulate(kemKey as `did:key:${string}`)
      const url = new URL('/xrpc/com.atproto.space.getRecord', pds)
      for (const [k, v] of Object.entries({ space, repo, collection: NSID.response, rkey: BALLOT_KEY })) {
        url.searchParams.set(k, v)
      }
      const res = await doFetch(url, {
        headers: { ...(await signed(space, repo)), 'accept-signature': formatMacRequest(RECORD_MAC_PROFILE, enc.keyShare) },
      })
      const body = (await res.json()) as { uri?: string; cid?: string; value?: unknown; error?: string }
      if (body.error === 'RecordNotFound') return undefined
      if (!res.ok || !body.uri || !body.cid) throw new Error(`getRecord: ${body.error ?? res.status}`)
      // Throws if the record isn't the one the writer's PDS vouches for.
      verifyRecordMac(body.uri as never, parseCid(body.cid, { flavor: 'cbor' }), { ...enc, headers: res.headers })
      return { cid: body.cid, record: body.value }
    },
  }
}

async function resolveDidDefault(did: string, doFetch: typeof fetch): Promise<DidInfo> {
  const url = did.startsWith('did:plc:')
    ? `https://plc.directory/${did}`
    : did.startsWith('did:web:')
      ? `https://${decodeURIComponent(did.slice('did:web:'.length))}/.well-known/did.json`
      : undefined
  if (!url) throw new Error(`Can't resolve ${did}`)
  const doc = (await (await doFetch(url)).json()) as {
    service?: { id: string; serviceEndpoint: string }[]
    verificationMethod?: { id: string; publicKeyMultibase?: string }[]
  }
  const pds = doc.service?.find((s) => s.id.endsWith('#atproto_pds'))?.serviceEndpoint
  if (!pds) throw new Error(`${did} has no PDS`)
  const kem = doc.verificationMethod?.find((v) => v.id.endsWith('#atproto_kem'))?.publicKeyMultibase
  return { pds, ...(kem ? { kemKey: `did:key:${kem}` } : {}) }
}

const TID_CHARS = '234567abcdefghijklmnopqrstuvwxyz'

/** The time in a TID (a record or space revision), or undefined if it isn't one. */
export function tidTime(tid: string): string | undefined {
  if (!/^[234567abcdefghij][234567abcdefghijklmnopqrstuvwxyz]{12}$/.test(tid)) return undefined
  let n = 0n
  for (const c of tid) n = n * 32n + BigInt(TID_CHARS.indexOf(c))
  return new Date(Number(n >> 10n) / 1000).toISOString()
}
