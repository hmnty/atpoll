import { fail, redirect } from '@sveltejs/kit'
import { engine, store } from '$lib/server/db.js'
import { logins, oauth, SCOPE } from '$lib/server/oauth.js'
import type { Actions, PageServerLoad } from './$types'

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.viewer) return { polls: [] }
  const mine = await store.listSurveysBy(locals.viewer.did)
  return { polls: await engine.getSurveys(mine.map((s) => s.uri), locals.viewer.did) }
}

export const actions: Actions = {
  signin: async ({ request }) => {
    const handle = String((await request.formData()).get('handle') ?? '').trim().replace(/^@/, '')
    if (!handle) return fail(400, { error: 'Enter your handle.', handle })
    let url: URL
    try {
      url = await oauth.authorize(handle, { scope: SCOPE })
    } catch {
      return fail(400, { error: 'We couldn’t find that handle.', handle })
    }
    redirect(303, url.toString())
  },
  signout: async ({ cookies, locals }) => {
    const key = cookies.get('login')
    if (key) await logins.del(key)
    if (locals.viewer) await oauth.revoke(locals.viewer.did).catch(() => {})
    cookies.delete('login', { path: '/' })
    redirect(303, '/')
  },
}
