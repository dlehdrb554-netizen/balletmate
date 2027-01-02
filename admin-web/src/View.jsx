import { Fragment } from 'react';

// 정기 수강권을 지급할 때 매주 들을 수업을 고르는 칸
const Chips = ({ L }) => L.length > 0 && (
  <span style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
    {L.map((x, i) => (
      <span key={i} className="chip" style={{ display: 'inline-flex', alignItems: 'center', background: '#7A3FE0', color: '#FFFFFF', fontSize: '14px', padding: x.del ? '0 0 0 10px' : '4px 10px', whiteSpace: 'normal' }}>{x.t}
        {x.del && <button type="button" aria-label={x.t + ' 빼기'} title="빼기" onClick={x.del} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '34px', height: '34px', padding: '0', border: '0', background: 'none', color: '#FFFFFF', cursor: 'pointer' }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5" /></svg></button>}
      </span>
    ))}
  </span>
);
function Slots({ v }) {
  if (!v.slOn) return null;
  return (
    <div className="f" style={{ gap: '8px' }}>
      <span style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}><span>{v.slT}</span><span style={{ fontWeight: '400', color: '#66636E' }}>{v.slM}</span></span>
      {v.slNone && <p style={{ fontWeight: '400', color: '#66636E' }}>고를 수 있는 수업이 없습니다. 시간표에 수업을 등록하면 나중에 정할 수 있습니다.</p>}
      {v.slPick && <Chips L={v.slPick} />}
      {v.slDays.length > 0 && <div className="sg" role="group" aria-label="요일" style={{ display: 'flex' }}>{v.slDays.map((d, i) => <button key={i} type="button" style={{ flex: '1 1 0', minWidth: '0', padding: '0' }} aria-label={d.l} aria-pressed={d.on} onClick={d.go}>{d.t}</button>)}</div>}
      <Picks L={v.slList} l="매주 들을 수업" />
    </div>
  );
}
function Picks({ L, l }) {
  return (
    <div role="group" aria-label={l} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {L.map((x, i) => (
        <button key={i} type="button" role="checkbox" aria-checked={x.on} disabled={!!x.no} onClick={x.go} style={{ display: 'flex', alignItems: 'center', gap: '12px', minHeight: '52px', padding: '8px 12px', border: '1px solid ' + (x.on ? '#7A3FE0' : '#DAD8E0'), borderRadius: '9px', background: x.bg, color: '#201E26', fontFamily: 'inherit', fontSize: '15px', textAlign: 'left', cursor: x.no ? 'default' : 'pointer', opacity: x.no ? 0.5 : 1 }}>
          <span aria-hidden="true" style={{ width: '22px', height: '22px', lineHeight: '20px', flex: 'none', borderRadius: '6px', border: '1px solid ' + (x.on ? '#7A3FE0' : '#A7A3B0'), background: x.on ? '#7A3FE0' : '#FFFFFF', color: '#FFFFFF', fontSize: '14px', fontWeight: '700', textAlign: 'center' }}>{x.on ? '✓' : ''}</span>
          <span style={{ flex: '1 1 0', minWidth: '0' }}><strong style={{ display: 'block' }}>{x.t}</strong><span style={{ display: 'block', fontSize: '14px', fontWeight: '400', color: x.fc || x.co }}>{x.h}</span></span>
        </button>
      ))}
    </div>
  );
}
const Sel = ({ l, v, set, opts, no }) => <label className="f" style={{ flex: '1 1 260px', minWidth: '0' }}><select aria-label={l} value={v} onChange={set}><option value="">{no || '이동할 수업 선택하기'}</option>{opts.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}</select></label>;
const gray = { fontSize: '14px', color: '#66636E' }, row = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' };
const Box = ({ on }) => <span className="bx" aria-hidden="true" style={{ background: on ? '#7A3FE0' : '#FFFFFF', borderColor: on ? '#7A3FE0' : '#B9B5C4' }}>{on && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5.5 12.5L10 17L18.5 7.5" /></svg>}</span>;
function Find({ l, v, set }) { // 돋보기가 있는 검색 칸
  return (
    <div style={{ position: 'relative' }}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#7A3FE0" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" style={{ position: 'absolute', left: '18px', top: '50%', marginTop: '-11px', pointerEvents: 'none' }}><circle cx="11" cy="11" r="6.5" /><path d="M16 16L20.5 20.5" /></svg>
      <input type="search" aria-label={l} placeholder={l} value={v} onChange={set} style={{ width: '100%', minHeight: '52px', padding: '12px 18px 12px 50px', border: '1px solid #CBC8D3', borderRadius: '999px', background: '#FFFFFF', fontSize: '16px' }} />
    </div>
  );
}
function Roster({ v }) { // 하루 수업의 수강생 전체
  return (
    <>
      {!v.rsFull && <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <Find l="이름으로 검색하기" v={v.rsQ} set={v.rsSetQ} />
        {v.rsFind.length > 0 && <div className="rl">{v.rsFind.map((x, i) => <button key={i} onClick={x.go}><strong>{x.t}</strong><span style={gray}>{x.h}</span><span style={{ marginLeft: 'auto', color: '#6530C4', fontWeight: '700' }}>추가하기</span></button>)}</div>}
      </div>}
      <div>
        {!v.rsNone && <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><button role="checkbox" aria-checked={v.rsAllX} onClick={v.rsAll} style={{ display: 'flex', alignItems: 'center', gap: '12px', minHeight: '44px', padding: '0 15px', border: '0', background: 'none', fontWeight: '700' }}><Box on={v.rsAllX === 'true'} />{v.rsN}</button>{v.rsSome && <button onClick={v.rsClr} style={{ minHeight: '44px', padding: '0 15px', border: '0', background: 'none', color: '#66636E', fontSize: '14px', fontWeight: '700' }}>해제하기</button>}</div>}
        {v.rsNone ? <p style={{ padding: '24px 0', borderTop: '1px solid #E5E4E9', textAlign: 'center', color: '#66636E' }}>수강생이 없습니다.</p> : <div className="rl" role="group" aria-label="수강생">{v.rsList.map((x, i) => <div key={i} className="rw" style={{ background: x.bg }}><button role="checkbox" aria-checked={x.on} onClick={x.go}><Box on={x.on} /><strong>{x.t}</strong>{x.chip && <span className="chip" style={x.reg ? { background: '#EDE4FF', color: '#5323A8' } : { background: '#F0EEF3', color: '#55525D' }}>{x.chip}</span>}</button><button className="dl" aria-label={x.dL} onClick={x.del}>삭제하기</button></div>)}</div>}
      </div>
      {v.rsSome && <div className="ft" style={{ flexDirection: 'column', alignItems: 'stretch' }}><div style={row}><Sel l="이동할 수업" v={v.rsTo} set={v.rsSet} opts={v.rsOpts} /><button className="b p" disabled={v.rsNo} onClick={v.rsGo}>{v.rsMvT}</button></div></div>}
    </>
  );
}
function Moves({ v }) { // 다음 달에 수업이 바뀌거나 없어진 정기 수강생
  return (
    <>
      {v.mvDone && <p style={{ padding: '20px 0', textAlign: 'center', color: '#66636E' }}>모두 옮겼습니다.</p>}
      {v.mvG.map((g, i) => (
        <section key={i} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div><strong style={{ fontSize: '17px' }}>{g.t}</strong><p style={gray}>{g.d}</p></div>
          {g.bulk ? <><p>{g.names}</p><div style={row}><Sel l={g.l} v={g.to} set={g.set} opts={g.opts} /><button className="b p" disabled={g.no} onClick={g.go}>{g.bt}</button></div></> : <div style={row}>{g.one.map((x, k) => <button key={k} className="b" onClick={x.go}>{x.t} 수업 정하기</button>)}</div>}
        </section>
      ))}
    </>
  );
}
function Ask({ v }) { // 수업을 바꾸거나 지운 뒤 그 수업의 정기 수강생을 어떻게 할지 묻기
  return (
    <>
      <p style={gray}>{v.mqD}</p>
      {v.mqG.map((g, i) => (
        <section key={i} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div><div style={row}><strong style={{ fontSize: '17px' }}>{g.t}</strong><span className="chip" style={{ background: '#F0EEF3', color: '#55525D' }}>{g.c}</span></div><p style={gray}>{g.d}</p></div>
          <p>{g.names}</p>
          <div style={row}><Sel l={g.l} v={g.to} set={g.set} opts={g.opts} no={g.no} /></div>
        </section>
      ))}
      <div className="ft"><button className="b p" onClick={v.mqGo}>저장하기</button></div>
    </>
  );
}

// 화면 모양만 담는다. 값과 동작은 Admin.jsx의 renderVals()가 만든다.
export default function View({ v }) {
  return (
    <>
      <div className="bm" ref={v.rootRef} style={{ wordBreak: 'keep-all', overflowWrap: 'anywhere', minHeight: '920px', background: '#FFFFFF', color: '#201E26', fontFamily: "'Pretendard Variable', Pretendard, system-ui, sans-serif", fontSize: '15px', lineHeight: '1.55', position: 'relative' }}>
        {v.isLogin && (
          <div style={{ minHeight: '920px', background: '#F6F5F8', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 24px' }}>
              <div className="card" style={{ width: '100%', maxWidth: '440px', padding: '36px 32px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span className="logo" aria-hidden="true" style={{ margin: '0' }}>
                    발
                  </span>
                  <strong>
                    발레메이트 학원 관리
                  </strong>
                </div>
                <h1 style={{ fontSize: '24px' }}>
                  로그인
                </h1>
                <button className="b kk" onClick={v.login}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="#191919" aria-hidden="true">
                    <path d="M12 3C6.5 3 2 6.5 2 10.8c0 2.8 1.9 5.2 4.700 6.600l-1 3.600c-.1.4.3.700.6.5l4.300-2.800c.5 0 .9.1 1.400.1 5.500 0 10-3.500 10-7.900S17.500 3 12 3z" />
                  </svg>
                  카카오로 로그인하기
                </button>
                <button className="b" onClick={v.join}>
                  계정 만들기
                </button>
              </div>
            </div>
        )}
        {v.isJoin && (
          <div style={{ minHeight: '920px', display: 'flex', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 280px', background: '#F6F5F8', borderRight: '1px solid #E5E4E9', padding: '40px 24px', display: 'flex', flexDirection: 'column', gap: '22px' }}>
                <button type="button" onClick={v.logout} style={{ border: '0', background: 'transparent', padding: '0', minHeight: '44px', fontFamily: 'inherit', fontSize: 'inherit', color: 'inherit', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span className="logo" aria-hidden="true" style={{ margin: '0' }}>
                    발
                  </span>
                  <strong>
                    발레메이트 학원 관리
                  </strong>
                </button>
                <h1>
                  {v.joinT}
                </h1>
                <ol style={{ margin: '0', padding: '0', listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {(v.steps || []).map((s, sI) => (<Fragment key={sI}>
                    <li>
                        <button type="button" onClick={s.go} disabled={!!s.no} aria-current={s.cur} style={{ width: '100%', border: '0', fontFamily: 'inherit', fontSize: 'inherit', textAlign: 'left', color: '#201E26', opacity: '1', cursor: s.cu, display: 'flex', alignItems: 'center', gap: '10px', minHeight: '44px', padding: '0 10px', borderRadius: '8px', background: s.rb, fontWeight: s.fw }}>
                          <span aria-hidden="true" style={{ width: '24px', height: '24px', lineHeight: '24px', flex: 'none', borderRadius: '50%', textAlign: 'center', fontSize: '13px', fontWeight: '700', background: s.nb, color: s.nc }}>
                            {s.n}
                          </span>
                          {s.t}
                        </button>
                      </li>
                  </Fragment>))}
                </ol>
                {v.joinD && (
                  <p style={{ color: '#66636E' }}>
                      {v.joinD}
                    </p>
                )}
              </div>
              <div style={{ flex: '999 1 480px', minWidth: '0', padding: '56px 24px' }}>
                <div style={{ maxWidth: '560px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {v.canLeave && (
                    <button className="b" style={{ alignSelf: 'flex-start' }} onClick={v.leave}>
                        관리 화면으로 돌아가기
                      </button>
                  )}
                  {v.j0 && (<>
                    <h2 style={{ fontSize: '24px' }}>
                        계정 만들기
                      </h2>
                    <p>
                        발레메이트 앱을 쓰고 있다면 같은 카카오 계정을 선택해 주세요.
                      </p>
                    <div className="f">
                        <span>
                          가입 유형
                        </span>
                        <div role="radiogroup" aria-label="가입 유형" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
                          {(v.roles || []).map((k, kI) => (<Fragment key={kI}>
                            <button className="rc" role="radio" aria-checked={k.on} onClick={k.go}>
                                <span className="dot" aria-hidden="true" />
                                <span>
                                  {k.t}
                                </span>
                                <span style={{ fontSize: '12px', fontWeight: '400', color: '#66636E' }}>
                                  {k.h}
                                </span>
                              </button>
                          </Fragment>))}
                        </div>
                      </div>
                    <label className="f">
                        이름
                        <input value={v.unm} onChange={v.setUnm} autoComplete="off" placeholder="실명" />
                      </label>
                    <p role="alert" style={{ color: '#B02A35', fontWeight: '700' }}>
                        {v.jErr}
                      </p>
                    <button className={v.outUser ? 'b kk' : 'b p'} onClick={v.mkAcc} disabled={!!v.unmNo}>
{v.outUser && (<svg width="18" height="18" viewBox="0 0 24 24" fill="#191919" aria-hidden="true">
                          <path d="M12 3C6.5 3 2 6.5 2 10.8c0 2.8 1.9 5.2 4.700 6.600l-1 3.600c-.1.4.3.700.6.5l4.300-2.800c.5 0 .9.1 1.400.1 5.500 0 10-3.500 10-7.900S17.500 3 12 3z" />
                        </svg>)}
                        {v.outUser ? '카카오로 계정 만들기' : '다음'}
                      </button>
                  </>)}
                  {v.j9 && (<>
                    <h2 style={{ fontSize: '24px' }}>
                        일하는 학원과 연결할게요
                      </h2>
                    <label className="f">
                        초대 코드
                        <input value={v.code} onChange={v.setCode} placeholder="예: HR7K2M" />
                      </label>
                    {v.jErr && (
                      <p role="alert" style={{ color: '#B02A35', fontWeight: '700' }}>
                          {v.jErr}
                        </p>
                    )}
                    <button className="b p" onClick={v.useCode} disabled={!!v.codeNo}>
                        연결하기
                      </button>
                    <div style={{ borderTop: '1px solid #E5E4E9', paddingTop: '20px' }}>
                        <strong style={{ fontSize: '17px' }}>
                          초대 코드가 없나요?
                        </strong>
                        <p style={{ color: '#66636E' }}>
                          학원을 찾아 연결을 요청해 주세요. 원장님이 승인하면 연결됩니다.
                        </p>
                      </div>
                    <label className="f">
                        학원 이름으로 찾기
                        <input value={v.q} onChange={v.setQ} placeholder="예: 온화" />
                      </label>
                    {(v.found || []).map((r, rI) => (<Fragment key={rI}>
                        <div className="card" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                            <div>
                              <strong>
                                {r.n}
                              </strong>
                              <p style={{ color: '#66636E' }}>
                                {r.a}
                              </p>
                            </div>
                            <button className="b" onClick={r.ask} disabled={!!r.sent}>
                              {r.askT}
                            </button>
                          </div>
                      </Fragment>))}
                    {v.qNone && (
                      <p style={{ color: '#66636E' }}>
                          찾는 학원이 없습니다.
                        </p>
                    )}
                  </>)}
                  {v.j1 && (<>
                    <h2 style={{ fontSize: '24px' }}>
                        학원 대표 인증은 앱에서 합니다
                      </h2>
                    <ol style={{ margin: '0', paddingLeft: '20px', lineHeight: '1.9' }}>
                        <li>
                          발레메이트 앱에 지금과 같은 카카오 계정으로 로그인합니다.
                        </li>
                        <li>
                          “학원 관리자 인증 신청하기”를 누르고 학원을 찾은 뒤 사업자등록증 사진을 올립니다.
                        </li>
                        <li>
                          승인되면 이 화면에서 바로 학원을 관리할 수 있습니다.
                        </li>
                      </ol>
                    <button className="b p" onClick={v.recheck}>
                        승인 확인하기
                      </button>
                  </>)}
                </div>
              </div>
            </div>
        )}
        {v.isApp && (
          <div className="sh">
              <nav className="rail" aria-label="관리 메뉴">
                <span className="logo" aria-hidden="true" style={{ overflow: 'hidden' }}>
                  <span className="bmk" />
                </span>
                {(v.nav || []).map((m, mI) => (<Fragment key={mI}>
                  <button className="ri" aria-current={m.cur} onClick={m.go}>
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d={m.p} />
                      </svg>
                      <span>
                        {m.t}
                      </span>
                    </button>
                </Fragment>))}
                <button className="ri last" onClick={v.logout}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M15.2199 20.3999L18.9258 20.3999C19.4874 20.3999 20.0261 20.1787 20.4232 19.7848C20.8203 19.391 21.0435 18.8569 21.0435 18.2999L21.0435 5.6999C21.0435 5.14295 20.8203 4.60881 20.4232 4.21498C20.0261 3.82115 19.4874 3.5999 18.9258 3.5999L15.2199 3.5999M14.9567 11.9999L2.95674 11.9999M7.54189 7.1999L2.95674 11.9999L7.54189 16.7999" />
                  </svg>
                  <span>
                    로그아웃
                  </span>
                </button>
              </nav>
              {v.tSide && (
                <aside aria-label="분류" className={`pnl ${v.pnC ?? ''}`}>
                    <div style={{ position: 'relative' }}>
                      <button className="st" aria-haspopup="true" aria-expanded={v.stOn} aria-label={v.stL} onClick={v.stGo}>
                        <strong style={{ flex: '1 1 0', minWidth: '0', color: '#7A3FE0' }}>
                          {v.info.name}
                        </strong>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#7A3FE0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
                          <path d="M7 10L12 15L17 10" />
                        </svg>
                      </button>
                      {v.stOpen && (<>
                        <div onClick={v.stGo} style={{ position: 'fixed', inset: '0', zIndex: '8' }} />
                        <div role="group" aria-label="학원 바꾸기" style={{ position: 'absolute', left: '0', top: '48px', zIndex: '9', width: '248px', maxWidth: '80vw', background: '#FFFFFF', border: '1px solid #DAD8E0', borderRadius: '10px', boxShadow: '0 10px 28px rgba(41,38,51,.16)', padding: '6px' }}>
                            {(v.stRows || []).map((x, xI) => (<Fragment key={xI}>
                              <button className="st" aria-current={x.cur} onClick={x.go} style={{ background: x.bg }}>
                                  <span style={{ flex: '1 1 0', minWidth: '0', fontWeight: x.fw }}>
                                    {x.t}
                                  </span>
                                  {x.on && (
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#7A3FE0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
                                        <path d="M5 12.500L10 17.500L19 7.500" />
                                      </svg>
                                  )}
                                </button>
                            </Fragment>))}
                            {v.boss && (
                              <button className="st" onClick={v.stAdd} style={{ marginTop: '6px', borderTop: '1px solid #E5E4E9', borderRadius: '0 0 6px 6px', fontWeight: '700' }}>
                                  학원 추가하기
                                </button>
                            )}
                          </div>
                      </>)}
                    </div>
                    {(v.sides || []).map((g, gI) => (<Fragment key={gI}>
                      <div role="group" aria-label={g.t}>
                          <div style={{ display: 'flex', minHeight: '38px', alignItems: 'center', justifyContent: 'space-between', padding: '0 0 2px 6px' }}>
                            <strong style={{ fontSize: '14px', color: '#66636E' }}>
                              {g.t}
                            </strong>
                            {g.some && (
                              <button className="on1" onClick={g.all}>
                                  {g.allT}
                                </button>
                            )}
                          </div>
                          {g.none && (
                            <p style={{ padding: '6px', fontSize: '14px', color: '#66636E' }}>
                                아직 없습니다.
                              </p>
                          )}
                          <div style={{ maxHeight: '420px', overflowY: 'auto' }}>
                            {(g.rows || []).map((x, xI) => (<Fragment key={xI}>
                              <div style={{ display: 'flex', alignItems: 'center' }}>
                                  {x.jump && (
                                    <button className="fr" style={{ justifyContent: 'space-between', paddingRight: '7px' }} onClick={x.go}>
                                        <span>
                                          {x.t}
                                        </span>
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#4A4652" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                          <path d="M10 7L15 12L10 17" />
                                        </svg>
                                      </button>
                                  )}
                                  {x.chk && (<>
                                    <button className="fr" role="checkbox" aria-checked={x.on} onClick={x.go}>
                                        <span aria-hidden="true" style={{ flex: 'none', width: '20px', height: '20px', borderRadius: '50%', border: `2px solid ${x.co ?? ''}`, background: x.bg, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                                          <svg width="14" height="14" viewBox="5 5 14 14" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                            <path d="M16.8 8.3999L9.64043 15.5999L7.19995 13.1456" />
                                          </svg>
                                        </span>
                                        <span style={{ minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                          {x.t}
                                        </span>
                                      </button>
                                    <button className="on1 eye" aria-label={x.onlyL} title={x.onlyL} aria-pressed={x.solo} onClick={x.only}>
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                          <path d={x.eye} stroke={x.ec} />
                                        </svg>
                                      </button>
                                  </>)}
                                </div>
                            </Fragment>))}
                          </div>
                        </div>
                    </Fragment>))}
                  </aside>
              )}
              <div className="body">
                <header className="top">
                  <div style={{ flex: '1 1 auto', display: 'flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap' }}>
                    {v.vTime && (
                      <div className="sg" role="group" aria-label="보기 방식">
                          {(v.modes || []).map((v, vI) => (<Fragment key={vI}>
                            <button aria-pressed={v.on} onClick={v.go}>
                                {v.t}
                              </button>
                          </Fragment>))}
                        </div>
                    )}
                    {v.notTime && (
                      <strong style={{ fontSize: '17px' }}>
                          {v.viewT}
                        </strong>
                    )}
                    {v.vAtt && (
                      <div className="sg" role="group" aria-label="출석 보기 방식" style={{ marginLeft: '8px' }}>
                          {(v.roModes || []).map((v, vI) => (<Fragment key={vI}>
                            <button aria-pressed={v.on} onClick={v.go}>
                                {v.t}
                              </button>
                          </Fragment>))}
                        </div>
                    )}
                  </div>
                  <div className="act">
                    {v.vAct && (<>
                      <button className="b" onClick={v.add} disabled={!!v.noAdd}>
                          등록하기
                        </button>
                      <button className="b p pw" style={{ display: v.pubVis }} onClick={v.openPub} disabled={!!v.noPub}>
                          {v.pubText}
                        </button>
                    </>)}
                    {v.vTeach && (
                      <button className="b p" onClick={v.addT}>
                          등록하기
                        </button>
                    )}
                    {v.vEvent && (
                      <button className="b p" onClick={v.addE}>
                          등록하기
                        </button>
                    )}
                    {v.vPrice && (
                      <button className="b p" onClick={v.addP}>
                          등록하기
                        </button>
                    )}
                    {v.vStu && (
                      <button className="b p" onClick={v.suAdd}>
                          등록하기
                        </button>
                    )}
                  </div>
                </header>
                <main>
                  {v.vTime && (<>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                        <div style={{ flex: '1 1 320px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 12px' }}>
                          <button className="ic" aria-label="강사와 수업 목록" aria-pressed={v.sideOn} onClick={v.sideGo} style={{ background: v.sideBg }}>
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M8.7201 6H21.6001M8.7201 12.48H21.6001M8.7201 18.96H21.6001M3.6001 6V6.0128M3.6001 12.48V12.4928M3.6001 18.96V18.9728" />
                            </svg>
                          </button>
                          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }} role="group" aria-label="연도와 달 고르기">
                            <select className="ys" aria-label="연도" value={v.yr} onChange={v.setYr}>
                              {(v.years || []).map((y, yI) => (<Fragment key={yI}>
                                <option value={y.v}>
                                    {y.t}
                                  </option>
                              </Fragment>))}
                            </select>
                            {v.notYr && (
                              <select className="ys" aria-label="월" value={v.mon} onChange={v.setMon}>
                                  {(v.monthOpts || []).map((y, yI) => (<Fragment key={yI}>
                                    <option value={y.v}>
                                        {y.t}
                                      </option>
                                  </Fragment>))}
                                </select>
                            )}
                          </div>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                          <button className="ic" aria-label={v.prevL} onClick={v.prevGo} disabled={!!v.prevNo}>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M15 17L10 12L15 7" />
                            </svg>
                          </button>
                          <button className="b" onClick={v.toNow}>
                            오늘
                          </button>
                          <button className="ic" aria-label={v.nextL} onClick={v.nextGo} disabled={!!v.nextNo}>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M10 7L15 12L10 17" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    {v.blank && (
                        <section className="card" style={{ padding: '48px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '14px' }}>
                            <h2 style={{ fontSize: '22px' }}>
                              {v.blankT}
                            </h2>
                            {v.blankD && (
                              <p style={{ maxWidth: '460px' }}>
                                  {v.blankD}
                                </p>
                            )}
                            {v.canMake && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '10px' }}>
                                  <button className="b p" onClick={v.openPull}>
                                    수업 가져오기
                                  </button>
                                  <button className="b" onClick={v.emptyM}>
                                    빈 시간표로 시작
                                  </button>
                                </div>
                            )}
                          </section>
                      )}
                    {v.board && (
                        <div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                              {v.isYr && (
                                <div style={{ overflow: 'hidden', background: '#FFFFFF', border: '1px solid #E5E4E9', borderRadius: '12px' }}>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', margin: '0 -1px -1px 0' }}>
                                      {(v.yearMs || []).map((q, qI) => (<Fragment key={qI}>
                                        <button className="ym" aria-label={q.label} onClick={q.go} disabled={!!q.no}>
                                            <span style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', width: '100%' }}>
                                              <strong style={{ fontSize: '18px', color: q.co }}>
                                                {q.t}
                                              </strong>
                                              <span style={{ fontSize: '13px', color: '#66636E' }}>
                                                {q.st}
                                              </span>
                                            </span>
                                            <span aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '3px 0', justifyItems: 'center', width: '100%', fontSize: '12px', textAlign: 'center' }}>
                                              {(v.dayNames || []).map((d, dI) => (<Fragment key={dI}>
                                                <span style={{ color: '#66636E' }}>
                                                    {d}
                                                  </span>
                                              </Fragment>))}
                                              {(q.days || []).map((d, dI) => (<Fragment key={dI}>
                                                <span style={{ width: '24px', height: '24px', lineHeight: '24px', borderRadius: '50%', background: d.bg, color: d.co, fontWeight: d.fw }}>
                                                    {d.t}
                                                  </span>
                                              </Fragment>))}
                                            </span>
                                          </button>
                                      </Fragment>))}
                                    </div>
                                  </div>
                              )}
                              {v.mo && (<>
                                <div style={{ overflowX: 'auto', background: '#FFFFFF', border: '1px solid #E5E4E9', borderRadius: '12px' }}>
                                    <div style={{ minWidth: '680px' }}>
                                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', borderBottom: '1px solid #E5E4E9' }}>
                                        {(v.dayNames || []).map((d, dI) => (<Fragment key={dI}>
                                          <div style={{ padding: '11px 0', fontSize: '14px', textAlign: 'center' }}>
                                              {d}
                                            </div>
                                        </Fragment>))}
                                      </div>
                                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
                                        {(v.cells || []).map((c, cI) => (<Fragment key={cI}>
                                          <div data-c={c.key} onClick={c.add} style={{ cursor: c.cur, minHeight: '128px', padding: '6px', borderBottom: '1px solid #E5E4E9', borderRight: '1px solid #EFEEF2', background: c.bg, boxShadow: c.ring, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                              {c.in && (
                                                <button className="n" aria-label={c.label} onClick={c.open} style={{ minHeight: '34px', padding: '0 2px 0 6px', fontWeight: '700' }}>
                                                    <span style={{ color: '#B02A35', fontSize: '13px' }}>
                                                      {c.offText}
                                                    </span>
                                                    <span style={{ minWidth: '28px', height: '28px', lineHeight: '28px', borderRadius: '50%', textAlign: 'center', background: c.nb, color: c.nc }}>
                                                      {c.t}
                                                    </span>
                                                  </button>
                                              )}
                                              {(c.list || []).map((x, xI) => (<Fragment key={xI}>
                                                <button className="mk" title="끌어서 다른 날로 옮길 수 있어요" onClick={x.open} onPointerDown={x.down} aria-label={x.label} style={{ width: '100%', minHeight: '28px', border: '0', borderLeft: `4px solid ${x.bd ?? ''}`, borderRadius: '6px', background: x.bg, opacity: x.op, padding: '2px 4px', textAlign: 'left', fontSize: '12.5px', letterSpacing: '-.03em', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                                    <span style={{ flex: '1 1 0', minWidth: '0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                      {x.t}
                                                    </span>
                                                    <span style={{ flex: 'none', fontSize: '11px', color: '#55525D' }}>
                                                      {x.tm}
                                                    </span>
                                                  </button>
                                              </Fragment>))}
                                            </div>
                                        </Fragment>))}
                                      </div>
                                    </div>
                                  </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: '8px' }}>
                                    <button className="b" onClick={v.saveImg}>
                                      이미지 저장하기
                                    </button>
                                    <button className="b" onClick={v.shareImg}>
                                      공유하기
                                    </button>
                                  </div>
                              </>)}
                              {v.tg && (
                                <div style={{ overflowX: 'auto', background: '#FFFFFF', border: '1px solid #E5E4E9', borderRadius: '12px' }}>
                                    <div style={{ minWidth: v.gridMin, padding: '0 12px 14px' }}>
                                      <div style={{ display: 'flex', margin: '0 -12px', paddingRight: '12px', paddingLeft: '64px', borderBottom: '1px solid #E5E4E9' }}>
                                        {(v.days || []).map((d, dI) => (<Fragment key={dI}>
                                          <div style={{ flex: '1 1 0' }}>
                                              <button className="dh" aria-label={d.label} aria-pressed={d.on} onClick={d.go} disabled={!!d.no} style={{ color: d.co }}>
                                                <span>
                                                  {d.w}
                                                </span>
                                                <strong style={{ width: '28px', height: '28px', lineHeight: '28px', borderRadius: '50%', fontSize: '15px', textAlign: 'center', background: d.nb, color: d.nc }}>
                                                  {d.t}
                                                </strong>
                                              </button>
                                            </div>
                                        </Fragment>))}
                                      </div>
                                      <div style={{ display: 'flex' }}>
                                        <div style={{ width: '52px', flex: 'none', position: 'relative', height: '1292px' }}>
                                          {(v.hours || []).map((h, hI) => (<Fragment key={hI}>
                                            <span style={{ position: 'absolute', top: `${h.y ?? ''}px`, right: '10px', fontSize: '13px', color: '#66636E', lineHeight: '16px' }}>
                                                {h.t}
                                              </span>
                                          </Fragment>))}
                                          {v.nowOn && (
                                            <span className="nowt" style={{ top: `${v.nowY ?? ''}px` }} aria-label={v.nowL}>
                                                {v.nowT}
                                              </span>
                                          )}
                                        </div>
                                        <div ref={v.gridRef} onClick={v.gridAdd} style={{ cursor: v.gridCur, flex: '1 1 0', position: 'relative', height: '1292px', backgroundImage: 'linear-gradient(#EAE9EE 1px, transparent 1px), linear-gradient(90deg, #EAE9EE 1px, transparent 1px)', backgroundSize: `100% 76px, ${v.gridCol ?? ''} 100%` }}>
                                          {v.nowOn && (
                                            <span className="nowl" aria-hidden="true" style={{ top: `${v.nowY ?? ''}px`, zIndex: v.nowZ }} />
                                          )}
                                          {(v.blocks || []).map((c, cI) => (<Fragment key={cI}>
                                            <button className="k" aria-label={c.label} onPointerDown={c.down} onClick={c.open} style={{ left: `${c.l ?? ''}%`, width: `${c.w ?? ''}%`, top: `${c.y ?? ''}px`, height: `${c.h ?? ''}px`, background: c.bg, borderColor: c.bd, opacity: c.op }}>
                                                <strong style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                  {c.title}
                                                </strong>
                                                <span style={{ display: 'block', whiteSpace: 'nowrap' }}>
                                                  {c.time}
                                                </span>
                                                <span style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: c.nc, fontWeight: c.nw }}>
                                                  {c.note}
                                                </span>
                                                <span aria-hidden="true" onPointerDown={c.size} style={{ position: 'absolute', left: '0', right: '0', bottom: '0', height: '9px', cursor: 'ns-resize' }} />
                                              </button>
                                          </Fragment>))}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                              )}
                            </div>
                          </div>
                      )}
                  </>)}
                  {v.vTeach && (<>
                    {v.req && (
                        <section className="card" style={{ background: '#F6F1FE', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '14px' }}>
                            <div style={{ flex: '1 1 280px' }}>
                              <h2>
                                계정 연결 요청이 있어요
                              </h2>
                              <p>
                                {v.reqT}
                              </p>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                              {v.reqIns && (<select aria-label="연결할 강사" value={v.reqTo} onChange={v.setReq} style={{ minHeight: '44px', border: '1px solid #CBC8D3', borderRadius: '9px', padding: '0 10px', background: '#FFFFFF', fontSize: '16px' }}>
                                <option value="">
                                  연결할 강사 고르기
                                </option>
                                {(v.freeT || []).map((t, tI) => (<Fragment key={tI}>
                                  <option value={t}>
                                      {t}
                                    </option>
                                </Fragment>))}
                                <option value="+">
                                  새 강사로 등록
                                </option>
                              </select>)}
                              <button className="b p" onClick={v.reqOk} disabled={!!v.reqOff}>
                                연결하기
                              </button>
                              <button className="b" onClick={v.reqNo}>
                                거절
                              </button>
                            </div>
                          </section>
                      )}
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '16px' }}>
                        {v.noCards && (
                          <p className="card" style={{ textAlign: 'center', color: '#66636E' }}>
                              보여 줄 강사가 없습니다.
                            </p>
                        )}
                        {(v.teachers || []).map((t, tI) => (<Fragment key={tI}>
                          {t.see && (
                              <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                                    <div style={{ width: '72px', height: '72px', flex: 'none', borderRadius: '50%', overflow: 'hidden', display: 'grid', placeItems: 'center', fontSize: '22px', fontWeight: '700', background: t.bg }}>
                                      {t.photo && (
                                        <img src={t.photo} alt={t.alt} style={{ width: '72px', height: '72px', objectFit: 'cover', display: 'block' }} />
                                      )}
                                      {t.noPhoto && (
                                        <span className="bmw" role="img" aria-label="발레메이트 로고" />
                                      )}
                                    </div>
                                    <div>
                                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                                        <h2>
                                          {t.n}
                                        </h2>
                                        <span className="chip" style={{ background: t.cBg, color: t.cCo }}>
                                          {t.cT}
                                        </span>
                                        <span className="chip" style={{ background: t.acBg, color: t.acCo }}>
                                          {t.ac}
                                        </span>
                                      </div>
                                    </div>
                                    <button className="b" style={{ marginLeft: 'auto', flex: 'none' }} onClick={t.edit}>
                                      수정하기
                                    </button>
                                  </div>
                                  {t.bio && (
                                    <p style={{ whiteSpace: 'pre-line' }}>
                                        {t.bio}
                                      </p>
                                  )}
                                  <div style={{ borderTop: '1px solid #E5E4E9', paddingTop: '12px' }}>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px' }}>
                                        <select className="ys sm" aria-label={t.tYl} value={t.tY} onChange={t.tSetY}>
                                          {(v.years || []).map((y, yI) => (<Fragment key={yI}>
                                            <option value={y.v}>
                                                {y.t}
                                              </option>
                                          </Fragment>))}
                                        </select>
                                        <select className="ys sm" aria-label={t.tMl} value={t.tM} onChange={t.tSetM}>
                                          {(t.tMs || []).map((y, yI) => (<Fragment key={yI}>
                                            <option value={y.v}>
                                                {y.t}
                                              </option>
                                          </Fragment>))}
                                        </select>
                                      </div>
                                    </div>
                                    {t.none && (
                                      <p style={{ marginTop: '6px', fontSize: '14px', color: '#66636E' }}>
                                          {t.tNone}
                                        </p>
                                    )}
                                    {(t.list || []).map((c, cI) => (<Fragment key={cI}>
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '10px 0', borderBottom: '1px solid #F0EFF3' }}>
                                          <div style={{ minWidth: '0' }}>
                                            <div style={{ fontWeight: '700', lineHeight: '1.35' }}>
                                              {c.t}
                                            </div>
                                            <div style={{ fontSize: '14px', color: '#55525D', fontVariantNumeric: 'tabular-nums' }}>
                                              {c.h}
                                            </div>
                                          </div>
                                          {c.reg && (
                                            <div role="img" aria-label={c.l} style={{ flex: 'none', display: 'flex', gap: '3px' }}>
                                                {(c.ds || []).map((d, dI) => (<Fragment key={dI}>
                                                  <span style={{ width: '24px', height: '24px', borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: '12px', fontWeight: d.w, background: d.b, color: d.c }}>
                                                      {d.t}
                                                    </span>
                                                </Fragment>))}
                                              </div>
                                          )}
                                          {c.once && (
                                            <span style={{ flex: '0 1 auto', fontSize: '14px', color: '#55525D', textAlign: 'right' }}>
                                                {c.l}
                                              </span>
                                          )}
                                        </div>
                                    </Fragment>))}
                                  </div>
                                </section>
                            )}
                        </Fragment>))}
                      </div>
                  </>)}
                  {v.vEvent && (
                    <section className="card" style={{ display: 'flex', flexDirection: 'column' }}>
                        {(v.posts || []).map((e, eI) => (<Fragment key={eI}>
                          <div style={{ borderBottom: '1px solid #E5E4E9', padding: '16px 0', display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
                              <div style={{ flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                                  <span className="chip" style={{ background: e.bg }}>
                                    {e.cat}
                                  </span>
                                  {e.pin && (
                                    <span role="img" aria-label="상단 고정" title="상단 고정" style={{ display: 'inline-flex', color: '#7A3FE0' }}>
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                          <path d="M8.5 3.5H15.5M9.75 3.5V9.75L6.5 13.25V15H17.5V13.25L14.25 9.75V3.5M12 15V20.5" />
                                        </svg>
                                      </span>
                                  )}
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                                  <strong style={{ fontSize: '17px' }}>
                                    {e.n}
                                  </strong>
                                  <span className="chip" style={{ background: e.cBg, color: e.cCo }}>
                                    {e.cT}
                                  </span>
                                </div>
                                <p style={{ whiteSpace: 'pre-line' }}>
                                  {e.body}
                                </p>
                                <p style={{ fontSize: '14px', color: '#66636E' }}>
                                  {e.meta}
                                </p>
                              </div>
                              <button className="b" aria-label={e.label} onClick={e.edit}>
                                수정하기
                              </button>
                            </div>
                        </Fragment>))}
                        {v.noPosts && (
                          <p style={{ padding: '20px 0', textAlign: 'center', color: '#66636E' }}>
                              보여 줄 공지가 없습니다.
                            </p>
                        )}
                      </section>
                  )}
                  {v.vPrice && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                        <section className="card" style={{ display: 'flex', flexDirection: 'column' }}>
                          {(v.prices || []).map((x, xI) => (<Fragment key={xI}>
                            <div style={{ borderBottom: '1px solid #E5E4E9', padding: '14px 0', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                                <div style={{ flex: '1 1 180px' }}>
                                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                                    <strong style={{ fontSize: '16px' }}>
                                      {x.n}
                                    </strong>
                                    <span className="chip" style={{ background: x.cBg, color: x.cCo }}>
                                      {x.cT}
                                    </span>
                                  </div>
                                  <p style={{ color: '#66636E', fontSize: '14px' }}>
                                    {x.d}
                                  </p>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                  {x.off && (
                                    <p style={{ fontSize: '14px', color: '#66636E', textDecoration: 'line-through' }}>
                                        {x.was}
                                      </p>
                                  )}
                                  <strong style={{ fontSize: '17px', whiteSpace: 'nowrap' }}>
                                    {x.price}
                                  </strong>
                                  {x.off && (
                                    <p style={{ fontSize: '14px', fontWeight: '700', color: '#B02A35' }}>
                                        {x.offT}
                                      </p>
                                  )}
                                </div>
                                <button className="b" aria-label={x.label} onClick={x.edit}>
                                  수정하기
                                </button>
                              </div>
                          </Fragment>))}
                          {v.noPrices && (
                            <p style={{ padding: '20px 0', textAlign: 'center', color: '#66636E' }}>
                                보여 줄 수강권이 없습니다.
                              </p>
                          )}
                        </section>
                      </div>
                  )}
                  {v.vStu && (<>
                    {v.mvN > 0 && (
                      <section className="card" style={{ background: '#F6F1FE', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '14px' }}>
                          <h2 style={{ flex: '1 1 280px' }}>
                            {v.mvT}
                          </h2>
                          <button className="b p" onClick={v.mvOpen}>
                            수업 옮기기
                          </button>
                        </section>
                    )}
                    {v.lkOn && (
                        <section className="card" style={{ background: '#F6F1FE', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '14px' }}>
                            <div style={{ flex: '1 1 280px' }}>
                              <h2>
                                앱 연결 요청이 있어요
                              </h2>
                              <p>
                                앱 회원 정유나 님이 우리 학원 수강생이라고 요청했습니다.
                              </p>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                              <select aria-label="연결할 수강생" value={v.lkTo} onChange={v.lkSet} style={{ minHeight: '44px', border: '1px solid #CBC8D3', borderRadius: '9px', padding: '0 10px', background: '#FFFFFF', fontSize: '16px' }}>
                                <option value="">
                                  연결할 수강생 고르기
                                </option>
                                {(v.lkList || []).map((k, kI) => (<Fragment key={kI}>
                                  <option value={k.v}>
                                      {k.t}
                                    </option>
                                </Fragment>))}
                              </select>
                              <button className="b p" onClick={v.lkOk} disabled={!!v.lkNo}>
                                연결하기
                              </button>
                              <button className="b" onClick={v.lkX}>
                                거절
                              </button>
                            </div>
                          </section>
                      )}
                    <Find l="이름이나 전화번호로 검색하기" v={v.suQ} set={v.suSetQ} />
                    <section className="card" style={{ display: 'flex', flexDirection: 'column', paddingTop: '4px' }}>
                        {(v.suRows || []).map((x, xI) => (<Fragment key={xI}>
                          <div style={{ borderBottom: '1px solid #E5E4E9', padding: '18px 0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                                <div style={{ flex: '1 1 200px', minWidth: '0' }}>
                                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                                    <strong style={{ fontSize: '17px' }}>
                                      {x.n}
                                    </strong>
                                    <span className="chip" style={{ background: x.cBg, color: x.cCo }}>
                                      {x.cT}
                                    </span>
                                    {x.app && (<span className="chip" style={{ background: x.apBg, color: x.apCo }}>
                                      {x.apT}
                                    </span>)}
                                  </div>
                                  <p style={{ fontSize: '14px', color: '#66636E' }}>
                                    {x.sub}
                                  </p>
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                  {x.inv && (
                                    <button className="b" aria-label={x.invL} onClick={x.invGo}>
                                        앱 연결하기
                                      </button>
                                  )}
                                  <button className="b" aria-label={x.editL} onClick={x.edit}>
                                    수정하기
                                  </button>
                                  <button className="b p" aria-label={x.giveL} onClick={x.give}>
                                    수강권 지급하기
                                  </button>
                                </div>
                              </div>
                              {[...(x.ps || []), ...(x.olds || [])].map((k, kI) => (<Fragment key={kI}>
                                <button className="dl" aria-label={k.l} onClick={k.go} style={{ borderLeftColor: k.bd, background: k.bg }}>
                                    <span style={{ flex: '1 1 0', minWidth: '0' }}>
                                      <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                                        <strong>
                                          {k.n}
                                        </strong>
                                        {k.tag && (
                                          <span className="chip" style={{ background: '#FFFFFF', color: '#55525D' }}>
                                              {k.tag}
                                            </span>
                                        )}
                                      </span>
                                      <span style={{ display: 'block', fontSize: '14px', color: '#55525D' }}>
                                        {k.d}
                                      </span>
                                      {k.sl && <span style={{ display: 'block', marginTop: '6px', fontSize: '14px', color: '#5323A8' }}>{k.sl.length ? <Chips L={k.sl} /> : '수업을 정해 주세요'}</span>}
                                    </span>
                                    <span style={{ flex: 'none', textAlign: 'right' }}>
                                      <strong style={{ display: 'block' }}>
                                        {k.left}
                                      </strong>
                                      <span style={{ display: 'block', fontSize: '14px', color: k.pc, fontWeight: k.pw }}>
                                        {k.pay}
                                      </span>
                                    </span>
                                  </button>
                              </Fragment>))}
                              {x.old && <button className="b" aria-label={x.oldL} aria-expanded={x.oldX} onClick={x.oldGo} style={{ alignSelf: 'flex-start' }}>{x.oldT}</button>}
                            </div>
                        </Fragment>))}
                        {v.suNone && (
                          <p style={{ padding: '28px 0 12px', textAlign: 'center', color: '#66636E' }}>
                              {v.suNoneT}
                            </p>
                        )}
                      </section>
                  </>)}
                  {v.vAtt && (<>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                        <h2 style={{ fontSize: '24px' }}>
                          {v.roT}
                        </h2>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <button className="ic" aria-label={v.prevL} onClick={v.prevGo} disabled={!!v.prevNo}>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M15 17L10 12L15 7" />
                            </svg>
                          </button>
                          <button className="b" onClick={v.toNow}>
                            {v.roNowT}
                          </button>
                          <button className="ic" aria-label={v.nextL} onClick={v.nextGo} disabled={!!v.nextNo}>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M10 7L15 12L10 17" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    {v.roNone && (
                        <p className="card" style={{ textAlign: 'center', color: '#66636E' }}>
                            {v.roNoneT}
                          </p>
                      )}
                    {(v.roDay || []).map((c, cI) => (<Fragment key={cI}>
                        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                              <div style={{ flex: '1 1 240px', borderLeft: `4px solid ${c.bd ?? ''}`, paddingLeft: '12px' }}>
                                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                                  <h2>
                                    {c.t}
                                  </h2>
                                  <span className="chip" style={{ background: '#F0EEF3', color: '#55525D' }}>
                                    {c.n}
                                  </span>
                                </div>
                                <p style={{ fontSize: '14px', color: '#55525D' }}>
                                  {c.d}
                                </p>
                              </div>
                              {c.on && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                    {c.mg && (
                                      <button className="b" aria-label={c.addL} aria-expanded={c.addX} onClick={c.add}>
                                          수강생 추가하기
                                        </button>
                                    )}
                                    <button className="b p" aria-label={c.allL} onClick={c.all} disabled={!!c.allNo}>
                                      전체 출석하기
                                    </button>
                                  </div>
                              )}
                            </div>
                            {c.open && (
                              <div className="pp">
                                  <Find l="이름으로 검색하기" v={v.roQ} set={v.roSetQ} />
                                  <div className="pl">
                                    {(c.find || []).map((k, kI) => (<Fragment key={kI}>
                                      <button className="pr" onClick={k.go}>
                                          <strong style={{ flex: '1', minWidth: '0' }}>
                                            {k.t}
                                          </strong>
                                          <span style={{ color: '#66636E' }}>
                                            {k.h}
                                          </span>
                                        </button>
                                    </Fragment>))}
                                    {c.findNo && (
                                      <p style={{ padding: '16px', textAlign: 'center', color: '#66636E' }}>
                                          추가할 수강생이 없습니다.
                                        </p>
                                    )}
                                  </div>
                                </div>
                            )}
                            {(c.rows || []).map((k, kI) => (<Fragment key={kI}>
                              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', borderTop: '1px solid #EDECF0', paddingTop: '12px' }}>
                                  <div style={{ flex: '1 1 180px', minWidth: '0' }}>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}><strong style={{ fontSize: '16px' }}>{k.n}</strong>{k.chip && <span className="chip" style={k.reg ? { background: '#EDE4FF', color: '#5323A8' } : { background: '#F0EEF3', color: '#55525D' }}>{k.chip}</span>}</div>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <button className="ab" aria-label={k.yL} aria-pressed={k.y} onClick={k.yGo} disabled={!!k.no}>
                                      출석
                                    </button>
                                    <button className="ab no" aria-label={k.xL} aria-pressed={k.x} onClick={k.xGo} disabled={!!k.no}>
                                      결석
                                    </button>
                                    {k.mg && (
                                      <button className="ic xb" aria-label={k.dL} title="명단에서 빼기" onClick={k.del} style={{ border: '0' }}>
                                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                            <path d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5" />
                                          </svg>
                                        </button>
                                    )}
                                  </div>
                                </div>
                            </Fragment>))}
                            {c.none && (
                              <p style={{ borderTop: '1px solid #EDECF0', paddingTop: '14px', textAlign: 'center', color: '#66636E' }}>
                                  {c.noneT}
                                </p>
                            )}
                          </section>
                      </Fragment>))}
                    {v.roMon && (
                        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                            <label className="f">
                              수업
                              <select value={v.roC} onChange={v.roSetC}>
                                {(v.roCs || []).map((k, kI) => (<Fragment key={kI}>
                                  <option value={k}>
                                      {k}
                                    </option>
                                </Fragment>))}
                              </select>
                            </label>
                            {v.roHas && (
                              <div style={{ overflowX: 'auto' }}>
                                  <table className="rt">
                                    <thead>
                                      <tr>
                                        <th scope="col">
                                          수강생
                                        </th>
                                        {(v.roHd || []).map((d, dI) => (<Fragment key={dI}>
                                          <th scope="col">
                                              {d.t}
                                              <br />
                                              <span style={{ fontWeight: '400' }}>
                                                {d.w}
                                              </span>
                                            </th>
                                        </Fragment>))}
                                        <th scope="col">
                                          출석
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {(v.roRows || []).map((k, kI) => (<Fragment key={kI}>
                                        <tr>
                                            <th scope="row">
                                              {k.n}
                                            </th>
                                            {(k.c || []).map((d, dI) => (<Fragment key={dI}>
                                              <td style={{ color: d.co, fontWeight: '700' }}>
                                                  {d.t}
                                                </td>
                                            </Fragment>))}
                                            <td>
                                              <strong>
                                                {k.sum}
                                              </strong>
                                            </td>
                                          </tr>
                                      </Fragment>))}
                                    </tbody>
                                  </table>
                                </div>
                            )}
                            {v.roEmpty && (
                              <p style={{ padding: '16px 0', textAlign: 'center', color: '#66636E' }}>
                                  이 수업의 출석 기록이 없습니다.
                                </p>
                            )}
                          </section>
                      )}
                  </>)}
                  {v.vInfo && (<>
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '18px' }}>
                        <section data-j="i0" className="card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                            <h2>
                              필수 정보
                            </h2>
                            <button className="b p" aria-label="필수 정보 저장하기" onClick={v.reqSave} disabled={!!v.reqSame}>
                              저장하기
                            </button>
                          </div>
                          <label className="f">
                            학원 이름
                            <input value={v.info.name} onChange={v.setName} />
                          </label>
                          <label className="f">
                            주소
                            <input value={v.info.addr} onChange={v.setAddr} />
                          </label>
                          <label className="f">
                            전화번호
                            <input value={v.info.tel} onChange={v.setTel} />
                          </label>
                          <label className="f">
                            수업 대상
                            <select value={v.info.aud} onChange={v.setAud}>
                              <option>
                                전체
                              </option>
                              <option>
                                성인
                              </option>
                              <option>
                                키즈
                              </option>
                            </select>
                          </label>
                        </section>
                        <section data-j="i1" className="card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                            <h2>
                              선택 정보
                            </h2>
                            <button className="b p" aria-label="선택 정보 저장하기" onClick={v.optSave} disabled={!!v.optSame}>
                              저장하기
                            </button>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <strong style={{ fontSize: '14px' }}>
                              학원 소개
                            </strong>
                            <label className="f">
                              <textarea rows={4} value={v.info.intro} onChange={v.setIntro} placeholder="수업 분위기나 처음 오는 분께 하고 싶은 말" aria-label="학원 소개"></textarea>
                            </label>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <strong style={{ fontSize: '14px' }}>
                              홈페이지와 SNS
                            </strong>
                            {(v.links || []).map((l, lI) => (<Fragment key={lI}>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                  <label className="f" style={{ flex: '0 1 130px' }}>
                                    <select aria-label={l.kl} value={l.k} onChange={l.setK}>
                                      <option>
                                        홈페이지
                                      </option>
                                      <option>
                                        인스타그램
                                      </option>
                                      <option>
                                        블로그
                                      </option>
                                      <option>
                                        유튜브
                                      </option>
                                      <option>
                                        카카오톡 채널
                                      </option>
                                      <option>
                                        기타
                                      </option>
                                    </select>
                                  </label>
                                  <label className="f" style={{ flex: '1 1 150px' }}>
                                    <input aria-label={l.ul} value={l.u} onChange={l.setU} placeholder="주소 붙여넣기" />
                                  </label>
                                  <button className="b" aria-label={l.dl} onClick={l.del}>
                                    삭제하기
                                  </button>
                                </div>
                            </Fragment>))}
                            <button className="b" onClick={v.addL} disabled={!!v.fullL}>
                              입력란 추가
                            </button>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <strong style={{ fontSize: '14px' }}>
                              {"학원 사진 "}{v.picN}/10
                            </strong>
                            {v.canPic && (
                              <label className="up">
                                  <span>
                                    사진 올리기 (최대 10장)
                                  </span>
                                  <input type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={v.pickPics} />
                                </label>
                            )}
                            {v.hasPic && (
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '12px' }}>
                                  {(v.pics || []).map((g, gI) => (<Fragment key={gI}>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                        <button className="pic" data-pic={g.id} title="끌어서 순서 바꾸기" aria-label={g.ml} onPointerDown={g.down} onKeyDown={g.key} style={{ opacity: g.op, boxShadow: g.ring }}>
                                          <img src={g.src} alt="" draggable="false" />
                                          <span className="chip" style={{ position: 'absolute', left: '8px', top: '8px', background: g.nb, color: g.nc }}>
                                            {g.no}
                                          </span>
                                        </button>
                                        <button className="b" style={{ fontSize: '14px' }} aria-label={g.dl} onClick={g.del}>
                                          삭제하기
                                        </button>
                                      </div>
                                  </Fragment>))}
                                </div>
                            )}
                          </div>
                        </section>
                        <section data-j="i4" className="card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                            <h2>수강 신청</h2>
                            <button className="b p" aria-label="수강 신청 설정 저장하기" onClick={v.cutSave} disabled={!!v.cutSame}>저장하기</button>
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '8px' }}>
                            <label className="f" style={{ flex: '1 1 260px' }}>취소 가능 마감<select value={v.cutV} onChange={v.cutSet}>{v.cutOpts.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}</select></label>
                            {v.cutMy && <label className="f" style={{ flex: '1 1 160px' }}>수업 시작 몇 분 전<input inputMode="numeric" value={v.cutN} onChange={v.cutNum} placeholder="예: 90" /></label>}
                          </div>
                          {v.cutEx && <p style={gray}>{v.cutEx}</p>}
                        </section>
                        <section data-j="i3" className="card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                            <h2>
                              홀 설정
                            </h2>
                            <button className="b p" aria-label="홀 설정 저장하기" onClick={v.rmSave} disabled={!!v.rmSame}>
                              저장하기
                            </button>
                          </div>
                          {(v.rmRows || []).map((l, lI) => (<Fragment key={lI}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                  <label className="f" style={{ flex: '1 1 0', minWidth: '0' }}>
                                    <input aria-label={l.nl} value={l.t} onChange={l.setT} placeholder="예: 본관 2층" />
                                  </label>
                                  <button className="b" aria-label={l.dl} onClick={l.del}>
                                    삭제하기
                                  </button>
                                </div>
                                {l.bad && (
                                  <span style={{ fontSize: '14px', color: '#B02A35' }}>
                                      {l.bad}
                                    </span>
                                )}
                                {l.ask && (
                                  <div style={{ border: '1px solid #DAD8E0', borderRadius: '10px', background: '#FAFAFC', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                      <strong>
                                        {l.askT}
                                      </strong>
                                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                                        <label className="f" style={{ flex: '1 1 180px' }}>
                                          <select aria-label={l.askL} value={l.to} onChange={l.setTo}>
                                            {(l.opts || []).map((o, oI) => (<Fragment key={oI}>
                                              <option value={o.v}>
                                                  {o.t}
                                                </option>
                                            </Fragment>))}
                                          </select>
                                        </label>
                                        <button className="b p" onClick={l.ok}>
                                          바꾸고 삭제하기
                                        </button>
                                        <button className="b" onClick={l.no}>
                                          취소
                                        </button>
                                      </div>
                                    </div>
                                )}
                              </div>
                          </Fragment>))}
                          <button className="b" onClick={v.addRm} disabled={!!v.fullRm}>
                            홀 추가
                          </button>
                        </section>
                        {v.mbOn && (
                          <section data-j="i4" className="card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                                <h2>
                                  관리자
                                </h2>
                                <button className="b" onClick={v.mbMake}>
                                  초대 코드 만들기
                                </button>
                              </div>
                              {v.mbCode && (<>
                                <p style={{ background: '#F6F1FE', borderRadius: '10px', padding: '12px', textAlign: 'center', fontSize: '22px', fontWeight: '700', letterSpacing: '.08em' }}>
                                    {v.mbCode}
                                  </p>
                                <p style={{ fontSize: '14px', color: '#55525D' }}>
                                    이 코드를 직원에게 전해 주세요. 7일 안에 한 번만 쓸 수 있습니다.
                                  </p>
                              </>)}
                              {v.mbs.map((x, i) => (
                                <div key={i} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                                    <strong>
                                      {x.n}
                                    </strong>
                                    <div style={{ display: 'flex', gap: '8px' }}>
                                      <button className="b" aria-label={x.l} onClick={x.go}>
                                        {x.ask ? '취소' : '내보내기'}
                                      </button>
                                      {x.ask && (
                                        <button className="b" onClick={x.ok} style={{ background: '#B02A35', borderColor: '#B02A35', color: '#FFFFFF' }}>
                                            내보내기
                                          </button>
                                      )}
                                    </div>
                                  </div>
                              ))}
                              {v.mbNone && (
                                <p style={{ color: '#66636E' }}>
                                    연결된 관리자가 없습니다.
                                  </p>
                              )}
                            </section>
                        )}
                      </div>
                    <p style={{ fontSize: '12px', color: '#66636E' }}>
                        아이콘: Stratis UI Icons, CC BY 4.0
                      </p>
                  </>)}
                </main>
              </div>
            </div>
        )}
        {v.modal && (
          <div onKeyDown={v.esc} style={{ position: 'fixed', inset: '0', background: 'rgba(41,38,51,.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 16px', zIndex: '20' }}>
              <div role="dialog" aria-modal="true" aria-label={v.mTitle} style={{ background: '#FFFFFF', borderRadius: '12px', width: '100%', maxWidth: '600px', maxHeight: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flex: 'none', padding: '20px 26px 14px', borderBottom: '1px solid #EDECF0' }}>
                  <h2 style={{ fontSize: '22px' }}>
                    {v.mTitle}
                  </h2>
                  <button className="ic xb" aria-label="닫기" title="닫기" onClick={v.close} style={{ flex: 'none', marginRight: '-11px' }}>
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5" />
                    </svg>
                  </button>
                </div>
                <div className="pb" data-pb="1">
                  {v.mRs && <Roster v={v} />}
                  {v.mMv && <Moves v={v} />}
                  {v.mMq && <Ask v={v} />}
                  {v.mClass && (<>
                    {v.isNew && (
                        <div role="radiogroup" aria-label="추가 방법" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
                            {(v.addKinds || []).map((k, kI) => (<Fragment key={kI}>
                              <button className="rc" role="radio" aria-checked={k.on} onClick={k.go}>
                                  <span className="dot" aria-hidden="true" />
                                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d={k.p} />
                                  </svg>
                                  <span>
                                    {k.t}
                                  </span>
                                </button>
                            </Fragment>))}
                          </div>
                      )}
                    <label className="f">
                        클래스 이름
                        <input value={v.f.title} onChange={v.fTitle} placeholder="예: 성인 기초 발레" />
                      </label>
                    <label className="f">
                        담당 강사
                        <select value={v.f.teacher} onChange={v.fTeacher}>
                          <option value="">
                            강사 미정
                          </option>
                          {(v.teachers || []).map((t, tI) => (<Fragment key={tI}>
                            <option value={t.n}>
                                {t.n}
                              </option>
                          </Fragment>))}
                          <option value="+">
                            직접 입력
                          </option>
                        </select>
                      </label>
                    {v.newT && (
                        <label className="f">
                            강사 이름
                            <input value={v.f.nt} onChange={v.fNt} placeholder="저장하면 강사 목록에도 등록됩니다" />
                          </label>
                      )}
                    {v.f.at && (
                        <div className="sg2">
                            <label className="sr">
                              <span>
                                <strong>
                                  매주 반복
                                </strong>
                              </span>
                              <input type="checkbox" role="switch" className="sw" checked={!!v.f.rep} onChange={v.fRep} />
                            </label>
                          </div>
                      )}
                    <div>
                        <strong style={{ fontSize: '14px' }}>
                          요일
                        </strong>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '6px', marginTop: '6px' }}>
                          {(v.dayPick || []).map((d, dI) => (<Fragment key={dI}>
                            <button className="b" aria-pressed={d.on} onClick={d.pick} style={{ padding: '0', background: d.bg, color: d.co }}>
                                {d.t}
                              </button>
                          </Fragment>))}
                        </div>
                      </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '12px' }}>
                        <label className="f">
                          시작
                          <input type="time" step="300" value={v.f.s} onChange={v.tS} aria-describedby="tw" style={{ borderColor: v.sBd }} />
                        </label>
                        <label className="f">
                          종료
                          <input type="time" step="300" value={v.f.e} onChange={v.tE} />
                        </label>
                        <label className="f">
                          수업 시간(분)
                          <input inputMode="numeric" value={v.f.du} onChange={v.tD} placeholder="예: 80" />
                        </label>
                      </div>
                    {v.tw && (
                        <p id="tw" role="alert" style={{ fontSize: '14px', color: v.twCo, fontWeight: v.twFw }}>
                            {v.tw}
                          </p>
                      )}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '12px' }}>
                        <label className="f">
                          수강 인원
                          <input inputMode="numeric" value={v.f.cap} onChange={v.fCap} placeholder="명" />
                        </label>
                        <label className="f">
                          레벨
                          <select value={v.f.lv} onChange={v.fLv}>
                            {(v.lvOpts || []).map((o, oI) => (<Fragment key={oI}>
                              <option value={o.v}>
                                  {o.t}
                                </option>
                            </Fragment>))}
                          </select>
                        </label>
                        <label className="f">
                          홀
                          <select value={v.f.room} onChange={v.fRoom}>
                            {(v.rmOpts || []).map((o, oI) => (<Fragment key={oI}>
                              <option value={o.v}>
                                  {o.t}
                                </option>
                            </Fragment>))}
                            <option value="">
                              홀 미정
                            </option>
                            <option value="+">
                              직접 입력
                            </option>
                          </select>
                        </label>
                      </div>
                    {v.newRm && (
                        <label className="f">
                            홀 이름
                            <input value={v.f.nr} onChange={v.fNr} placeholder="예: 본관 2층" />
                          </label>
                      )}
                    {v.rcOn && (
                      <button className="b" aria-label="수강생 리스트 보기" style={{ minHeight: '47px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }} onClick={v.rcGo}>
                          <span>{v.rcT}</span>
                          <span style={{ color: '#5323A8' }}>보기</span>
                        </button>
                    )}
                    <div className="ft">
                        <p role="alert" style={{ color: '#B02A35', fontWeight: '700' }}>
                          {v.err}
                        </p>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'flex-end' }}>
                          {v.isEdit && (<>
                            <div style={{ display: 'flex', gap: '10px', marginRight: 'auto' }}>
                                {v.f.cx && (<>
                                  <button className="b" onClick={v.oneOff}>
                                      휴강 취소하기
                                    </button>
                                  <button className="b" onClick={v.notice}>
                                      보강 등록하기
                                    </button>
                                </>)}
                                {v.noCx && (
                                  <button className="b" onClick={v.notice}>
                                      수업 공지하기
                                    </button>
                                )}
                              </div>
                            <button className="b" style={{ color: '#B02A35' }} onClick={v.del}>
                                삭제하기
                              </button>
                            <button className="b" onClick={v.copy}>
                                복사하기
                              </button>
                          </>)}
                          <button className="b p" onClick={v.saveC} disabled={!!v.lock}>
                            저장하기
                          </button>
                        </div>
                      </div>
                  </>)}
                  {v.mPull && (<>
                    {v.made && (
                        <div role="radiogroup" aria-label="추가 방법" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
                            {(v.addKinds || []).map((k, kI) => (<Fragment key={kI}>
                              <button className="rc" role="radio" aria-checked={k.on} onClick={k.go}>
                                  <span className="dot" aria-hidden="true" />
                                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d={k.p} />
                                  </svg>
                                  <span>
                                    {k.t}
                                  </span>
                                </button>
                            </Fragment>))}
                          </div>
                      )}
                    {v.pullPick && (
                        <div role="radiogroup" aria-label="가져오는 방법" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
                            {(v.pullKinds || []).map((k, kI) => (<Fragment key={kI}>
                              <button className="rc" role="radio" aria-checked={k.on} onClick={k.go}>
                                  <span className="dot" aria-hidden="true" />
                                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d={k.p} />
                                  </svg>
                                  <span>
                                    {k.t}
                                  </span>
                                </button>
                            </Fragment>))}
                          </div>
                      )}
                    {v.noPull && (
                        <p style={{ color: '#55525D' }}>
                            아직 등록한 수업이 없습니다. “새로 만들기”로 먼저 추가해 주세요.
                          </p>
                      )}
                    {v.hasPull && (<>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
                            <label className="f">
                              연도
                              <select value={v.pullY} onChange={v.pullSetY}>
                                {(v.pullYs || []).map((y, yI) => (<Fragment key={yI}>
                                  <option value={y.v}>
                                      {y.t}
                                    </option>
                                </Fragment>))}
                              </select>
                            </label>
                            <label className="f">
                              월
                              <select value={v.pullM} onChange={v.pullSetM}>
                                {(v.pullMs || []).map((y, yI) => (<Fragment key={yI}>
                                  <option value={y.v}>
                                      {y.t}
                                    </option>
                                </Fragment>))}
                              </select>
                            </label>
                          </div>
                        {v.pullSame && (<>
                            <div role="list" aria-label="가져올 수업" style={{ display: 'flex', flexDirection: 'column', border: '1px solid #E5E4E9', borderRadius: '10px', padding: '0 14px' }}>
                                {(v.pullList || []).map((k, kI) => (<Fragment key={kI}>
                                  <div role="listitem" style={{ padding: '10px 0', borderBottom: '1px solid #F0EFF3' }}>
                                      <strong>
                                        {k.t}
                                      </strong>
                                      <br />
                                      <span style={{ fontSize: '14px', color: '#55525D' }}>
                                        {k.d}
                                      </span>
                                    </div>
                                </Fragment>))}
                              </div>
                            <div className="ft">
                                <button className="b p" onClick={v.copyM}>
                                  가져오기
                                </button>
                              </div>
                          </>)}
                        {v.pullSome && (<>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                                <strong style={{ fontSize: '14px' }}>
                                  가져올 수업
                                </strong>
                                <button className="b" onClick={v.pullAll}>
                                  {v.pullAllT}
                                </button>
                              </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }} role="group" aria-label="가져올 수업 고르기">
                                {(v.pullList || []).map((k, kI) => (<Fragment key={kI}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', paddingRight: '8px', border: '1px solid #DAD8E0', borderRadius: '10px', background: k.bg }}>
                                      <label style={{ display: 'flex', alignItems: 'center', gap: '12px', minHeight: '52px', padding: '8px 14px', flex: '1 1 0', minWidth: '0', cursor: 'pointer' }}>
                                        <input type="checkbox" checked={!!k.on} onChange={k.go} className="ck" />
                                        <span>
                                          <strong>
                                            {k.t}
                                          </strong>
                                          <br />
                                          <span style={{ fontSize: '14px', color: '#55525D' }}>
                                            {k.d}
                                          </span>
                                        </span>
                                      </label>
                                      <button className="b" aria-label={k.fixL} onClick={k.fix}>
                                        복사
                                      </button>
                                    </div>
                                </Fragment>))}
                              </div>
                            <div className="ft">
                                <p role="alert" style={{ color: '#B02A35', fontWeight: '700' }}>
                                  {v.err}
                                </p>
                                <button className="b p" onClick={v.doPull} disabled={!!v.pullGo}>
                                  {v.pullT}
                                </button>
                              </div>
                          </>)}
                      </>)}
                  </>)}
                  {v.mDel && (<>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', padding: '16px 18px', borderLeft: `4px solid ${v.qBd ?? ''}`, borderRadius: '10px', background: v.qBg }}>
                        <strong style={{ fontSize: '18px' }}>
                          {v.qN}
                        </strong>
                        <span style={{ color: '#4A4652' }}>
                          {v.qW}
                        </span>
                      </div>
                    <div className="ft">
                        <div className="cg">
                          {v.delD && (<>
                            <button className="b ch" onClick={v.delOne} style={{ color: '#B02A35' }}>
                                <span>
                                  이 수업만 삭제하기
                                </span>
                                <span className="cs">
                                  {v.qOne}
                                </span>
                              </button>
                            <button className="b p ch" onClick={v.delOn} style={{ background: '#B02A35', borderColor: '#B02A35', color: '#FFFFFF' }}>
                                <span>
                                  이후 수업도 삭제하기
                                </span>
                                <span className="cs">
                                  {v.qAll}
                                </span>
                              </button>
                          </>)}
                          {v.delSolo && (<>
                            <button className="b" onClick={v.cpBack}>
                                취소
                              </button>
                            <button className="b" onClick={v.delOne} style={{ background: '#B02A35', borderColor: '#B02A35', color: '#FFFFFF' }}>
                                삭제하기
                              </button>
                          </>)}
                        </div>
                      </div>
                  </>)}
                  {v.mAsk && (<>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', padding: '16px 18px', borderLeft: `4px solid ${v.qBd ?? ''}`, borderRadius: '10px', background: v.qBg }}>
                        <strong style={{ fontSize: '18px' }}>
                          {v.qN}
                        </strong>
                        <span style={{ color: '#4A4652' }}>
                          {v.qW}
                        </span>
                      </div>
                    <div className="ft">
                        <div className="cg">
                          <button className="b ch" onClick={v.askOne} style={{  }}>
                            <span>
                              이 클래스만 수정하기
                            </span>
                            <span className="cs">
                              {v.qOne}
                            </span>
                          </button>
                          <button className="b p ch" onClick={v.askOn} style={{  }}>
                            <span>
                              이후 클래스도 수정하기
                            </span>
                            <span className="cs">
                              {v.qAll}
                            </span>
                          </button>
                        </div>
                      </div>
                  </>)}
                  {v.mCopy && (<>
                    <p>
                        <strong style={{ fontSize: '17px' }}>
                          {v.cpT}
                        </strong>
                      </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                        <button className="b" onClick={v.cpPrev} disabled={!!v.cpPn}>
                          이전 달
                        </button>
                        <select aria-label="복사할 연도" value={v.cpY} onChange={v.cpSetY} style={{ minHeight: '44px', border: '1px solid #CBC8D3', borderRadius: '9px', padding: '0 10px', background: '#FFFFFF', fontSize: '17px', fontWeight: '700' }}>
                          {(v.cpYs || []).map((y, yI) => (<Fragment key={yI}>
                            <option value={y.v}>
                                {y.t}
                              </option>
                          </Fragment>))}
                        </select>
                        <select aria-label="복사할 월" value={v.cpM} onChange={v.cpSetM} style={{ minHeight: '44px', border: '1px solid #CBC8D3', borderRadius: '9px', padding: '0 10px', background: '#FFFFFF', fontSize: '17px', fontWeight: '700' }}>
                          {(v.cpMs || []).map((y, yI) => (<Fragment key={yI}>
                            <option value={y.v}>
                                {y.t}
                              </option>
                          </Fragment>))}
                        </select>
                        <button className="b" onClick={v.cpNext} disabled={!!v.cpNn}>
                          다음 달
                        </button>
                      </div>
                    <div role="group" aria-label="복사할 날짜 고르기">
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '6px' }}>
                          {(v.cpDays || []).map((d, dI) => (<Fragment key={dI}>
                            <button aria-label={d.l} title={d.l} aria-pressed={d.on} disabled={!!d.no} onClick={d.go} style={{ minHeight: '40px', padding: '0', border: '0', borderRadius: '9px', background: d.bg, fontSize: '14px', fontWeight: '700' }}>
                                {d.t}
                              </button>
                          </Fragment>))}
                          {(v.cpCells || []).map((k, kI) => (<Fragment key={kI}>
                            <button className="b" aria-label={k.label} aria-pressed={k.on} disabled={!!k.no} onClick={k.go} style={{ padding: '4px 0', minHeight: '52px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', lineHeight: '1.2', visibility: k.vis, background: k.bg, color: k.co }}>
                                <span>
                                  {k.n}
                                </span>
                                <span style={{ fontSize: '12px', fontWeight: '400' }}>
                                  {k.s}
                                </span>
                              </button>
                          </Fragment>))}
                        </div>
                      </div>
                    <div className="ft">
                        <p role="alert" style={{ color: '#B02A35', fontWeight: '700' }}>
                          {v.err}
                        </p>
                        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                          <button className="b" onClick={v.cpBack}>
                            이전으로
                          </button>
                          <button className="b p" onClick={v.doCopy} disabled={!!v.cpNo}>
                            복사하기
                          </button>
                        </div>
                      </div>
                  </>)}
                  {v.mPub && (<>
                    <p>
                        {"공개하면 발레메이트 앱의 "}{v.mName}{" 시간표에 아래 내용이 반영됩니다."}
                      </p>
                    <ul style={{ margin: '0', paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {(v.changes || []).map((c, cI) => (<Fragment key={cI}>
                          <li>
                              {c}
                            </li>
                        </Fragment>))}
                      </ul>
                    {v.hasDraft && (
                        <div style={{ border: '1px solid #DAD8E0', borderRadius: '10px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <label className="sr">
                              <span>
                                <strong>
                                  공지사항에도 함께 올리기
                                </strong>
                              </span>
                              <input type="checkbox" role="switch" className="sw" checked={!!v.alsoPost} onChange={v.setAlso} />
                            </label>
                            {v.alsoPost && (<>
                              {(v.drafts || []).map((d, dI) => (<Fragment key={dI}>
                                  <label className="f">
                                      {d.kind}
                                      <textarea rows={3} value={d.bio} onChange={d.set}></textarea>
                                    </label>
                                </Fragment>))}
                            </>)}
                          </div>
                      )}
                    <div className="ft">
                        <button className="b p" onClick={v.publish}>
                          공개하기
                        </button>
                      </div>
                  </>)}
                  {v.mT && (<>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px' }}>
                        <div style={{ width: '112px', height: '112px', flex: 'none', borderRadius: '50%', overflow: 'hidden', display: 'grid', placeItems: 'center', fontSize: '15px', fontWeight: '700', background: v.hueBg }}>
                          {v.f.photo && (
                            <img src={v.f.photo} alt={v.pAlt} style={{ width: '112px', height: '112px', objectFit: 'cover', display: 'block' }} />
                          )}
                          {v.noPhoto && (
                            <span className="bmw" role="img" aria-label="발레메이트 로고" />
                          )}
                        </div>
                        <div style={{ flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <label className="f">
                            강사 사진
                            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={v.pickPhoto} />
                          </label>
                          <p style={{ fontSize: '14px', color: '#66636E' }}>
                            권장 파일 크기 10MB 이하
                          </p>
                          {v.f.photo && (
                            <button className="b" onClick={v.dropPhoto}>
                                사진 지우기
                              </button>
                          )}
                        </div>
                      </div>
                    <label className="f">
                        강사 이름
                        <input value={v.f.n} onChange={v.fN} />
                      </label>
                    <div className="f">
                        <span>
                          시간표 색
                        </span>
                        <div role="radiogroup" aria-label="시간표 색" style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', padding: '4px' }}>
                          {(v.hues || []).map((h, hI) => (<Fragment key={hI}>
                            <button role="radio" aria-checked={h.on} aria-label={h.t} onClick={h.go} style={{ width: '36px', height: '36px', flex: 'none', border: '0', borderRadius: '50%', color: '#FFFFFF', fontWeight: '700', background: h.c, boxShadow: h.ring }}>
                                {h.sel && (
                                  <svg width="20" height="20" viewBox="5 5 14 14" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block', margin: 'auto' }}>
                                      <path d="M16.8 8.3999L9.64043 15.5999L7.19995 13.1456" />
                                    </svg>
                                )}
                              </button>
                          </Fragment>))}
                        </div>
                      </div>
                    <label className="f">
                        소개와 이력 (선택)
                        <textarea rows={5} value={v.f.bio} onChange={v.fBio} placeholder="한 줄에 하나씩 입력해 주세요"></textarea>
                      </label>
                    <div className="sg2">
                        <label className="sr">
                          <span>
                            <strong>
                              강사 공개하기
                            </strong>
                            <br />
                            <span className="sd">
                              강사에게 공개 동의를 받은 후 활성화해 주세요.
                            </span>
                          </span>
                          <input type="checkbox" role="switch" className="sw" checked={!!v.f.ok} onChange={v.fOk} />
                        </label>
                      </div>
                    <div style={{ border: '1px solid #DAD8E0', borderRadius: '10px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px' }}>
                          <strong>
                            강사 계정
                          </strong>
                          <strong style={{ color: '#5323A8' }}>
                            {v.acText}
                          </strong>
                        </div>
                        {v.acHelp && (
                          <p style={{ whiteSpace: 'pre-line', fontSize: '14px', color: '#55525D' }}>
                              {v.acHelp}
                            </p>
                        )}
                        {v.ac0 && v.acOld && (
                          <button className="b" onClick={v.invite}>
                              초대 코드 만들기
                            </button>
                        )}
                        {v.ac1 && (<>
                          {v.f.code && (<p style={{ background: '#F6F1FE', borderRadius: '10px', padding: '12px', textAlign: 'center', fontSize: '22px', fontWeight: '700', letterSpacing: '.08em' }}>
                              {v.f.code}
                            </p>)}
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                              <button className="b" onClick={v.invite}>
                                새 코드 만들기
                              </button>
                              <button className="b" onClick={v.unlink}>
                                초대 취소
                              </button>
                            </div>
                        </>)}
                        {v.ac2 && (
                          <button className="b" style={{ color: '#B02A35' }} onClick={v.unlink}>
                              계정 연결 끊기
                            </button>
                        )}
                      </div>
                    <div className="ft">
                        <p role="alert" style={{ color: '#B02A35', fontWeight: '700' }}>
                          {v.err}
                        </p>
                        {v.rmAsk && (
                          <div style={{ border: '1px solid #E8C4C8', borderRadius: '10px', background: '#FFF9F9', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                              <strong>
                                {v.rmT}
                              </strong>
                              {v.rmHas && (
                                <label className="f">
                                    앞으로의 수업을 맡을 강사
                                    <select value={v.rmTo} onChange={v.rmSet}>
                                      <option value="">
                                        강사 미정
                                      </option>
                                      {(v.rmWho || []).map((t, tI) => (<Fragment key={tI}>
                                        <option value={t}>
                                            {t}
                                          </option>
                                      </Fragment>))}
                                    </select>
                                  </label>
                              )}
                              <p style={{ fontSize: '14px', color: '#55525D' }}>
                                {v.rmD}
                              </p>
                              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: '8px' }}>
                                <button className="b" onClick={v.rmNo}>
                                  취소
                                </button>
                                <button className="b" style={{ background: '#B02A35', borderColor: '#B02A35', color: '#FFFFFF' }} onClick={v.rmOk}>
                                  삭제하기
                                </button>
                              </div>
                            </div>
                        )}
                        <div className="two">
                          {v.rmCan && (
                            <button className="b" style={{ color: '#B02A35' }} onClick={v.rmGo}>
                                삭제하기
                              </button>
                          )}
                          {v.rmNot && (
                            <button className="b p" onClick={v.saveT} disabled={!!v.lock}>
                                저장하기
                              </button>
                          )}
                        </div>
                      </div>
                  </>)}
                  {v.mDay && (<>
                    {v.dayAllOff && (
                        <p style={{ background: '#FFF0F1', color: '#B02A35', borderRadius: '10px', padding: '12px 14px', fontWeight: '700' }}>
                            이날은 모두 휴강입니다.
                          </p>
                      )}
                    {v.dayNone && (
                        <p style={{ padding: '28px 0', textAlign: 'center', color: '#66636E' }}>
                            등록한 수업이 없습니다.
                          </p>
                      )}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {(v.dayList || []).map((b, bI) => (<Fragment key={bI}>
                          <button className="dl" aria-label={b.label} onClick={b.openM} style={{ background: b.bg, borderLeftColor: b.bd, opacity: b.op }}>
                              <span style={{ flex: 'none', width: '96px', fontWeight: '700' }}>
                                {b.full}
                              </span>
                              <span style={{ flex: '1', minWidth: '0' }}>
                                <strong>
                                  {b.title}
                                </strong>
                                <br />
                                <span style={{ fontSize: '14px', color: '#4A4652' }}>
                                  {b.sub}
                                </span>
                              </span>
                              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#55525D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
                                <path d="M10 7L15 12L10 17" />
                              </svg>
                            </button>
                        </Fragment>))}
                      </div>
                    <div className="ft">
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
                          <button className="b" onClick={v.dayOff} style={{ color: v.dayOffC }}>
                            {v.dayOffText}
                          </button>
                          <button className="b p" onClick={v.dayAdd}>
                            수업 등록하기
                          </button>
                        </div>
                      </div>
                  </>)}
                  {v.mP && (<>
                    <div className="f">
                        <span>
                          종류
                        </span>
                        <div role="radiogroup" aria-label="종류" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(88px, 1fr))', gap: '8px' }}>
                          {(v.pKinds || []).map((k, kI) => (<Fragment key={kI}>
                            <button className="rc" role="radio" aria-checked={k.on} onClick={k.go}>
                                <span className="dot" aria-hidden="true" />
                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                  <path d={k.p} />
                                </svg>
                                <span>
                                  {k.t}
                                </span>
                              </button>
                          </Fragment>))}
                        </div>
                      </div>
                    <label className="f">
                        상품 이름
                        <input value={v.f.n} onChange={v.fN} placeholder="예: 주 2회 정기 수강" />
                      </label>
                    <label className="f">
                        가격(원)
                        <input inputMode="numeric" value={v.f.price} onChange={v.fPrice} />
                      </label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: '16px 12px' }}>
                        <div className="f">
                          <span>
                            {v.cntLabel}
                          </span>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <input aria-label={v.cntLabel} inputMode="numeric" value={v.cntVal} disabled={!!v.cntNo} onChange={v.fCnt} placeholder={v.cntHint} style={{ flex: '1', minWidth: '0' }} />
                            {v.isPass && (
                              <button className="b" aria-pressed={v.freeOn} onClick={v.fFree} style={{ flex: 'none', minHeight: '46px', background: v.freeBg, borderColor: v.freeBd, color: v.freeCo }}>
                                  무제한
                                </button>
                            )}
                          </div>
                        </div>
                        <div className="f">
                          <span>
                            유효기간
                          </span>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <input aria-label="유효기간" inputMode="numeric" value={v.f.days} onChange={v.fDays} style={{ flex: '1', minWidth: '0' }} />
                            <select aria-label="유효기간 단위" value={v.duV} onChange={v.fDu} style={{ flex: 'none', width: '92px' }}>
                              <option>
                                개월
                              </option>
                              <option>
                                일
                              </option>
                            </select>
                          </div>
                        </div>
                      </div>
                    {v.passT && (
                        <p style={{ background: '#F6F1FE', borderRadius: '10px', padding: '12px', fontSize: '14px', fontWeight: '700' }}>
                            {v.passT}
                          </p>
                      )}
                    <div style={{ border: '1px solid #DAD8E0', borderRadius: '10px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <label className="f">
                          할인
                          <select value={v.dk} onChange={v.fDk}>
                            <option>
                              할인 없음
                            </option>
                            <option>
                              금액으로 할인
                            </option>
                            <option>
                              비율로 할인
                            </option>
                          </select>
                        </label>
                        {v.hasD && (<>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
                              <label className="f">
                                {v.dvL}
                                <input inputMode="numeric" value={v.f.dv} onChange={v.fDv} />
                              </label>
                              <label className="f">
                                할인 종료일 (선택)
                                <input type="date" value={v.f.de} onChange={v.fDe} />
                              </label>
                            </div>
                          <label className="f">
                              할인 이름 (선택)
                              <input value={v.f.dn} onChange={v.fDn} placeholder="예: 신규 등록 할인" />
                            </label>
                          {v.dSum && (
                              <p style={{ background: '#F6F1FE', borderRadius: '10px', padding: '12px', fontWeight: '700' }}>
                                  {v.dSum}
                                </p>
                            )}
                        </>)}
                      </div>
                    <div className="f">
                        <span>
                          사용 가능한 클래스
                        </span>
                        <button className="pf" aria-label={v.pcL} aria-expanded={v.pcX} onClick={v.pcGo}>
                          <span>
                            {v.pcSum}
                          </span>
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#55525D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d={v.pcV} />
                          </svg>
                        </button>
                        {v.pcOpen && (
                          <div className="pp">
                              <div role="radiogroup" aria-label="목록 분류" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', padding: '4px', borderRadius: '10px', background: '#F0EFF4' }}>
                                {(v.pcBy || []).map((k, kI) => (<Fragment key={kI}>
                                  <button className="pby" role="radio" aria-checked={k.on} onClick={k.go}>
                                      {k.t}
                                    </button>
                                </Fragment>))}
                              </div>
                              <input type="search" aria-label="클래스, 레벨, 강사로 찾기" placeholder="클래스, 레벨, 강사로 찾기" value={v.pcQ} onChange={v.pcSetQ} />
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', minHeight: '32px' }}>
                                <span style={{ fontWeight: '400', color: '#66636E' }}>
                                  {v.pcN}
                                </span>
                                <div style={{ display: 'flex', gap: '4px' }}>
                                  {v.pcSome && (
                                    <button className="on1" aria-pressed={v.pcMine} onClick={v.pcOnly}>
                                        {v.pcOnlyT}
                                      </button>
                                  )}
                                  {v.pcHit && (
                                    <button className="on1" onClick={v.pcAdd}>
                                        {v.pcAddT}
                                      </button>
                                  )}
                                </div>
                              </div>
                              <div className="pl" role="group" aria-label="사용 가능한 클래스">
                                {(v.pcs || []).map((c, cI) => (<Fragment key={cI}>
                                  <button className="pr" role="checkbox" aria-checked={c.on} onClick={c.go} style={{ paddingLeft: c.pl, background: c.bg }}>
                                      <span className="bx" aria-hidden="true">
                                        <svg width="14" height="14" viewBox="5 5 14 14" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                          <path d="M16.8 8.3999L9.64043 15.5999L7.19995 13.1456" />
                                        </svg>
                                      </span>
                                      <span style={{ flex: '1', minWidth: '0', fontWeight: c.w }}>
                                        {c.t}
                                      </span>
                                      <span style={{ fontWeight: '400', color: '#66636E' }}>
                                        {c.h}
                                      </span>
                                    </button>
                                </Fragment>))}
                                {v.pcNo && (
                                  <p style={{ padding: '16px', textAlign: 'center', fontWeight: '400', color: '#66636E' }}>
                                      찾는 클래스가 없습니다.
                                    </p>
                                )}
                              </div>
                            </div>
                        )}
                      </div>
                    <label className="f">
                        안내 문구
                        <input value={v.f.bio} onChange={v.fBio} placeholder="예: 등록비 별도" />
                      </label>
                    <div className="sg2">
                        <label className="sr">
                          <span>
                            <strong>
                              공개하기
                            </strong>
                          </span>
                          <input type="checkbox" role="switch" className="sw" checked={!!v.f.ok} onChange={v.fOk} />
                        </label>
                      </div>
                    <div className="ft">
                        <p role="alert" style={{ color: '#B02A35', fontWeight: '700' }}>
                          {v.err}
                        </p>
                        {v.xAsk && (<>
                          <strong style={{ fontSize: '16px' }}>
                              {v.xT}
                            </strong>
                          {v.xNote && (
                              <p style={{ fontSize: '14px', color: '#55525D' }}>
                                  {v.xNote}
                                </p>
                            )}
                          <div className="two">
                              <button className="b" onClick={v.xNo}>
                                취소
                              </button>
                              <button className="b" onClick={v.xOk} style={{ background: '#B02A35', borderColor: '#B02A35', color: '#FFFFFF' }}>
                                삭제하기
                              </button>
                            </div>
                        </>)}
                        <div className="two">
                          {v.xCan && (
                            <button className="b" style={{ color: '#B02A35' }} onClick={v.xGo}>
                                삭제하기
                              </button>
                          )}
                          {v.xNot && (
                            <button className="b p" onClick={v.saveP} disabled={!!v.lock}>
                                저장하기
                              </button>
                          )}
                        </div>
                      </div>
                  </>)}
                  {v.mStu && (<>
                    <label className="f">
                        이름
                        <input value={v.f.n} onChange={v.fN} />
                      </label>
                    <label className="f">
                        전화번호
                        <input inputMode="numeric" value={v.f.tel} onChange={v.suTel} placeholder="010-0000-0000" />
                      </label>
                    <label className="f">
                        메모 (선택)
                        <textarea rows={3} value={v.f.memo} onChange={v.suMemo}></textarea>
                      </label>
                    {v.suP && (<>
                        <label className="f">
                            수강권 (선택)
                            <select value={v.gvPi} onChange={v.gvPick}>
                              <option value="">
                                미지급
                              </option>
                              {(v.gvPs || []).map((k, kI) => (<Fragment key={kI}>
                                <option value={k.v}>
                                    {k.t}
                                  </option>
                              </Fragment>))}
                            </select>
                          </label>
                        {v.gvOn && (<>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: '16px 12px' }}>
                                <label className="f">
                                  시작일
                                  <input type="date" value={v.f.s} onChange={v.gvS} />
                                </label>
                                <label className="f">
                                  종료일
                                  <input type="date" value={v.f.e} onChange={v.gvE} />
                                </label>
                              </div>
                            {v.gvCnt && (
                                <label className="f">
                                    {v.gvCntL}
                                    <input inputMode="numeric" value={v.f.left} onChange={v.gvLeft} />
                                  </label>
                              )}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: '16px 12px' }}>
                                <label className="f">
                                  결제 방법
                                  <select value={v.f.by} onChange={v.gvBy}>
                                    <option value="">
                                      결제 방법 선택
                                    </option>
                                    {(v.gvBys || []).map((k, kI) => (<Fragment key={kI}>
                                      <option value={k}>
                                          {k}
                                        </option>
                                    </Fragment>))}
                                  </select>
                                </label>
                                <label className="f">
                                  결제 금액(원)
                                  <input inputMode="numeric" value={v.f.price} onChange={v.fPrice} />
                                </label>
                              </div>
                            {v.gvPaid && (
                                <label className="f">
                                    결제일
                                    <input type="date" value={v.f.dt} onChange={v.gvDt} />
                                  </label>
                              )}
                            <Slots v={v} />
                          </>)}
                      </>)}
                    {v.acOn && (
                        <div style={{ border: '1px solid #DAD8E0', borderRadius: '10px', padding: '14px 16px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                            <div style={{ flex: '1 1 200px' }}>
                              <strong>
                                발레메이트 앱
                              </strong>
                              <p aria-live="polite" style={{ fontSize: '14px', color: v.acC }}>
                                {v.acT}
                              </p>
                            </div>
                            {v.acYes && (
                              <button className="b" onClick={v.acAsk}>
                                  연결 해제하기
                                </button>
                            )}
                            {v.acNo && (
                              <button className="b" onClick={v.acLink}>
                                  앱 연결하기
                                </button>
                            )}
                            {v.acCutOn && (
                              <div style={{ display: 'flex', gap: '8px' }}>
                                  <button className="b" onClick={v.acBack}>
                                    취소
                                  </button>
                                  <button className="b" onClick={v.acCut} style={{ background: '#B02A35', borderColor: '#B02A35', color: '#FFFFFF' }}>
                                    해제하기
                                  </button>
                                </div>
                            )}
                          </div>
                      )}
                    <div className="ft">
                        <p role="alert" style={{ color: '#B02A35', fontWeight: '700' }}>
                          {v.err}
                        </p>
                        {v.suAsk && (<>
                          <strong style={{ fontSize: '16px' }}>
                              {v.suAskT}
                            </strong>
                          <p style={{ fontSize: '14px', color: '#55525D' }}>
                              {v.suAskD}
                            </p>
                          <div className="two">
                              <button className="b" onClick={v.suAskNo}>
                                취소
                              </button>
                              <button className="b" onClick={v.suDel} style={{ background: '#B02A35', borderColor: '#B02A35', color: '#FFFFFF' }}>
                                {v.suDelT}
                              </button>
                            </div>
                        </>)}
                        <div className="two">
                          {v.suCan && (
                            <button className="b" style={{ color: '#B02A35' }} onClick={v.suAskGo}>
                                {v.suDelT}
                              </button>
                          )}
                          {v.suNot && (
                            <button className="b p" onClick={v.suSave} disabled={!!v.lock}>
                                저장하기
                              </button>
                          )}
                        </div>
                      </div>
                  </>)}
                  {v.mInv && (<>
                    <div role="radiogroup" aria-label="연결 방법" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', padding: '4px', borderRadius: '10px', background: '#F0EFF4' }}>
                        {(v.ivTabs || []).map((k, kI) => (<Fragment key={kI}>
                          <button className="pby" role="radio" aria-checked={k.on} onClick={k.go}>
                              {k.t}
                            </button>
                        </Fragment>))}
                      </div>
                    {v.ivById && (<>
                        <label className="f">
                            {v.ivIdL}
                            <input value={v.f.aid} onChange={v.ivSetId} type="email" inputMode="email" autoCapitalize="none" placeholder="수강생이 앱에 가입한 이메일" />
                          </label>
                        <p style={{ fontSize: '14px', color: '#66636E' }}>
                            수강생이 앱에서 수락하면 연결됩니다.
                          </p>
                        <div className="ft">
                            <div className="two">
                              <button className="b p" onClick={v.ivAsk} disabled={!!v.ivIdNo}>
                                연결 요청하기
                              </button>
                            </div>
                          </div>
                      </>)}
                    {v.ivByCode && (<>
                        <div style={{ background: '#F6F1FE', borderRadius: '10px', padding: '22px 16px', textAlign: 'center' }}>
                            <p style={{ fontSize: '14px', color: '#55525D' }}>
                              {v.ivWho}
                            </p>
                            <strong style={{ display: 'block', marginTop: '4px', fontSize: '32px', letterSpacing: '4px', fontVariantNumeric: 'tabular-nums' }}>
                              {v.ivCode}
                            </strong>
                            <p style={{ marginTop: '4px', fontSize: '14px', color: '#55525D' }}>
                              30일 안에 한 번 쓸 수 있습니다.
                            </p>
                          </div>
                        <div className="f">
                            <span>
                              보낼 내용
                            </span>
                            <p style={{ whiteSpace: 'pre-line', border: '1px solid #DAD8E0', borderRadius: '10px', padding: '14px 16px', fontSize: '16px', fontWeight: '400', overflowWrap: 'anywhere' }}>
                              {v.ivText}
                            </p>
                          </div>
                        <div className="ft">
                            <div className="two">
                              <button className="b" onClick={v.ivCopy}>
                                복사하기
                              </button>
                              <button className="b kk" style={{ minHeight: '44px' }} onClick={v.ivKakao}>
                                카카오톡으로 보내기
                              </button>
                            </div>
                          </div>
                      </>)}
                  </>)}
                  {v.mGive && (<>
                    <div style={{ background: '#F6F1FE', borderRadius: '10px', padding: '14px 16px' }}>
                        <strong style={{ fontSize: '17px' }}>
                          {v.gvWho}
                        </strong>
                        <br />
                        {v.gvTel}
                      </div>
                    {v.gvNew && (
                        <label className="f">
                            수강권
                            <select value={v.gvPi} onChange={v.gvPick}>
                              <option value="">
                                수강권 선택
                              </option>
                              {(v.gvPs || []).map((k, kI) => (<Fragment key={kI}>
                                <option value={k.v}>
                                    {k.t}
                                  </option>
                              </Fragment>))}
                            </select>
                          </label>
                      )}
                    {v.gvNoP && (
                        <button className="b" onClick={v.gvToP}>
                            수강권 먼저 등록하기
                          </button>
                      )}
                    {v.gvOn && (<>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: '16px 12px' }}>
                            <label className="f">
                              시작일
                              <input type="date" value={v.f.s} onChange={v.gvS} />
                            </label>
                            <label className="f">
                              종료일
                              <input type="date" value={v.f.e} onChange={v.gvE} />
                            </label>
                          </div>
                        {v.gvCnt && (
                            <label className="f">
                                {v.gvCntL}
                                <input inputMode="numeric" value={v.f.left} onChange={v.gvLeft} />
                              </label>
                          )}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: '16px 12px' }}>
                            <label className="f">
                              결제 방법
                              <select value={v.f.by} onChange={v.gvBy}>
                                <option value="">
                                  결제 방법 선택
                                </option>
                                {(v.gvBys || []).map((k, kI) => (<Fragment key={kI}>
                                  <option value={k}>
                                      {k}
                                    </option>
                                </Fragment>))}
                              </select>
                            </label>
                            <label className="f">
                              결제 금액(원)
                              <input inputMode="numeric" value={v.f.price} onChange={v.fPrice} />
                            </label>
                          </div>
                        {v.gvPaid && (
                            <label className="f">
                                결제일
                                <input type="date" value={v.f.dt} onChange={v.gvDt} />
                              </label>
                          )}
                            <Slots v={v} />
                        <label className="f">
                            메모 (선택)
                            <input value={v.f.memo} onChange={v.suMemo} />
                          </label>
                      </>)}
                    <div className="ft">
                        <p role="alert" style={{ color: '#B02A35', fontWeight: '700' }}>
                          {v.err}
                        </p>
                        {v.suAsk && (<>
                          <strong style={{ fontSize: '16px' }}>
                              {v.suAskT}
                            </strong>
                          <p style={{ fontSize: '14px', color: '#55525D' }}>
                              {v.suAskD}
                            </p>
                          <div className="two">
                              <button className="b" onClick={v.suAskNo}>
                                취소
                              </button>
                              <button className="b" onClick={v.suDel} style={{ background: '#B02A35', borderColor: '#B02A35', color: '#FFFFFF' }}>
                                {v.suDelT}
                              </button>
                            </div>
                        </>)}
                        <div className="two">
                          {v.suCan && (
                            <button className="b" style={{ color: '#B02A35' }} onClick={v.suAskGo}>
                                {v.suDelT}
                              </button>
                          )}
                          {v.suNot && (
                            <button className="b p" onClick={v.gvSave} disabled={!!v.lock}>
                                {v.gvSaveT}
                              </button>
                          )}
                        </div>
                      </div>
                  </>)}
                  {v.mE && (<>
                    {v.f.quick && (<>
                        {v.qTabs && (
                            <div role="radiogroup" aria-label="공지 종류" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '8px' }}>
                                {(v.qKinds || []).map((k, kI) => (<Fragment key={kI}>
                                  <button className="rc" role="radio" aria-checked={k.on} onClick={k.go}>
                                      <span className="dot" aria-hidden="true" />
                                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                        <path d={k.p} />
                                      </svg>
                                      <span>
                                        {k.t}
                                      </span>
                                    </button>
                                </Fragment>))}
                              </div>
                          )}
                        <div style={{ background: '#F6F1FE', borderRadius: '10px', padding: '14px 16px' }}>
                            <strong style={{ fontSize: '17px' }}>
                              {v.qT}
                            </strong>
                            <br />
                            {v.qD}
                          </div>
                        {v.nar && (
                            <button className="b" onClick={v.widen}>
                                다른 수업도 함께 고르기
                              </button>
                          )}
                      </>)}
                    {v.noQuick && (
                        <div className="f">
                            <span>
                              분류
                            </span>
                            <div role="radiogroup" aria-label="분류" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(88px, 1fr))', gap: '8px' }}>
                              {(v.eKinds || []).map((k, kI) => (<Fragment key={kI}>
                                <button className="rc" role="radio" aria-checked={k.on} onClick={k.go}>
                                    <span className="dot" aria-hidden="true" />
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                      <path d={k.p} />
                                    </svg>
                                    <span>
                                      {k.t}
                                    </span>
                                  </button>
                              </Fragment>))}
                            </div>
                          </div>
                      )}
                    {v.isMk && (<>
                        {v.mkPick && (<>
                            <label className="f">
                                <select aria-label="휴강한 수업" value={v.f.mk} onChange={v.mkC}>
                                  <option value="">
                                    휴강한 수업을 선택해 주세요
                                  </option>
                                  {(v.mkOpts || []).map((t, tI) => (<Fragment key={tI}>
                                    <option value={t.v}>
                                        {t.t}
                                      </option>
                                  </Fragment>))}
                                </select>
                              </label>
                            {v.mkNone && (
                                <p style={{ fontSize: '14px', color: '#B02A35', fontWeight: '700' }}>
                                    보강할 휴강 수업이 없습니다. 휴강을 먼저 등록해 주세요.
                                  </p>
                              )}
                          </>)}
                        <label className="f">
                            강사
                            <select value={v.f.mH} onChange={v.mkH}>
                              <option value="">
                                강사 미정
                              </option>
                              {(v.tNames || []).map((t, tI) => (<Fragment key={tI}>
                                <option value={t}>
                                    {t}
                                  </option>
                              </Fragment>))}
                            </select>
                          </label>
                        <label className="f">
                            보강 날짜
                            <input type="date" min={v.today} value={v.f.mDay} onChange={v.mkD} />
                          </label>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
                            <label className="f">
                              시작
                              <input type="time" step="300" value={v.f.mS} onChange={v.mkS} />
                            </label>
                            <label className="f">
                              수업 시간(분)
                              <input inputMode="numeric" value={v.f.mU} onChange={v.mkU} />
                            </label>
                          </div>
                        {v.mkSum && (
                            <p style={{ fontSize: '14px', color: '#55525D' }}>
                                {v.mkSum}
                              </p>
                          )}
                        {v.mkWarn && (
                            <p role="alert" style={{ fontSize: '14px', color: '#B02A35', fontWeight: '700' }}>
                                {v.mkWarn}
                              </p>
                          )}
                      </>)}
                    {v.isSch2 && (
                        <div style={{ background: '#F6F1FE', borderRadius: '12px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            <p>
                              {v.schHint}
                            </p>
                            <button className="b" onClick={v.toTime}>
                              시간표에서 수정하기
                            </button>
                          </div>
                      )}
                    {v.isSub && (<>
                        {v.isSubW && (<>
                            <label className="f">
                                수업을 못 하는 강사
                                <select value={v.f.tch} onChange={v.subT}>
                                  <option value="">
                                    강사를 선택해 주세요
                                  </option>
                                  {(v.tNames || []).map((t, tI) => (<Fragment key={tI}>
                                    <option value={t}>
                                        {t}
                                      </option>
                                  </Fragment>))}
                                </select>
                              </label>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
                                <label className="f">
                                  시작 날짜
                                  <input type="date" min={v.today} value={v.f.day} onChange={v.offFrom} />
                                </label>
                                <label className="f">
                                  마지막 날(선택)
                                  <input type="date" min={v.f.day} value={v.f.dayE} onChange={v.offTo} />
                                </label>
                              </div>
                          </>)}
                        {v.hasSubW && (
                            <label className="f">
                                모든 수업을 대신할 강사 (선택)
                                <input list="subs" value={v.subAllN} onChange={v.subAllSet} placeholder="이름을 입력하면 아래 수업에 모두 들어갑니다" autoComplete="off" />
                              </label>
                          )}
                        <datalist id="subs">
                            {(v.subNames || []).map((t, tI) => (<Fragment key={tI}>
                              <option value={t}></option>
                            </Fragment>))}
                          </datalist>
                        {v.nar && (<>
                            {(v.subList || []).map((k, kI) => (<Fragment key={kI}>
                                <label className="f">
                                    대체 강사
                                    <input list="subs" value={k.n} onChange={k.setN} placeholder="대체할 강사 이름을 입력해 찾기" autoComplete="off" />
                                  </label>
                                {k.warn && (
                                    <p role="alert" style={{ fontSize: '14px', color: '#B02A35', fontWeight: '700' }}>
                                        {k.warn}
                                      </p>
                                  )}
                              </Fragment>))}
                          </>)}
                        {v.notNar && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }} role="group" aria-label="수업마다 정하기">
                                {(v.subList || []).map((k, kI) => (<Fragment key={kI}>
                                  <div style={{ border: '1px solid #DAD8E0', borderRadius: '12px', padding: '12px 14px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 14px', background: k.bg }}>
                                      <span style={{ flex: '1 1 180px' }}>
                                        <strong>
                                          {k.t}
                                        </strong>
                                        <br />
                                        <span style={{ fontSize: '14px', color: '#55525D' }}>
                                          {k.d}
                                        </span>
                                      </span>
                                      <label className="f" style={{ flex: '1 1 170px' }}>
                                        <input list="subs" aria-label={k.ql} value={k.n} onChange={k.setN} placeholder="대신할 강사" autoComplete="off" />
                                      </label>
                                      {k.warn && (
                                        <p style={{ flex: '1 1 100%', fontSize: '14px', color: '#B02A35', fontWeight: '700' }}>
                                            {k.warn}
                                          </p>
                                      )}
                                    </div>
                                </Fragment>))}
                              </div>
                          )}
                        {v.subSum && (
                            <p style={{ fontSize: '14px', color: '#55525D' }}>
                                {v.subSum}
                              </p>
                          )}
                      </>)}
                    {v.isOffW && (<>
                        <div style={{ background: '#F6F1FE', borderRadius: '10px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <strong style={{ fontSize: '14px' }}>
                              휴강할 클래스 찾기
                            </strong>
                            <label className="f">
                              강사
                              <input list="offT" value={v.f.q} onChange={v.offQ} placeholder="전체" autoComplete="off" />
                            </label>
                            <datalist id="offT">
                              {(v.tNames || []).map((t, tI) => (<Fragment key={tI}>
                                <option value={t}></option>
                              </Fragment>))}
                            </datalist>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
                              <label className="f">
                                날짜
                                <input type="date" min={v.today} value={v.f.day} onChange={v.offFrom} />
                              </label>
                              <label className="f">
                                마지막 날(선택)
                                <input type="date" min={v.f.day} value={v.f.dayE} onChange={v.offTo} />
                              </label>
                            </div>
                          </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                              <strong style={{ fontSize: '14px' }}>
                                {v.offHead}
                              </strong>
                              {v.hasOff && (
                                <button className="b" onClick={v.offAll}>
                                    {v.offAllT}
                                  </button>
                              )}
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }} role="group" aria-label="휴강할 클래스 고르기">
                              {(v.offList || []).map((k, kI) => (<Fragment key={kI}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '12px', minHeight: '52px', padding: '8px 14px', border: '1px solid #DAD8E0', borderRadius: '12px', background: k.bg }}>
                                    <input type="checkbox" checked={!!k.on} onChange={k.go} className="ck" />
                                    <span>
                                      <strong>
                                        {k.t}
                                      </strong>
                                      <br />
                                      <span style={{ fontSize: '14px', color: '#55525D' }}>
                                        {k.d}
                                      </span>
                                    </span>
                                  </label>
                              </Fragment>))}
                            </div>
                            {v.offSum && (
                              <p style={{ fontSize: '14px', color: '#55525D' }}>
                                  {v.offSum}
                                </p>
                            )}
                          </div>
                      </>)}
                    <label className="f">
                        제목
                        <input value={v.f.n} onChange={v.fN} placeholder="예: 1월 설 연휴 휴강 안내" />
                      </label>
                    {v.isSch2 && (<>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                              <strong style={{ fontSize: '14px' }}>
                                클래스 선택
                              </strong>
                              {v.onHas && (
                                <button className="b" onClick={v.onAll}>
                                    {v.onAllT}
                                  </button>
                              )}
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }} role="group" aria-label="클래스 선택">
                              {(v.onList || []).map((k, kI) => (<Fragment key={kI}>
                                <label style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: '12px', minHeight: '52px', padding: '8px 14px', border: '1px solid #DAD8E0', borderRadius: '12px', background: k.bg }}>
                                    <input type="checkbox" checked={!!k.on} onChange={k.go} className="ck" />
                                    <span>
                                      <strong>
                                        {k.t}
                                      </strong>
                                      <br />
                                      <span style={{ fontSize: '14px', color: '#55525D' }}>
                                        {k.d}
                                      </span>
                                    </span>
                                  </label>
                              </Fragment>))}
                            </div>
                          </div>
                        <label className="f">
                            수업 날짜
                            <input type="date" value={v.f.day} onChange={v.fDay} />
                          </label>
                      </>)}
                    {v.isEv && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
                            <label className="f">
                              시작일
                              <input type="date" value={v.f.s} onChange={v.fS} />
                            </label>
                            <label className="f">
                              종료일
                              <input type="date" value={v.f.e} onChange={v.fE} />
                            </label>
                          </div>
                      )}
                    <label className="f">
                        내용
                        <textarea rows={5} value={v.f.bio} onChange={v.fBio}></textarea>
                      </label>
                    <div className="sg2">
                        <label className="sr">
                          <span>
                            <strong>
                              리스트 상단 고정
                            </strong>
                          </span>
                          <input type="checkbox" role="switch" className="sw" checked={!!v.f.pin} onChange={v.fPin} />
                        </label>
                        <label className="sr">
                          <span>
                            <strong>
                              공개하기
                            </strong>
                          </span>
                          <input type="checkbox" role="switch" className="sw" checked={!!v.f.ok} onChange={v.fOk} />
                        </label>
                      </div>
                    <div className="ft">
                        <p role="alert" style={{ color: '#B02A35', fontWeight: '700' }}>
                          {v.err}
                        </p>
                        {v.xAsk && (<>
                          <strong style={{ fontSize: '16px' }}>
                              {v.xT}
                            </strong>
                          {v.xNote && (
                              <p style={{ fontSize: '14px', color: '#55525D' }}>
                                  {v.xNote}
                                </p>
                            )}
                          <div className="two">
                              <button className="b" onClick={v.xNo}>
                                취소
                              </button>
                              <button className="b" onClick={v.xOk} style={{ background: '#B02A35', borderColor: '#B02A35', color: '#FFFFFF' }}>
                                삭제하기
                              </button>
                            </div>
                        </>)}
                        <div className="two">
                          {v.xCan && (
                            <button className="b" style={{ color: '#B02A35' }} onClick={v.xGo}>
                                삭제하기
                              </button>
                          )}
                          {v.xNot && (
                            <button className="b p" onClick={v.saveE} disabled={!!v.lock}>
                                저장하기
                              </button>
                          )}
                        </div>
                      </div>
                  </>)}
                </div>
              </div>
            </div>
        )}
        {v.shotOn && (
          <div style={{ position: 'fixed', inset: '0', background: 'rgba(41,38,51,.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 16px', zIndex: '20' }}>
              <div role="dialog" aria-modal="true" aria-label={v.shotH} style={{ background: '#FFFFFF', borderRadius: '12px', width: '100%', maxWidth: '760px', maxHeight: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flex: 'none', padding: '20px 26px 14px', borderBottom: '1px solid #EDECF0' }}>
                  <h2 style={{ fontSize: '22px' }}>
                    {v.shotH}
                  </h2>
                  <button className="ic xb" aria-label="닫기" title="닫기" onClick={v.shotX} style={{ flex: 'none', marginRight: '-11px' }}>
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5" />
                    </svg>
                  </button>
                </div>
                <div style={{ padding: '18px 26px 26px', display: 'flex', flexDirection: 'column', gap: '12px', minHeight: '0', overflowY: 'auto' }}>
                  <img src={v.shot} alt={v.shotT} style={{ display: 'block', maxWidth: '100%', maxHeight: '560px', margin: '0 auto', border: '1px solid #E5E4E9' }} />
                  <p style={{ fontSize: '14px', color: '#66636E' }}>
                    {v.shotN}
                  </p>
                </div>
              </div>
            </div>
        )}
        {v.down && (
          <div role="alert" style={{ position: 'fixed', left: '0', right: '0', top: '0', background: '#B02A35', color: '#FFFFFF', padding: '12px 20px', fontWeight: '700', textAlign: 'center', zIndex: '31' }}>
              인터넷 연결이 끊겨 아직 저장되지 않았습니다. 이 창을 닫지 마세요. 연결되면 자동으로 저장합니다.
            </div>
        )}
        {v.toast && (
          <div role="status" style={{ pointerEvents: 'none', position: 'fixed', left: '50%', bottom: '28px', transform: 'translateX(-50%)', background: '#201E26', color: '#FFFFFF', borderRadius: '12px', padding: '14px 20px', fontWeight: '700', zIndex: '30', maxWidth: '90%', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '8px 14px' }}>
              <span>
                {v.toast}
              </span>
            </div>
        )}
      </div>
    </>
  );
}
