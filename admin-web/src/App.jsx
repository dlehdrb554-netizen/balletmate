import { useCallback, useEffect, useState } from 'react';
import Admin from './Admin.jsx';

const plain = (t, go, b) => (
  <div className="bm" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px', padding: '24px', textAlign: 'center', fontFamily: "'Pretendard Variable', Pretendard, sans-serif" }}>
    <p>{t}</p>{go && <button className="b p" onClick={go}>{b}</button>}
  </div>
);

export function Try({ be }) { const [v, set] = useState('time'); return <Admin key={v} be={be} user={{}} studio="s1" studios={[{ id: 's1', n: '온화발레 (예시)' }]} sample={be.sample()} view={v} onOpen={() => set('time')} onOut={() => set('login')} onLogin={() => set('time')} />; }

// 로그인 → 연결된 학원 찾기 → 불러오기. 연결된 학원이 없으면 가입 화면을 보여 준다
export default function App({ be }) {
  const [z, set] = useState({ on: 'load' });
  const open = useCallback(async (id) => {
    set((x) => ({ ...x, on: 'load' }));
    try {
      const user = await be.user(); if (!user) return set({ on: 'out' });
      const studios = (await be.rpc('web_my_studios')).map((x) => ({ id: x.id, n: x.name })), last = id || localStorage.studio, pick = studios.find((x) => x.id === last) || studios[0];
      if (!pick) return set({ on: 'join', user });
      const data = await be.rpc('web_load', { p_studio: pick.id }); localStorage.studio = pick.id; sessionStorage.removeItem('join'); set({ on: 'in', user, studios, studio: pick.id, data, n: Date.now() });
    } catch (e) { set({ on: 'err' }); }
  }, [be]);
  useEffect(() => { open(); }, [open]);
  if (z.on === 'load') return plain('불러오는 중입니다.');
  if (z.on === 'err') return plain('불러오지 못했습니다. 인터넷 연결을 확인해 주세요.', () => open(), '다시 시도하기');
  let j = {}; try { j = JSON.parse(sessionStorage.join || '{}'); } catch (e) { /* 지난 가입 정보가 없으면 처음부터 */ }
  const view = z.on === 'in' ? 'time' : z.on === 'out' ? 'login' : 'join';
  return <Admin key={z.on + (z.n || '')} be={be} user={z.user} studios={z.studios} studio={z.studio} data={z.data} view={view} {...(z.on === 'join' ? { ...j, step: j.step || 0 } : {})}
    onOpen={(id) => open(id)} onLost={() => open()} onOut={async () => { await be.signOut(); localStorage.removeItem('studio'); sessionStorage.removeItem('join'); set({ on: 'out' }); }}
    onLogin={async (o) => { if (o) sessionStorage.join = JSON.stringify(o); else sessionStorage.removeItem('join'); try { await be.signIn(); } catch (e) { set({ on: 'err' }); } }} />;
}
