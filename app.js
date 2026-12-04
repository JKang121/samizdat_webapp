(async function() {
  // ★ 아래 두 줄에 본인의 Supabase URL과 공개 키(anon/publishable)를 넣으세요!
  const SUPABASE_URL = "https://bcgqkllreqgeugjvtina.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_zD-iNKpmvh8w4k0c4f8m7w_UvSiWgkw";
  
  const SESSION_KEY = "sd_sb_session_v1";
  let currentSession = (() => {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch (_) { return null; }
  })();

  const ACTIVE_KEY = SESSION_KEY + "_last_active";
  const IDLE_MS = 86400000;
  let refreshing = null;
  function saveSession(sess) {
    currentSession = sess;
    if (sess) localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
    else { localStorage.removeItem(SESSION_KEY); localStorage.removeItem(ACTIVE_KEY); }
  }
  function storedSession() { try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch (_) { return null; } }
  function idleExpired() { const n=Number(localStorage.getItem(ACTIVE_KEY)); return n>0 && Date.now()-n>=IDLE_MS; }
  function expireSession() {
    saveSession(null); state.user=null; state.isAdmin=false;
    const a=document.getElementById("view-auth"), b=document.getElementById("app-shell");
    if(a) a.style.display="flex"; if(b) b.style.display="none";
    document.querySelectorAll("dialog[open]").forEach(d=>d.close());
  }
  function noteActivity() {
    if (!currentSession) return;
    if (idleExpired()) return expireSession();
    localStorage.setItem(ACTIVE_KEY,String(Date.now()));
  }
  function expiry(sess) {
    try {
      let p=sess.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
      return Number(JSON.parse(atob(p.padEnd(Math.ceil(p.length/4)*4,'='))).exp)||0;
    } catch (_) { return Number(sess?.expires_at)||0; }
  }
  async function ensureValidSession(force=false) {
    if(idleExpired()) { expireSession(); return null; }
    if(refreshing) return refreshing;
    const run=async()=>{
      currentSession=storedSession();
      if(!currentSession?.access_token) { expireSession(); return null; }
      if(!force && expiry(currentSession)>Date.now()/1000+60) { state.user=currentSession.user; return currentSession; }
      const old=currentSession;
      if(!old.refresh_token) { expireSession(); return null; }
      const res=await fetch(SUPABASE_URL+'/auth/v1/token?grant_type=refresh_token',{
        method:'POST',headers:{apikey:SUPABASE_ANON_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({refresh_token:old.refresh_token})
      });
      const data=await res.json().catch(()=>({})), latest=storedSession();
      if(!latest || latest.user?.id!==old.user?.id) return null;
      if(!res.ok) {
        if(latest.refresh_token!==old.refresh_token && expiry(latest)>Date.now()/1000+10) { currentSession=latest;state.user=latest.user;return latest; }
        if([400,401,403].includes(res.status)) { expireSession(); return null; }
        throw new Error(data.msg||data.message||'인증 서버 연결 오류');
      }
      saveSession(data);state.user=data.user;return data;
    };
    refreshing=navigator.locks ? navigator.locks.request(SESSION_KEY+'_refresh',run) : run();
    try{return await refreshing;}finally{refreshing=null;}
  }
  async function authFetch(url, options={}) {
    let sess=await ensureValidSession(); if(!sess) throw new Error('다시 로그인해 주세요.');
    const send=x=>{const h=new Headers(options.headers||{});h.set('apikey',SUPABASE_ANON_KEY);h.set('Authorization','Bearer '+x.access_token);return fetch(url,{...options,headers:h});};
    let res=await send(sess);
    if(res.status===401) {sess=await ensureValidSession(true);if(!sess)throw new Error('다시 로그인해 주세요.');res=await send(sess);}
    return res;
  }
  async function api(path, options={}) {
    const res=await authFetch(SUPABASE_URL+'/rest/v1/'+path,{
      ...options,headers:{'Content-Type':'application/json',Prefer:'return=representation',...(options.headers||{})}
    });
    const text=await res.text();let data;
    try{data=text?JSON.parse(text):null;}catch(_){throw new Error('서버 응답 형식 오류 ('+res.status+')');}
    if(!res.ok) {const err=new Error([res.status,data?.code,data?.message||text].filter(Boolean).join(' / '));err.status=res.status;throw err;}
    return data;
  }
  async function rpc(name,args) {return api('rpc/'+name,{method:'POST',body:JSON.stringify(args)});}
  async function write(table, method, body, filters='') {
    const data=await api(table+(filters?'?'+filters:''),{method,body:body===undefined?undefined:JSON.stringify(body)});
    if(!Array.isArray(data)||!data.length) throw new Error('변경된 항목이 없습니다. 권한과 대상 항목을 확인하세요.');
    return data;
  }

  async function sbAuthReq(path, body) {
    const res = await fetch(SUPABASE_URL + "/auth/v1" + path, {
      method: "POST",
      headers: { "apikey": SUPABASE_ANON_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) return { data: null, error: { message: data.error_description || data.msg || data.message || "인증 오류" } };
    if (data.access_token) { saveSession(data); localStorage.setItem(ACTIVE_KEY,String(Date.now())); }
    return { data, error: null };
  }

  function sbFrom(table) {
    let query = [], method = "GET", payload = null, singleMode = false;
    const builder = {
      select(cols = "*") { query.push("select=" + encodeURIComponent(cols)); return builder; },
      eq(col, val) { query.push(encodeURIComponent(col) + "=eq." + encodeURIComponent(val)); return builder; },
      order(col, opt = {}) { query.push("order=" + encodeURIComponent(col) + "." + (opt.ascending === false ? "desc" : "asc")); return builder; },
      single() { singleMode = true; return builder; },
      maybeSingle() { singleMode = true; return builder; },
      insert(obj) { method = "POST"; payload = obj; return builder; },
      update(obj) { method = "PATCH"; payload = obj; return builder; },
      delete() { method = "DELETE"; return builder; },
      then(resolve,reject) {
        return (async()=>{
          try {
            const data=await api(table+(query.length?'?'+query.join('&'):''),{
              method,body:payload?JSON.stringify(payload):undefined
            });
            return {data:singleMode?(Array.isArray(data)?data[0]||null:data):data,error:null};
          } catch(err) {return {data:null,error:{message:err.message,status:err.status}};}
        })().then(resolve,reject);
      }
    };
    return builder;
  }

  // PT2
  const sb = {
    from: sbFrom,
    auth: {
      signInWithPassword: ({ email, password }) => sbAuthReq("/token?grant_type=password", { email, password }),
      signUp: ({ email, password }) => sbAuthReq("/signup", { email, password }),
      signOut: async () => { saveSession(null); location.reload(); }
    }
  };

  const ASYNC_INTERVAL = 10;
  const TICKET_CHANCE = 0.4;
  const BASE_INTRUSION_CHANCE = 0.25;
  const MAX_INTRUSION_CHANCE = 0.65;
  const SUPPLY_COOLDOWN_MS = 12 * 60 * 60 * 1000;

  const ASYNC_HOOKS = [
    "단파 라디오 잡음 사이로 BBC 러시아어 방송의 짧은 소식이 스쳐 지나간다.",
    "창밖 눈보라가 거세지며 난방 파이프가 삐걱거립니다. 주방 공기가 차가워진다.",
    "시내 문구점과 인쇄소 주변의 분위기가 예전 같지 않다는 소문이 들린다.",
    "밤바람에 실려 온 소문인지, 다른 도시 사미즈다트 소식인지 모를 이야기가 남는다.",
    "복도 끝 전등이 한 번 깜빡이더니 다시 켜진다. 오래된 건물의 낡은 배선 소음일까?"
  ];

  const SYNC_EVENTS = [
    "복도 끝에서 무거운 발소리가 가까워진다. 옆집 문고리가 달칵인다.",
    "먹지 한 장이 구겨지며 글씨가 겹쳐 찍힌다. 손끝에 보라색 잉크가 번진다.",
    "창밖 골목에서 자동차 헤드라이트 불빛이 벽면을 스치며 멈춘다.",
    "문장의 수위가 높아진다. 이대로 먹지 4장에 남길 것인지 결단이 필요하다.",
    "계단참에서 기침 소리가 들렸다가 잦아든다."
  ];

  const SUPPLY_ROUTES = {
    직장: { rate: 0.7, min: 40, max: 60, ok: "비품 대장을 피해 소련제 리본을 챙겼다.", fail: "비품 수량 차이 이야기가 돈다." },
    암시장: { rate: 0.6, min: 30, max: 85, ok: "벼룩시장 뒷골목에서 은어로 리본을 구했다.", fail: "주변 시선이 느껴져 빈손으로 돌아왔다." },
    외교: { rate: 0.85, min: 90, max: 100, ok: "서방 조력자 루트로 선명한 외국산 리본과 역정보 보호막을 확보했다.", fail: "접선 장소 검문이 강화되어 물러났다." }
  };

  let state = {
    user: currentSession ? currentSession.user : null,
    isAdmin: false, penName: "무명 동지",
    myChars: [], allChars: [], currentCharId: null,
    memos: [], notices: [], notifications: [],
    rooms: [], currentRoomId: null, messages: [],
    manuscripts: [], letters: [], worldEvent: null,
    hudExpanded: false, dmExpanded: false, formMode: "edit", tempPhoto: ""
  };

 //PT3
   function getWorldDateKST() {
    const now = new Date();
    const utcMs = now.getTime();
    const kst = new Date(utcMs + (9 * 3600000));
    return (kst.getUTCFullYear() - 60) + "년 " + (kst.getUTCMonth() + 1) + "월 " + kst.getUTCDate() + "일";
  }
function getWorldYearKST() {
    const now = new Date();
    const utcMs = now.getTime();
    const kst = new Date(utcMs + (9 * 3600000));
    return kst.getUTCFullYear() - 60;
  }

  function calcKoreanAge(birthYear) {
    const y = parseInt(birthYear, 10);
    if (!y || y < 1850 || y > 2000) return "연령 미상";
    const age = getWorldYearKST() - y + 1;
    return y + "년생 " + age + "세";
  }
  
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(k => {
        if (k === "style") node.style.cssText = attrs[k];
        else if (k === "className") node.className = attrs[k];
        else if (k === "text") node.textContent = attrs[k];
        else if (k.startsWith("data-")) node.setAttribute(k, attrs[k]);
        else node[k] = attrs[k];
      });
    }
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach(c => {
        if (typeof c === "string") node.appendChild(document.createTextNode(c));
        else if (c) node.appendChild(c);
      });
    }
    return node;
  }

  function injectStyles() {
    const css = [
      ":root { --bg-main:#120d0b; --bg-card:#1a1412; --bg-input:#0e0a08; --border-red:#991b1b; --border-sub:#3f2e26; --accent-gold:#fcd34d; --text-main:#f5ebd6; --text-sub:#a8a29e; }",
      "* { box-sizing:border-box; margin:0; padding:0; }",
      "body { background:var(--bg-main); color:var(--text-main); font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo',sans-serif; font-size:14px; line-height:1.5; padding-bottom:84px; }",
      ".top-bar { position:sticky; top:0; z-index:200; background:#1a1412; border-bottom:2px solid var(--border-red); padding:10px 14px; display:grid; grid-template-columns:44px 1fr 44px; align-items:cente
