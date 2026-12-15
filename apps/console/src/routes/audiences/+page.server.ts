import { fail, redirect } from '@sveltejs/kit'
import { EngineError } from '@atpoll/engine'
import { engine } from '$lib/server/db.js'
import type { Actions, PageServerLoad } from './$types'

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.viewer) redirect(303, '/')
  const audiences = await engine.listAudiences(locals.viewer.did)
  return { audiences: audiences.map((a) => ({ id: a.id, name: a.name, size: a.members.length })).sort((a, b) => a.name.localeCompare(b.name)) }
}

export const actions: Actions = {
  create: async ({ request, locals }) => {
    if (!locals.viewer) redirect(303, '/')
    const name = String((await request.formData()).get('name') ?? '')
    let id: string
    try {
      id = (await engine.saveAudience(locals.viewer.did, { name })).id
    } catch (e) {
      if (e instanceof EngineError) return fail(400, { error: e.message, name })
      throw e
    }
    redirect(303, `/audiences/${id}`)
  },
}
