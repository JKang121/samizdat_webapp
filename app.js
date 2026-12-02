(function() {
  const DB_KEY = "samizdat_portal_db_v1";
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
      "body { background:var(--bg-main); color:var(--text-main); font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo',sans-serif; font-size:14px; line-height:1.5; padding-bottom:76px; }",
      ".top-bar { position:sticky; top:0; z-index:100; background:#1a1412; border-bottom:2px solid var(--border-red); padding:10px 14px; display:flex; justify-content:space-between; align-items:center; }",
      ".top-title { font-weight:800; color:#ef4444; font-size:15px; }",
      ".char-select { background:#291d18; color:var(--accent-gold); border:1px solid #92400e; border-radius:4px; padding:4px 8px; font-size:12px; font-weight:700; }",
      "#toast-banner { position:fixed; top:56px; left:50%; transform:translateX(-50%); width:calc(100% - 24px); max-width:460px; z-index:9999; background:#2b0d0d; color:#fef2f2; border:1px solid #ef4444; border-left:5px solid #dc2626; border-radius:4px; padding:10px 12px; box-shadow:0 8px 24px rgba(0,0,0,0.85); display:none; font-size:12.5px; }",
      "#toast-banner strong { color:var(--accent-gold); display:block; margin-bottom:2px; }",
      ".container { max-width:520px; margin:0 auto; padding:14px; }",
      ".tab-page { display:none; } .tab-page.active { display:block; }",
      ".card { background:var(--bg-card); border:1px solid var(--border-sub); border-radius:6px; padding:14px; margin-bottom:12px; }",
      ".card-red { border-color:var(--border-red); }",
      ".card-title { font-size:14px; font-weight:700; color:#ef4444; margin-bottom:8px; padding-bottom:6px; border-bottom:1px solid #3f2e26; display:flex; justify-content:space-between; align-items:center; }",
      ".btn { padding:8px 10px; border-radius:4px; font-size:12.5px; font-weight:700; cursor:pointer; border:1px solid transparent; text-align:center; }",
      ".btn-red { background:#991b1b; color:#f5ebd6; border-color:#7f1d1d; }",
      ".btn-gold { background:#291d18; color:#fcd34d; border-color:#92400e; }",
      ".btn-green { background:#1c241e; color:#86efac; border-color:#166534; }",
      ".btn-supply { background:#2a1210; color:#d6a39c; border-color:#63171b; flex:1; }",
      ".btn-dark { background:#292524; color:#e7e5e4; border-color:#57534e; }",
      ".btn-row { display:flex; gap:6px; margin-bottom:8px; flex-wrap:wrap; }",
      "input, textarea { width:100%; background:var(--bg-input); color:var(--text-main); border:1px solid #57534e; border-radius:4px; padding:8px; font-size:13px; margin-bottom:8px; outline:none; font-family:inherit; }",
      "textarea { resize:vertical; min-height:80px; }",
      ".hud-banner { background:#0e0a08; border-left:3px solid #dc2626; padding:10px; margin:10px 0; border-radius:2px; color:#ede0c8; font-size:13px; }",
      ".stat-line { margin-bottom:4px; font-size:13px; } .badge { padding:2px 6px; border-radius:3px; font-size:11px; font-weight:700; }",
      ".badge-work { background:#dc2626; color:#fff; } .badge-idle { background:#292524; color:#a8a29e; }",
      ".log-item { background:#120d0b; border:1px solid #2e221c; border-radius:4px; padding:9px 10px; margin-bottom:8px; }",
      ".log-meta { font-size:11px; color:var(--text-sub); margin-bottom:3px; display:flex; justify-content:space-between; }",
      ".log-tag { color:var(--accent-gold); font-weight:700; }",
      ".unread-dot { display:inline-block; width:7px; height:7px; background:#ef4444; border-radius:50%; margin-right:4px; }",
      ".bottom-nav { position:fixed; bottom:0; left:0; right:0; z-index:100; background:#1a1412; border-top:1px solid #451a1a; display:flex; justify-content:space-around; padding:6px 0 10px; }",
      ".nav-btn { background:none; border:none; color:var(--text-sub); font-size:11px; font-weight:600; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:2px; position:relative; padding:4px 8px; }",
      ".nav-btn.active { color:#ef4444; font-weight:800; }",
      ".nav-badge { position:absolute; top:0; right:2px; background:#dc2626; color:#fff; font-size:10px; padding:0 5px; border-radius:10px; font-weight:700; }",
      "pre.template-box { background:#0e0a08; padding:10px; border-radius:4px; border:1px dashed #57534e; white-space:pre-wrap; font-size:12px; color:#d6d3d1; margin-bottom:8px; }"
    ].join("\n");
    document.head.appendChild(el("style", { text: css }));
  }
  function buildUI() {
    document.body.textContent = "";

    const header = el("header", { className: "top-bar" }, [
      el("div", { className: "top-title", text: "★ 1966 사미즈다트" }),
      el("select", { id: "charSwitcher", className: "char-select" })
    ]);

    const toast = el("div", { id: "toast-banner" }, [
      el("strong", { id: "toast-title", text: "[전보 수신]" }),
      el("span", { id: "toast-body" })
    ]);

    const tabHud = el("section", { id: "tab-hud", className: "tab-page active" }, [
      el("div", { className: "card card-red" }, [
        el("div", { className: "card-title" }, [
          el("span", { text: "타자기 상태 제어기" }),
          el("span", { id: "hud-mode-badge", className: "badge badge-idle", text: "잠복/일상" })
        ]),
        el("div", { className: "stat-line" }, ["잉크: ", el("strong", { id: "hud-ink", style: "color:#b91c1c;" })]),
        el("div", { className: "stat-line" }, [
          "티켓: ", el("strong", { id: "hud-ticket", style: "color:#fcd34d;" }),
          " | 감시/난입: ", el("strong", { id: "hud-chance", style: "color:#f87171;" })
        ]),
        el("div", { id: "hud-banner", className: "hud-banner" }),
        el("div", { className: "btn-row" }, [
          el("button", { id: "btn-work", className: "btn btn-red", style: "flex:1;", text: "원고집필 시작" }),
          el("button", { id: "btn-flip", className: "btn btn-gold", text: "리본뒤집기" }),
          el("button", { id: "btn-camo", className: "btn btn-green", text: "잠복위장" })
        ]),
        el("div", { className: "btn-row" }, [
          el("button", { className: "btn btn-supply", "data-route": "직장", text: "조달:직장" }),
          el("button", { className: "btn btn-supply", "data-route": "암시장", text: "조달:암시장" }),
          el("button", { className: "btn btn-supply", "data-route": "외교", text: "조달:외교" })
        ]),
        el("div", { style: "border-top:1px solid #3f2e26; padding-top:10px; margin-top:6px;" }, [
          el("div", { style: "font-size:12px; color:#a8a29e; margin-bottom:6px;", text: "카페 활동 정산 (글/댓글 작성 후 반영)" }),
          el("div", { className: "btn-row", style: "margin-bottom:0;" }, [
            el("button", { id: "btn-act-1", className: "btn btn-dark", text: "+1 활동 기록" }),
            el("input", { id: "manual-num", type: "number", min: "1", placeholder: "개수", style: "width:70px; margin:0; text-align:center;" }),
            el("button", { id: "btn-act-manual", className: "btn btn-dark", style: "flex:1;", text: "일괄 정산" })
          ])
        ])
      ])
    ]);

    const tabMemo = el("section", { id: "tab-memo", className: "tab-page" }, [
      el("div", { className: "card card-red" }, [
        el("div", { className: "card-title" }, [
          el("span", { id: "memo-header-title", text: "비밀 메모장" }),
          el("span", { style: "font-size:11px; color:#a8a29e;", text: "본인 및 운영진 열람 전용" })
        ]),
        el("div", { id: "memo-bio-box", style: "font-size:12.5px; color:#d6d3d1; margin-bottom:10px; padding:8px; background:#120d0b; border-radius:4px;" }),
        el("div", { style: "display:flex; gap:6px; margin-bottom:12px;" }, [
          el("input", { id: "memo-comment-input", type: "text", placeholder: "비밀 메모에 직접 로그/메모 남기기...", style: "margin:0;" }),
          el("button", { id: "btn-add-memo", className: "btn btn-red", style: "white-space:nowrap;", text: "등록" })
        ]),
        el("div", { id: "memo-log-list" })
      ])
    ]);

    const tabProfile = el("section", { id: "tab-profile", className: "tab-page" }, [
      el("div", { className: "card" }, [
        el("div", { className: "card-title" }, [el("span", { text: "현재 캐릭터 프로필 수정" })]),
        el("label", { style: "font-size:12px; color:#a8a29e;", text: "캐릭터 이름 (코드네임)" }),
        el("input", { id: "prof-name", type: "text" }),
        el("label", { style: "font-size:12px; color:#a8a29e;", text: "신분 / 직업 / 소속" }),
        el("input", { id: "prof-role", type: "text" }),
        el("label", { style: "font-size:12px; color:#a8a29e;", text: "설정 및 특이사항" }),
        el("textarea", { id: "prof-bio", placeholder: "캐릭터 배경, 보유 타자기 모델, 비밀 활동 사유 등" }),
        el("button", { id: "btn-save-prof", className: "btn btn-red", style: "width:100%;", text: "프로필 저장" })
      ]),
      el("div", { className: "card" }, [
        el("div", { className: "card-title" }, [el("span", { text: "새 캐릭터 추가 (다중 캐릭터 지원)" })]),
        el("input", { id: "new-char-name", type: "text", placeholder: "새 캐릭터 이름 입력" }),
        el("input", { id: "new-char-role", type: "text", placeholder: "직업 / 신분" }),
        el("button", { id: "btn-new-char", className: "btn btn-gold", style: "width:100%;", text: "+ 새 캐릭터 생성 및 전환" })
      ])
    ]);
    const tplText = [
      "[1966 사미즈다트 동지 등록부]",
      "• 이름 / 암호명 : ",
      "• 연령 / 외관 : ",
      "• 표면적 직업 : ",
      "• 지하 출판 가담 계기 : ",
      "• 소지품 (타자기 기종 등) : "
    ].join("\n");

    const tabNotice = el("section", { id: "tab-notice", className: "tab-page" }, [
      el("div", { className: "card card-red" }, [
        el("div", { className: "card-title" }, [el("span", { text: "[필독] 1966 사미즈다트 운영 공지" })]),
        el("p", { style: "font-size:13px; color:#e7e5e4; margin-bottom:8px; white-space:pre-line;", text: "동지 여러분, 1966년 소비에트 지하 출판 기록소입니다.\n• 잠복/일상 중 활동 10회마다 단파 라디오 떡밥과 40% 확률로 조달 티켓이 지급됩니다.\n• 원고집필 시작 상태에서는 KGB 감시망이 작동하며, 난입 시 잉크 소실 또는 불시 검문 페널티가 비밀 메모장에 자동 박제됩니다." })
      ]),
      el("div", { className: "card" }, [
        el("div", { className: "card-title" }, [
          el("span", { text: "캐릭터 프로필 작성 양식" }),
          el("button", { id: "btn-copy-tpl", className: "btn btn-gold", style: "padding:3px 8px; font-size:11px;", text: "양식 복사" })
        ]),
        el("pre", { id: "profile-template", className: "template-box", text: tplText })
      ])
    ]);

    const tabNoti = el("section", { id: "tab-noti", className: "tab-page" }, [
      el("div", { className: "card" }, [
        el("div", { className: "card-title" }, [
          el("span", { text: "수신된 전보 및 댓글 알림" }),
          el("button", { id: "btn-read-all", className: "btn btn-dark", style: "padding:3px 8px; font-size:11px;", text: "모두 읽음" })
        ]),
        el("div", { id: "noti-list" })
      ])
    ]);

    const container = el("div", { className: "container" }, [tabHud, tabMemo, tabProfile, tabNotice, tabNoti]);

    const nav = el("nav", { className: "bottom-nav" }, [
      el("button", { className: "nav-btn active", "data-tab": "hud" }, [el("span", { text: "[HUD]" }), el("span", { text: "타자기" })]),
      el("button", { className: "nav-btn", "data-tab": "memo" }, [el("span", { text: "[LOG]" }), el("span", { text: "비밀메모" })]),
      el("button", { className: "nav-btn", "data-tab": "profile" }, [el("span", { text: "[ID]" }), el("span", { text: "프로필" })]),
      el("button", { className: "nav-btn", "data-tab": "notice" }, [el("span", { text: "[DOC]" }), el("span", { text: "공지/양식" })]),
      el("button", { className: "nav-btn", "data-tab": "noti" }, [
        el("span", { text: "[MSG]" }),
        el("span", { text: "알림" }),
        el("span", { id: "nav-unread-badge", className: "nav-badge", style: "display:none;", text: "0" })
      ])
    ]);

    document.body.append(header, toast, container, nav);
  }

  function formatNow() {
    return new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }

  function makeDefaultChar(id, name, role, bio) {
    return {
      id, name, role, bio,
      asyncCount: 0, ink: 100, tickets: 1, riskMult: 1.0,
      intrusionShield: false, workActive: false, flippedInSession: false,
      lastSupplyAt: 0,
      lastBanner: "타자기 리본을 점검했다. 창밖의 밤은 고요하고, 원고지는 아직 비어 있다.",
      memos: [{ time: formatNow(), tag: "시스템", text: "비밀 메모장이 개설되었습니다." }]
    };
  }

  let db = (() => {
    try {
      const raw = JSON.parse(localStorage.getItem(DB_KEY));
      if (raw && raw.chars && raw.chars.length > 0) return raw;
    } catch (_) {}
    return {
      currentId: "char_1",
      chars: [makeDefaultChar("char_1", "아르카디", "인쇄소 식자공", "낡은 에리카 타자기 보유.")],
      notifications: []
    };
  })();

  function saveDB() { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
  function getCurChar() { return db.chars.find(c => c.id === db.currentId) || db.chars; }
  function showToast(title, body) {
    const box = document.getElementById("toast-banner");
    document.getElementById("toast-title").textContent = title;
    document.getElementById("toast-body").textContent = body;
    box.style.display = "block";
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => { box.style.display = "none"; }, 4000);
  }

  function pushLogAndNotify(char, tag, text) {
    const time = formatNow();
    char.memos.unshift({ time, tag, text });
    db.notifications.unshift({ id: "n_" + Date.now() + Math.random(), charName: char.name, time, tag, text, read: false });
    showToast("[" + char.name + " · " + tag + "]", text);
  }

  function makeBar(ink) {
    const c = Math.max(0, Math.min(100, ink));
    const f = Math.round(c / 10);
    return "[" + "█".repeat(f) + "░".repeat(10 - f) + "] " + c + "%";
  }

  function getChance(c) {
    return Math.min(MAX_INTRUSION_CHANCE, Math.max(0.05, BASE_INTRUSION_CHANCE * c.riskMult));
  }

  function renderAll() {
    const c = getCurChar();
    const sel = document.getElementById("charSwitcher");
    sel.textContent = "";
    db.chars.forEach(ch => {
      sel.appendChild(el("option", { value: ch.id, selected: ch.id === c.id, text: ch.name }));
    });

    const badge = document.getElementById("hud-mode-badge");
    badge.textContent = c.workActive ? "타자 작업중" : "잠복/일상";
    badge.className = "badge " + (c.workActive ? "badge-work" : "badge-idle");
    document.getElementById("hud-ink").textContent = makeBar(c.ink);
    document.getElementById("hud-ticket").textContent = c.tickets + "장";
    document.getElementById("hud-chance").textContent = c.intrusionShield
      ? "0% (외교면제)" : Math.round(getChance(c) * 100) + "% (x" + c.riskMult.toFixed(1) + ")";
    document.getElementById("hud-banner").textContent = c.lastBanner;
    document.getElementById("btn-work").textContent = c.workActive ? "작업중단" : "원고집필 시작";

    document.getElementById("memo-header-title").textContent = c.name + "의 비밀 메모장";
    document.getElementById("memo-bio-box").textContent = "[신분] " + (c.role || "미기재") + " — " + (c.bio || "소개글 없음");
    const memoList = document.getElementById("memo-log-list");
    memoList.textContent = "";
    c.memos.forEach(m => {
      memoList.appendChild(el("div", { className: "log-item" }, [
        el("div", { className: "log-meta" }, [
          el("span", { className: "log-tag", text: "[" + m.tag + "]" }),
          el("span", { text: m.time })
        ]),
        el("div", { style: "font-size:13px;", text: m.text })
      ]));
    });

    document.getElementById("prof-name").value = c.name;
    document.getElementById("prof-role").value = c.role;
    document.getElementById("prof-bio").value = c.bio;

    const unreadCount = db.notifications.filter(n => !n.read).length;
    const navBadge = document.getElementById("nav-unread-badge");
    navBadge.style.display = unreadCount > 0 ? "inline-block" : "none";
    navBadge.textContent = unreadCount;

    const notiList = document.getElementById("noti-list");
    notiList.textContent = "";
    if (db.notifications.length === 0) {
      notiList.appendChild(el("div", { style: "color:#a8a29e; font-size:12.5px;", text: "수신된 알림이 없습니다." }));
    } else {
      db.notifications.forEach(n => {
        const leftMeta = el("span");
        if (!n.read) leftMeta.appendChild(el("span", { className: "unread-dot" }));
        leftMeta.appendChild(el("strong", { style: "color:#fca5a5;", text: n.charName }));
        leftMeta.appendChild(document.createTextNode(" · "));
        leftMeta.appendChild(el("span", { className: "log-tag", text: n.tag }));

        notiList.appendChild(el("div", { className: "log-item", style: n.read ? "opacity:0.65;" : "border-color:#991b1b;" }, [
          el("div", { className: "log-meta" }, [leftMeta, el("span", { text: n.time })]),
          el("div", { style: "font-size:12.5px;", text: n.text })
        ]));
      });
    }
  }
  function recordActivity(count) {
    const c = getCurChar();
    if (c.workActive) {
      if (Math.random() < getChance(c)) {
        let msg = "";
        if (c.intrusionShield) {
          c.intrusionShield = false;
          msg = "[외교 역정보 발동] 서방 조력자가 흘린 가짜 정보 덕분에 KGB 검문망을 무사히 따돌렸다.";
        } else if (Math.random() < 0.3) {
          if (Math.random() < 0.5) {
            if (c.tickets > 0) {
              c.tickets -= 1;
              msg = "[KGB 불시 검문] 접선 암호표를 급히 파기했다. (조달 티켓 -1장 몰수)";
            } else {
              c.ink = Math.max(0, c.ink - 18);
              msg = "[KGB 불시 검문 -18%] 몰수될 보급표 대신 먹지 뭉치를 난로에 태웠다.";
            }
          } else {
            const heavyDrop = Math.floor(Math.random() * 11) + 20;
            c.ink = Math.max(0, c.ink - heavyDrop);
            msg = "[KGB 급습 경보 -" + heavyDrop + "%] 발자국 소리에 먹지와 인쇄 원고를 아궁이에 급히 태웠다.";
          }
        } else {
          const drop = Math.floor(Math.random() * 11) + 6;
          c.ink = Math.max(0, c.ink - drop);
          const ev = SYNC_EVENTS[Math.floor(Math.random() * SYNC_EVENTS.length)];
          msg = "[작업 난입: 잉크 -" + drop + "%] " + ev;
        }
        c.lastBanner = msg;
        pushLogAndNotify(c, "난입 기록", msg);
      } else {
        c.lastBanner = "타자기 소리가 방 안을 채운다. 다행히 외부의 이상 징후는 감지되지 않았다.";
      }
    } else {
      const prevSteps = Math.floor(c.asyncCount / ASYNC_INTERVAL);
      c.asyncCount += count;
      const newSteps = Math.floor(c.asyncCount / ASYNC_INTERVAL);
      const earned = newSteps - prevSteps;
      if (earned > 0) {
        let gainedTickets = 0;
        for (let i = 0; i < earned; i++) {
          if (Math.random() < TICKET_CHANCE) gainedTickets += 1;
        }
        c.tickets += gainedTickets;
        const hook = ASYNC_HOOKS[Math.floor(Math.random() * ASYNC_HOOKS.length)];
        const ticketTxt = gainedTickets > 0 ? " [조달 티켓 +" + gainedTickets + "!]" : "";
        const finalMsg = hook + ticketTxt;
        c.lastBanner = finalMsg;
        pushLogAndNotify(c, "접선 떡밥", finalMsg);
      } else {
        const remain = ASYNC_INTERVAL - (c.asyncCount % ASYNC_INTERVAL);
        c.lastBanner = "[+" + count + "회 기록됨] 다음 접선 떡밥까지 " + remain + "회 남았습니다.";
      }
    }
    saveDB(); renderAll();
  }

  function bindEvents() {
    document.getElementById("charSwitcher").onchange = (e) => { db.currentId = e.target.value; saveDB(); renderAll(); };
    document.querySelectorAll(".nav-btn").forEach(btn => {
      btn.onclick = () => {
        const tab = btn.dataset.tab;
        document.querySelectorAll(".tab-page").forEach(p => p.classList.remove("active"));
        document.getElementById("tab-" + tab).classList.add("active");
        document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b === btn));
        if (tab === "noti") { db.notifications.forEach(n => n.read = true); saveDB(); renderAll(); }
      };
    });
    document.getElementById("btn-work").onclick = () => {
      const c = getCurChar();
      if (!c.workActive && c.ink <= 0) { c.lastBanner = "잉크가 0%입니다. 조달하거나 리본뒤집기를 먼저 하세요."; }
      else {
        c.workActive = !c.workActive; c.flippedInSession = false;
        c.lastBanner = c.workActive ? "원고 작업 세션 시작!" : "작업 세션 종료. 잠복 모드로 전환.";
      }
      saveDB(); renderAll();
    };
    document.getElementById("btn-flip").onclick = () => {
      const c = getCurChar();
      if (c.ink > 0 || c.flippedInSession) { c.lastBanner = "리본뒤집기는 잉크 0%일 때 세션당 1회만 가능합니다."; }
      else { c.ink = 15; c.flippedInSession = true; c.lastBanner = "리본을 뒤집어 +15% 임시 확보!"; }
      saveDB(); renderAll();
    };
    document.getElementById("btn-camo").onclick = () => {
      const c = getCurChar();
      if (c.tickets <= 0) { c.lastBanner = "조달 티켓(1장)이 없습니다."; }
      else if (c.riskMult <= 0.5) { c.lastBanner = "이미 잠복위장 상태입니다."; }
      else { c.tickets -= 1; c.riskMult = 0.5; c.lastBanner = "[잠복위장 완료] 난입 확률 10%로 감소!"; }
      saveDB(); renderAll();
    };
    document.querySelectorAll(".btn-supply").forEach(btn => {
      btn.onclick = () => {
        const route = btn.dataset.route;
        const c = getCurChar(); const info = SUPPLY_ROUTES[route]; const now = Date.now();
        if (c.tickets <= 0) { c.lastBanner = "조달 티켓이 없습니다."; }
        else if (now - c.lastSupplyAt < SUPPLY_COOLDOWN_MS) {
          c.lastBanner = "조달 쿨타임 중입니다. 약 " + Math.ceil((SUPPLY_COOLDOWN_MS - (now - c.lastSupplyAt)) / 60000) + "분 후 가능.";
        } else {
          c.tickets -= 1; c.lastSupplyAt = now;
          if (Math.random() < info.rate) {
            const gain = Math.floor(Math.random() * (info.max - info.min + 1)) + info.min;
            c.ink = Math.min(100, c.ink + gain); c.riskMult = 1.0;
            if (route === "외교") c.intrusionShield = true;
            c.lastBanner = "[" + route + " 성공 +" + gain + "%] " + info.ok;
          } else {
            c.riskMult = Math.min(3.2, Number((c.riskMult * 1.8).toFixed(2)));
            c.lastBanner = "[" + route + " 실패] " + info.fail + " (난입 배수 x" + c.riskMult + ")";
          }
        }
        saveDB(); renderAll();
      };
    });
    document.getElementById("btn-act-1").onclick = () => recordActivity(1);
    document.getElementById("btn-act-manual").onclick = () => {
      const inp = document.getElementById("manual-num");
      const val = parseInt(inp.value, 10);
      if (val > 0) { inp.value = ""; recordActivity(val); }
    };
    document.getElementById("btn-add-memo").onclick = () => {
      const c = getCurChar(); const inp = document.getElementById("memo-comment-input");
      const txt = inp.value.trim();
      if (txt) { inp.value = ""; pushLogAndNotify(c, "직접 메모", txt); saveDB(); renderAll(); }
    };
    document.getElementById("btn-save-prof").onclick = () => {
      const c = getCurChar();
      c.name = document.getElementById("prof-name").value.trim() || c.name;
      c.role = document.getElementById("prof-role").value.trim();
      c.bio = document.getElementById("prof-bio").value.trim();
      saveDB(); renderAll(); showToast("[프로필 저장]", c.name + " 동지의 기록부가 갱신되었습니다.");
    };
    document.getElementById("btn-new-char").onclick = () => {
      const name = document.getElementById("new-char-name").value.trim();
      if (!name) return alert("새 캐릭터 이름을 입력하세요.");
      const role = document.getElementById("new-char-role").value.trim();
      const newId = "char_" + Date.now();
      db.chars.push(makeDefaultChar(newId, name, role, ""));
      db.currentId = newId;
      document.getElementById("new-char-name").value = "";
      document.getElementById("new-char-role").value = "";
      saveDB(); renderAll(); showToast("[새 동지 합류]", name + " 캐릭터로 전환되었습니다.");
    };
    document.getElementById("btn-copy-tpl").onclick = () => {
      navigator.clipboard.writeText(document.getElementById("profile-template").textContent).then(() => {
        showToast("[양식 복사 완료]", "프로필 양식이 복사되었습니다.");
      });
    };
    document.getElementById("btn-read-all").onclick = () => {
      db.notifications.forEach(n => n.read = true); saveDB(); renderAll();
    };
  }

  injectStyles();
  buildUI();
  bindEvents();
  renderAll();
})();
