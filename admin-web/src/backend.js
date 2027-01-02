// 저장소에 닿는 곳은 여기뿐이다. 실제는 Supabase, 시험용(npm run demo)은 이 컴퓨터 안의 시험용 DB를 쓴다.
const env = import.meta.env;

export async function connect() {
  if (env.MODE === 'try') { // 눌러 보는 체험판. 아무것도 저장하거나 보내지 않는다
    const { sample } = await import('./sample.js'); return { media: '', students: true, sample, rpc: async (name) => name.startsWith('web_invite') ? 'HR7K2M' : name === 'web_find_studios' ? [] : null, upload: async (path, blob) => URL.createObjectURL(blob), signOut: async () => {}, signIn: async () => {} };
  }
  if (env.MODE === 'demo') {
    const go = async (path, init) => { const r = await fetch('/__demo/' + path, { ...init, headers: { 'x-user': localStorage.demo || '', ...(init || {}).headers } }), j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.message), { code: j.code }); return j.r; };
    return { media: location.origin + '/__demo/file/', students: true, demo: true, user: async () => localStorage.demo ? { id: localStorage.demo } : null, signIn: async (who) => { localStorage.demo = typeof who === 'string' ? who : 'own'; location.reload(); }, signOut: async () => { localStorage.removeItem('demo'); },
      rpc: (name, args) => go('rpc/' + name, { method: 'POST', body: JSON.stringify(args || {}) }), upload: (path, blob) => go('file/' + path, { method: 'POST', body: blob }) };
  }
  const url = env.VITE_SUPABASE_URL, key = env.VITE_SUPABASE_KEY; if (!url || !key) return null;
  const { createClient } = await import('@supabase/supabase-js'), sb = createClient(url, key), bucket = sb.storage.from('studio-public-materials');
  const ok = ({ data, error, status }) => { if (error) throw Object.assign(new Error(error.message), { code: status === 0 || !error.code ? undefined : error.code }); return data; };
  return {
    media: url.replace(/\/$/, '') + '/storage/v1/object/public/studio-public-materials/', students: env.VITE_STUDENTS === '1',
    user: async () => { const { data } = await sb.auth.getSession(); return data.session && data.session.user; },
    signIn: async () => { const { error } = await sb.auth.signInWithOAuth({ provider: 'kakao', options: { redirectTo: location.origin } }); if (error) throw error; },
    signOut: async () => { await sb.auth.signOut({ scope: 'local' }); }, // 앱 로그인은 그대로 둔다
    rpc: async (name, args) => ok(await sb.rpc(name, args)),
    upload: async (path, blob) => { const { error } = await bucket.upload(path, blob, { contentType: 'image/jpeg' }); if (error) throw error; }
  };
}
