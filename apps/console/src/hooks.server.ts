import type { Handle, ServerInit } from '@sveltejs/kit'
import { ready } from '$lib/server/db.js'
import { followNetwork } from '$lib/server/jetstream.js'
import { logins } from '$lib/server/oauth.js'

export const init: ServerInit = async () => {
  await ready
  followNetwork()
}

export const handle: Handle = async ({ event, resolve }) => {
  const key = event.cookies.get('login')
  event.locals.viewer = key ? ((await logins.get(key)) ?? null) : null
  return resolve(event)
}
