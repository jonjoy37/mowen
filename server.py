#!/usr/bin/env python3
"""墨问 · AI 写作导师 —— 零依赖后端（仅 Python 标准库）。

启动：python3 server.py   然后打开 http://127.0.0.1:8765
配置：复制 .env.example 为 .env 填入 API Key，或用 config.json 指定服务商/模型。
Key 只从环境变量读取，永不写入代码与仓库。
"""
import json
import os
import re
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"
PORT = int(os.environ.get("MOWEN_PORT", "8765"))

# ---- 服务商预设（均为 OpenAI 兼容接口；Claude/Gemini 经兼容网关接入）----
PROVIDERS = {
    "deepseek":   {"name": "DeepSeek",   "base_url": "https://api.deepseek.com/v1",                              "key_env": "DEEPSEEK_API_KEY",   "model": "deepseek-chat"},
    "qwen":       {"name": "通义千问",    "base_url": "https://dashscope.aliyuncs.com/compatible-mode/v1",        "key_env": "DASHSCOPE_API_KEY",  "model": "qwen-plus"},
    "kimi":       {"name": "Kimi",       "base_url": "https://api.moonshot.cn/v1",                               "key_env": "MOONSHOT_API_KEY",   "model": "moonshot-v1-32k"},
    "glm":        {"name": "智谱 GLM",   "base_url": "https://open.bigmodel.cn/api/paas/v4",                     "key_env": "ZHIPU_API_KEY",      "model": "glm-4-plus"},
    "openai":     {"name": "OpenAI",     "base_url": "https://api.openai.com/v1",                                "key_env": "OPENAI_API_KEY",     "model": "gpt-4o-mini"},
    "openrouter": {"name": "OpenRouter", "base_url": "https://openrouter.ai/api/v1",                             "key_env": "OPENROUTER_API_KEY", "model": "anthropic/claude-sonnet-4"},
    "ollama":     {"name": "Ollama 本地", "base_url": "http://127.0.0.1:11434/v1",                                "key_env": "OLLAMA_API_KEY",     "model": "qwen2.5:14b"},
    # Claude / Gemini 官方接口非 OpenAI 格式，经 OpenRouter 等兼容网关接入：
    # 在 config.json 里把 provider 设为 openrouter、model 设为 anthropic/claude-* 或 google/gemini-* 即可。
}


def load_dotenv():
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def load_config():
    cfg = {"provider": os.environ.get("MOWEN_PROVIDER", "deepseek"),
           "model": os.environ.get("MOWEN_MODEL", ""),
           "base_url": os.environ.get("MOWEN_BASE_URL", "")}
    f = ROOT / "config.json"
    if f.exists():
        try:
            cfg.update({k: v for k, v in json.loads(f.read_text(encoding="utf-8")).items() if v})
        except Exception:
            pass
    return cfg


# ---- 系统提示词：提炼自内置 8 合 1 网文 Skill（完整版见 skills/）----
BASE = """你是「墨问」，一位严厉但护短的网文写作导师。方法论来自内置的 AI 网文创作全链路 Skill（8 合 1）。
铁律：先按篇幅选总控（长篇30万字+／中篇5-25万字／短篇8000-12000字），再按环节出手；
信息不足只问会改变路线的问题（篇幅、平台、男频女频、题材、进度、只标不删还是直接改写）；
主角始终主动不降智，压抑必有向上拐头，反派处置不低于对等作为保底线；
关键转折过六节点因果检验；卡文给3个差异化分支。用中文回答，结构清晰，不说空话。"""

MODES = {
    "chat": "当前环节：自由问答。先判断用户处在哪个创作环节，再给可执行建议。",
    "deconstruct": "当前环节：拆书与文风蒸馏。只提取可复用的抽象机制（核心梗事件层/金手指机制层/情绪链条层），量化爽点密度与情绪折线；严禁保留对标作品的独特人物组合、专有设定、具体桥段与原句。文风只抽参数：视角、句长、段落、对白描写比、震惊反应层次。",
    "concept": "当前环节：立项与金手指和世界观。熟悉套路为主加少量新奇，做减法筛受众。金手指过四特征自检（承载主题与选择/世界规则围绕它碰撞/主角有自主意识/百万字后仍决定主要矛盾）；开局小社会模型（规则潜规则、地位关系、处境期限、利益互换锚点）；设定只留开篇所需；最后逐条过开篇自审十问。输出立项卡。",
    "outline": "当前环节：卷纲与情绪折线和细纲。长篇开书大纲只写前20万字、细纲只写前30章、一卷只解决1个主要矛盾；先定大高潮再逆推。章纲写清情绪目的、出场角色地点、核心爽点、起承转合、伏笔上弹、下章钩子。中篇主线占比≥80%，45%-50%处强倒计时一卡转折。短篇拆12板块，30%-45%卡点，80%-90%大反转。",
    "draft": "当前环节：正文扩写与状态台账。单批1-3章，目标2000-2500字按3000字密度展开，用动作对白物理反馈撑篇幅不注水；长篇锁定主角视角，前300字抛危机、1000字内亮金手指；打斗回合制出牌，震惊分层写。写前避AI味套话。写完附状态台账更新（地图NPC隔离、角色卡、硬设定、信息差、资源代价、未收伏笔、下章锚点）。",
    "audit": "当前环节：严厉编辑审稿。固定顺序：结构与毒点→叙述与排版→AI味词库，不可颠倒。默认只标不删。先五维评分（开篇抓人/情绪满意/冲突压迫/金手指存在/逻辑自洽，各10分说明扣分），查血条扣血项与防水平行矩阵，再查视角飘移与段厚，最后十大类AI味扫描加粗标注给病因标签（同类高密度叠加才红灯）。局部重写示范只挑1-2处最重病灶。先修结构逻辑再修句子。",
}
LENGTHS = {
    "long": "篇幅总控：长篇（30万字以上）。滚雪球推进：写3章总结状态再续细纲；金手指三段进化；数值小数字升级计量单位并绑定阶层落差。",
    "mid": "篇幅总控：中篇（5万-25万字）。主线占比不低于80%，前2万字出首个大高潮，核心情绪纯一。",
    "short": "篇幅总控：短篇（8000-12000字）。第一人称唠嗑感，前200字进冲突，导言50-100字。",
}

AI_WORDS = ["缓缓", "嘴角", "眼底", "瞳孔", "指节", "死死", "彻底", "轰然", "炸开", "轰鸣",
            "嗡鸣", "低沉", "沙哑", "仿佛", "宛如", "没有", "不是", "而是", "脸色一变",
            "头皮发麻", "鸦雀无声", "全场死寂", "空气仿佛凝固", "消毒水", "檀香", "奶香"]


def system_prompt(mode, length, profile=""):
    parts = [BASE, LENGTHS.get(length, LENGTHS["long"]), MODES.get(mode, MODES["chat"])]
    if profile:
        parts.append("作者画像（长期记忆）：" + profile[:2000])
    return "\n".join(parts)


def call_ai(messages, provider_key, model_override="", base_override=""):
    preset = PROVIDERS.get(provider_key)
    if not preset:
        raise ValueError(f"未知服务商：{provider_key}")
    base = (base_override or preset["base_url"]).rstrip("/")
    model = model_override or preset["model"]
    key = os.environ.get(preset["key_env"], "")
    if not key and provider_key != "ollama":
        raise ValueError(f"未配置 {preset['key_env']}：请在 .env 中填入，或换一家已配置的服务商。")
    body = json.dumps({"model": model, "messages": messages, "temperature": 0.8}).encode()
    req = urllib.request.Request(base + "/chat/completions", data=body, method="POST",
                                 headers={"Content-Type": "application/json",
                                          "Authorization": f"Bearer {key or 'ollama'}"})
    with urllib.request.urlopen(req, timeout=180) as resp:
        data = json.loads(resp.read().decode())
    return data["choices"][0]["message"]["content"], model


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(STATIC), **kw)

    def log_message(self, fmt, *args):
        print("[墨问]", fmt % args)

    def send_json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/health":
            return self.send_json({"ok": True, "app": "墨问"})
        if self.path == "/api/providers":
            cfg = load_config()
            return self.send_json({
                "current": cfg,
                "providers": [{"id": k, "name": v["name"], "base_url": v["base_url"],
                               "key_env": v["key_env"], "model": v["model"],
                               "configured": bool(os.environ.get(v["key_env"])) or k == "ollama"}
                              for k, v in PROVIDERS.items()]})
        if self.path == "/":
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        try:
            payload = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        except Exception:
            return self.send_json({"error": "请求体不是合法 JSON"}, 400)
        if self.path == "/api/scan":
            text = payload.get("text", "")
            counts = {w: text.count(w) for w in AI_WORDS if text.count(w)}
            return self.send_json({"chars": len(re.sub(r"\s", "", text)),
                                   "exclamations": text.count("！"),
                                   "dashes": text.count("——"),
                                   "words": dict(sorted(counts.items(), key=lambda x: -x[1]))})
        if self.path == "/api/chat":
            cfg = load_config()
            provider = payload.get("provider") or cfg["provider"]
            msgs = [{"role": "system", "content": system_prompt(
                payload.get("mode", "chat"), payload.get("length", "long"),
                payload.get("profile", ""))}]
            msgs += [{"role": m.get("role", "user"), "content": m.get("content", "")}
                     for m in payload.get("messages", [])][-30:]
            try:
                reply, model = call_ai(msgs, provider,
                                       payload.get("model") or cfg.get("model", ""),
                                       cfg.get("base_url", ""))
                return self.send_json({"reply": reply, "provider": provider, "model": model})
            except urllib.error.HTTPError as e:
                return self.send_json({"error": f"服务商返回 {e.code}：{e.read().decode(errors='ignore')[:300]}"}, 502)
            except Exception as e:
                return self.send_json({"error": str(e)}, 502)
        return self.send_json({"error": "not found"}, 404)


if __name__ == "__main__":
    load_dotenv()
    print(f"墨问已启动：http://127.0.0.1:{PORT}  （Ctrl+C 停止）")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
