// Publishes lexicons/space/atpoll/*.json as com.atproto.lexicon.schema
// records in the atpoll.space account, so the network can resolve them.
// The maintainer runs it; it reads the account from the environment:
//
//   ATPOLL_DID, ATPOLL_PDS, and for --yes ATPOLL_PASSWORD (an app password
//   is best: it can't change the account itself)
//
// Without --yes it only checks and lists what it would publish.
// Once published, a lexicon changes additively only (see AGENTS.md).

import { readdirSync, readFileSync } from 'node:fs'
import { Resolver, resolveTxt } from 'node:dns/promises'

const { ATPOLL_DID: did, ATPOLL_PASSWORD: password, ATPOLL_PDS: pds } = process.env
const go = process.argv.includes('--yes')
const fail = (msg) => {
  console.error(`✗ ${msg}`)
  process.exit(1)
}
if (!did || !pds) fail('Set ATPOLL_DID and ATPOLL_PDS.')
if (go && !password) fail('Set ATPOLL_PASSWORD to publish.')

const dir = new URL('../lexicons/space/atpoll/', import.meta.url)
const docs = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')))

// The network finds space.atpoll.* through _lexicon.atpoll.space.
// The system's resolver first; public ones if it fails, as it can on some networks.
const publicDns = new Resolver()
publicDns.setServers(['1.1.1.1', '8.8.8.8'])
const records = await resolveTxt('_lexicon.atpoll.space')
  .catch(() => publicDns.resolveTxt('_lexicon.atpoll.space'))
  .catch((e) => fail(`Couldn't look up _lexicon.atpoll.space: ${e.code ?? e.message}`))
const txt = records.map((r) => r.join(''))
if (!txt.includes(`did=${did}`)) fail(`_lexicon.atpoll.space should say did=${did}; it says ${JSON.stringify(txt)}.`)
console.log(`✓ _lexicon.atpoll.space → ${did}`)

for (const doc of docs) {
  if (!doc.id?.startsWith('space.atpoll.')) fail(`${doc.id} isn't under space.atpoll.`)
}
console.log(`${go ? 'Publishing' : 'Would publish'} ${docs.length}: ${docs.map((d) => d.id).join(', ')}`)
if (!go) {
  console.log('Dry run. Add --yes to publish.')
  process.exit(0)
}

const xrpc = async (method, body, token) => {
  const res = await fetch(`${pds}/xrpc/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) fail(`${method}: ${res.status} ${json.error ?? ''} ${json.message ?? ''}`)
  return json
}

const session = await xrpc('com.atproto.server.createSession', { identifier: did, password })
if (session.did !== did) fail(`signed in as ${session.did}, not ${did}`)
for (const doc of docs) {
  const { uri, cid } = await xrpc(
    'com.atproto.repo.putRecord',
    { repo: did, collection: 'com.atproto.lexicon.schema', rkey: doc.id, record: { $type: 'com.atproto.lexicon.schema', ...doc } },
    session.accessJwt,
  )
  console.log(`✓ ${doc.id}  ${uri}  ${cid}`)
}
console.log('Done.')
