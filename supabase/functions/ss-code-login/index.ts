// Smart Store: join or sign back in with just an invite code (no email or password).
//
// First time a code is used here, this makes a hidden account for that person, adds them to the
// store with the role on the invite (worker or admin), and marks the code as used. Later, the same
// code signs the same person back in (on any phone) until the owner/admin removes them.
//
// The password is a secret derived on the server, so the code alone can't be tried against the
// normal sign-in. The email uses the reserved .invalid domain so no mail can ever reach anyone.
// The function does its own checks, so it is deployed with verify_jwt = false.
import { createClient } from 'npm:@supabase/supabase-js@2'

const url = Deno.env.get('SUPABASE_URL')!
const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } })

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const fail = (message: string, status = 400) => reply({ error: message }, status)

async function passwordFor(code: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(service), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`ss-code-login:${code}`))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return fail('Use POST', 405)

  let code = ''
  try {
    code = String((await req.json()).code ?? '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
  } catch {
    return fail('Type the 6-character code.')
  }
  if (code.length !== 6) return fail('Type the 6-character code.')

  const { data: inv, error: invErr } = await admin
    .from('ss_invites')
    .select('id, store_id, name, role, used_by, revoked, code_login_user')
    .eq('code', code)
    .maybeSingle()
  if (invErr) return fail('Something went wrong. Please try again.', 500)
  if (!inv || inv.revoked) return fail('That code is not valid. Ask the owner for a new one.', 404)

  const email = `code-${code.toLowerCase()}@join.smartstore.invalid`
  const password = await passwordFor(code)

  // Coming back: the code was already used to join here.
  if (inv.used_by) {
    if (inv.used_by !== inv.code_login_user) {
      return fail('This code was already used by someone who signed up with an email. Sign in with that email instead.', 409)
    }
    const { data: m } = await admin
      .from('ss_members')
      .select('active')
      .eq('store_id', inv.store_id)
      .eq('user_id', inv.used_by)
      .maybeSingle()
    if (!m?.active) return fail('You were removed from this store. Ask the owner for a new code.', 403)
    return reply({ email, password })
  }

  // First time: make the hidden account, add them to the store, use up the code.
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name: inv.name, joined_with: 'invite-code' },
  })
  if (createErr || !created.user) return fail(createErr?.message ?? 'Could not join. Please try again.', 500)
  const uid = created.user.id

  const { data: claimed } = await admin
    .from('ss_invites')
    .update({ used_by: uid, used_at: new Date().toISOString(), code_login_user: uid })
    .eq('id', inv.id)
    .is('used_by', null)
    .select('id')
  if (!claimed?.length) {
    await admin.auth.admin.deleteUser(uid)
    return fail('That code was just used. Ask the owner for a new one.', 409)
  }

  const { error: memberErr } = await admin
    .from('ss_members')
    .insert({ store_id: inv.store_id, user_id: uid, name: inv.name, role: inv.role })
  if (memberErr) return fail('Could not add you to the store. Please try again.', 500)

  return reply({ email, password })
})
