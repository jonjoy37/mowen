// 墨问前端：八区域单页应用，数据存浏览器 localStorage，AI 走后端 /api/chat
const $ = s => document.querySelector(s);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("mowen_" + k)) ?? d } catch { return d } },
  set(k, v) { localStorage.setItem("mowen_" + k, JSON.stringify(v)) }
};
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function toast(t) { const el = $("#toast"); el.textContent = t; el.style.display = "block"; setTimeout(() => el.style.display = "none", 2600); }

// ---------- 语音输入：给每个文本框挂麦克风 ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function addVoice(root = document) {
  root.querySelectorAll("textarea, input[type=text]").forEach(el => {
    if (el.dataset.voice) return; el.dataset.voice = 1;
    const wrap = document.createElement("div"); wrap.className = "voice-wrap";
    el.parentNode.insertBefore(wrap, el); wrap.appendChild(el);
    const btn = document.createElement("button"); btn.className = "mic"; btn.type = "button"; btn.textContent = "🎙 语音";
    let rec = null;
    btn.onclick = () => {
      if (rec) { rec.stop(); return; }
      if (!SR) return toast("当前浏览器不支持语音识别，请用 Chrome/Edge，或手机键盘的麦克风键");
      rec = new SR(); rec.lang = "zh-CN"; rec.continuous = true; rec.interimResults = true;
      btn.classList.add("listening"); btn.textContent = "● 聆听中，点此停止";
      const base = el.value; let final = "";
      rec.onresult = e => { final = ""; for (const r of e.results) if (r.isFinal) final += r[0].transcript;
        el.value = base + final; el.dispatchEvent(new Event("input")); };
      rec.onerror = e => toast(e.error === "not-allowed" ? "麦克风权限被拒绝，请在浏览器设置里允许" : "语音识别出错：" + e.error);
      rec.onend = () => { rec = null; btn.classList.remove("listening"); btn.textContent = "🎙 语音"; };
      rec.start();
    };
    wrap.appendChild(btn);
  });
}

// ---------- 八区域 ----------
const AREAS = [
  ["workspace", "📚 工作区"], ["chat", "💬 对话"], ["calendar", "🗓 日历"], ["notebook", "📓 笔记本"],
  ["learning", "🎓 学习"], ["resources", "🧰 资源"], ["partners", "👥 伙伴"], ["personal", "🪞 个性化"]
];
let area = "chat", mode = "chat", length = "long", chatHistory = store.get("chat", []);

function render() {
  $("#nav").innerHTML = AREAS.map(([k, n]) =>
    `<button class="${k === area ? "on" : ""}" data-a="${k}">${n}</button>`).join("");
  document.querySelectorAll("#nav button").forEach(b => b.onclick = () => { area = b.dataset.a; render(); });
  ({ workspace, chat, calendar, notebook, learning, resources, partners, personal }[area])();
  addVoice($("#main"));
}
const head = (t, s) => `<h2>${t}</h2><p class="sub">${s}</p>`;

function workspace() {
  const ps = store.get("projects", []);
  $("#main").innerHTML = head("工作区", "你的小说项目都在这里，导师对话会共享当前项目上下文。") +
    `<div class="card"><div class="row"><input type="text" id="pt" placeholder="新项目书名，说出来也行">
     <select id="pl" style="width:auto"><option value="long">长篇</option><option value="mid">中篇</option><option value="short">短篇</option></select>
     <button class="btn seal" id="add">新建项目</button></div></div>
     <div class="grid">${ps.map((p, i) => `<div class="card"><b>${esc(p.title)}</b>
       <p><span class="tag">${{long:"长篇",mid:"中篇",short:"短篇"}[p.length]}</span></p>
       <textarea data-i="${i}" placeholder="核心梗 / 进度 / 状态台账…">${esc(p.note)}</textarea>
       <div class="row" style="margin-top:8px"><button class="btn ghost" data-del="${i}">删除</button></div></div>`).join("") || "<p class='sub'>还没有项目，先建一个。</p>"}</div>`;
  $("#add").onclick = () => { const t = $("#pt").value.trim(); if (!t) return toast("先说个书名");
    ps.unshift({ title: t, length: $("#pl").value, note: "" }); store.set("projects", ps); render(); };
  document.querySelectorAll("textarea[data-i]").forEach(t => t.oninput = () => { ps[t.dataset.i].note = t.value; store.set("projects", ps); });
  document.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { ps.splice(b.dataset.del, 1); store.set("projects", ps); render(); });
}

function chat() {
  const modes = [["chat","自由问答"],["deconstruct","拆书"],["concept","立项"],["outline","大纲"],["draft","正文扩写"],["audit","审稿去AI味"]];
  const lens = [["long","长篇总控"],["mid","中篇总控"],["short","短篇总控"]];
  $("#main").innerHTML = head("对话", "导师陪练：选总控与环节，点麦克风直接说。") +
    `<div class="row">${lens.map(([k,n]) => `<button class="chip ${length===k?"on":""}" data-l="${k}">${n}</button>`).join("")}
     <span style="width:12px"></span>${modes.map(([k,n]) => `<button class="chip ${mode===k?"on":""}" data-m="${k}">${n}</button>`).join("")}
     <select id="prov" style="width:auto;margin-left:auto"><option value="">默认服务商</option></select></div>
     <div id="chatlog">${chatHistory.map(m => `<div class="msg ${m.role==="user"?"user":"ai"}">${esc(m.content)}</div>`).join("")}</div>
     <div class="card"><textarea id="inp" placeholder="说说你的想法、贴一段稿子、或者问导师下一步…"></textarea>
     <div class="row" style="margin-top:10px"><button class="btn seal" id="send">发送给导师</button>
     <button class="btn ghost" id="clear">清空对话</button></div></div>`;
  document.querySelectorAll("[data-l]").forEach(b => b.onclick = () => { length = b.dataset.l; render(); });
  document.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { mode = b.dataset.m; render(); });
  fetch("/api/providers").then(r => r.json()).then(d => {
    $("#prov").innerHTML = `<option value="">默认（${esc(d.current.provider)}）</option>` +
      d.providers.map(p => `<option value="${p.id}">${p.name}${p.configured ? "" : "（未配置Key）"}</option>`).join("");
  }).catch(() => {});
  $("#clear").onclick = () => { chatHistory = []; store.set("chat", []); render(); };
  $("#send").onclick = async () => {
    const text = $("#inp").value.trim(); if (!text) return toast("先说点什么");
    chatHistory.push({ role: "user", content: text }); store.set("chat", chatHistory); render();
    const log = $("#chatlog"); log.innerHTML += `<div class="msg ai" id="thinking">导师思考中…</div>`;
    window.scrollTo(0, document.body.scrollHeight);
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, length, provider: $("#prov").value, messages: chatHistory,
          profile: store.get("profile", "") }) });
      const d = await r.json();
      chatHistory.push({ role: "assistant", content: d.reply || ("⚠️ " + (d.error || "出错了")) });
    } catch (e) { chatHistory.push({ role: "assistant", content: "⚠️ 连不上后端，请确认 server.py 正在运行。" }); }
    store.set("chat", chatHistory); render(); window.scrollTo(0, document.body.scrollHeight);
  };
}

function calendar() {
  const logs = store.get("logs", {}); const today = new Date().toISOString().slice(0, 10);
  $("#main").innerHTML = head("日历", "写作打卡：记录每天的字数，断更导师会念叨你。") +
    `<div class="card"><div class="row"><input type="text" id="words" placeholder="今天写了多少字">
     <button class="btn seal" id="checkin">打卡</button></div></div>
     <div class="card">${Object.entries(logs).sort().reverse().slice(0, 30)
       .map(([d, w]) => `<p>${d}　<b>${w}</b> 字</p>`).join("") || "<p class='sub'>还没打过卡。</p>"}</div>`;
  $("#checkin").onclick = () => { const w = parseInt($("#words").value); if (!w) return toast("填个字数");
    logs[today] = (logs[today] || 0) + w; store.set("logs", logs); render(); };
}

function notebook() {
  const notes = store.get("notes", []);
  $("#main").innerHTML = head("笔记本", "灵感随手记：脑洞、人物、场景、台词，先扔进来再说。") +
    `<div class="card"><textarea id="note" placeholder="点麦克风，把刚冒出来的想法说出来…"></textarea>
     <div class="row" style="margin-top:10px"><button class="btn seal" id="save">存入笔记本</button></div></div>` +
    notes.map((n, i) => `<div class="card">${esc(n)}<div class="row" style="margin-top:8px">
      <button class="btn ghost" data-del="${i}">删除</button></div></div>`).join("");
  $("#save").onclick = () => { const t = $("#note").value.trim(); if (!t) return;
    notes.unshift(t); store.set("notes", notes); render(); };
  document.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { notes.splice(b.dataset.del, 1); store.set("notes", notes); render(); });
}

const LESSONS = ["先选总控：长中短篇路线","拆书：核心梗三层","文风蒸馏参数","立项：熟悉套路加新奇","金手指四特征","开局小社会模型","开篇自审十问","卷纲：一卷一矛盾","情绪折线与爽点密度","细纲：前30章滚雪球","六节点因果检验","反派保底线","正文：前300字危机","打斗回合制出牌","震惊分层反应","状态台账","五维评分审稿","血条扣血项排查","防水平行矩阵","十大类AI味扫描","卡文三分支"];
function learning() {
  const done = store.get("lessons", []);
  $("#main").innerHTML = head("学习", "21 节方法论进阶课，来自内置 8 合 1 Skill，学完一节勾一节。") +
    `<div class="card">${LESSONS.map((l, i) => `<p><label style="color:inherit;font-size:16px">
      <input type="checkbox" data-i="${i}" ${done.includes(i) ? "checked" : ""}> 第${i + 1}课 · ${l}</label></p>`).join("")}</div>`;
  document.querySelectorAll("input[type=checkbox]").forEach(c => c.onchange = () => {
    const d = store.get("lessons", []); const i = +c.dataset.i;
    store.set("lessons", c.checked ? [...new Set([...d, i])] : d.filter(x => x !== i)); });
}

function resources() {
  $("#main").innerHTML = head("资源", "Skill 库与稿件体检。完整 Skill 在仓库 skills/ 目录。") +
    `<div class="card"><b>内置 Skill</b><p class="sub">AI 网文创作全链路（8 合 1）：3 个篇幅总控 + 拆书 / 立项 / 大纲 / 扩写 / 审稿五环节，已注入导师系统提示词。</p></div>
     <div class="card"><b>AI 味词频体检</b><textarea id="scan" placeholder="把稿子贴进来，或语音念一段…"></textarea>
     <div class="row" style="margin-top:10px"><button class="btn seal" id="doscan">扫描</button></div>
     <div id="scanout" style="margin-top:12px;line-height:1.9"></div></div>
     <div class="card"><b>AI 服务商</b><div id="provs" class="sub">读取中…</div>
     <p class="sub">配置方法：复制 .env.example 为 .env 填 Key，或改 config.json 选服务商与模型。Claude/Gemini 经 OpenRouter 等 OpenAI 兼容网关接入。</p></div>`;
  $("#doscan").onclick = async () => {
    const r = await fetch("/api/scan", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: $("#scan").value }) }); const d = await r.json();
    $("#scanout").innerHTML = `正文 ${d.chars} 字 · 感叹号 ${d.exclamations} · 破折号 ${d.dashes}<br>` +
      Object.entries(d.words).map(([w, c]) => `<span class="tag">${w} ×${c}</span>`).join(" ");
  };
  fetch("/api/providers").then(r => r.json()).then(d => {
    $("#provs").innerHTML = d.providers.map(p =>
      `${p.configured ? "✅" : "⬜"} ${p.name}（${p.key_env}）`).join("<br>");
  }).catch(() => $("#provs").textContent = "后端未连接");
}

function partners() {
  const cs = store.get("characters", []);
  $("#main").innerHTML = head("伙伴", "角色卡：主角、反派、配角的锚点都在这里，防人设漂移。") +
    `<div class="card"><div class="row"><input type="text" id="cn" placeholder="角色名">
     <input type="text" id="cr" placeholder="定位：主角/反派/配角"></div>
     <textarea id="cd" placeholder="性格、欲望、底线、口头禅、与主角的关系锚点…" style="margin-top:10px"></textarea>
     <div class="row" style="margin-top:10px"><button class="btn seal" id="add">添加角色卡</button></div></div>
     <div class="grid">${cs.map((c, i) => `<div class="card"><b>${esc(c.name)}</b> <span class="tag">${esc(c.role)}</span>
       <p>${esc(c.desc)}</p><button class="btn ghost" data-del="${i}">删除</button></div>`).join("")}</div>`;
  $("#add").onclick = () => { if (!$("#cn").value.trim()) return toast("先说角色名");
    cs.unshift({ name: $("#cn").value, role: $("#cr").value, desc: $("#cd").value }); store.set("characters", cs); render(); };
  document.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { cs.splice(b.dataset.del, 1); store.set("characters", cs); render(); });
}

function personal() {
  $("#main").innerHTML = head("个性化", "作者画像：导师的长期记忆，每次对话都会带上。") +
    `<div class="card"><label>笔名 / 平台 / 频道</label><input type="text" id="p1" value="${esc(store.get("p1", ""))}">
     <label>擅长题材与文风偏好</label><textarea id="p2">${esc(store.get("p2", ""))}</textarea>
     <label>雷区与铁律（导师绝不能犯的）</label><textarea id="p3">${esc(store.get("p3", ""))}</textarea>
     <div class="row" style="margin-top:12px"><button class="btn seal" id="save">保存画像</button></div></div>`;
  $("#save").onclick = () => {
    store.set("p1", $("#p1").value); store.set("p2", $("#p2").value); store.set("p3", $("#p3").value);
    store.set("profile", [$("#p1").value, $("#p2").value, $("#p3").value].filter(Boolean).join("；"));
    toast("画像已保存，导师记住了");
  };
}

render();
