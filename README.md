# 墨问 · AI 写作导师

> 以墨发问，陪你写完一本书。

墨问是一款开源的 AI 网文写作导师软件，框架致敬 [DeepTutor](https://github.com/HKUDS/DeepTutor) 的八区域学习工作区，内置一套完整的「AI 网文创作全链路 Skill（8 合 1）」：3 个篇幅总控（长篇 / 中篇 / 短篇）+ 5 个流水线环节（拆书、立项、大纲、正文扩写、严厉编辑审稿去 AI 味）。

![墨问界面截图](docs/screenshot.png)
<!-- 截图占位：把界面截图放到 docs/screenshot.png -->

## 功能

- **八个区域**：工作区（小说项目）/ 对话（导师陪练）/ 日历（写作打卡）/ 笔记本（灵感）/ 学习（21 节方法论课）/ 资源（Skill 库与 AI 味词频体检）/ 伙伴（角色卡）/ 个性化（作者画像长期记忆）
- **导师模式切换**：长中短篇总控 × 拆书 / 立项 / 大纲 / 正文 / 审稿，系统提示词内置 Skill 要点，完整 Skill 在 [`skills/`](skills/) 目录
- **语音输入**：所有输入框带中文语音听写（Web Speech API），不想打字就动嘴
- **可配置其他 AI**：OpenAI 兼容接口，内置 DeepSeek、通义千问、Kimi、智谱 GLM、OpenAI、OpenRouter、Ollama 本地等预设；Claude / Gemini 经 OpenRouter 等兼容网关接入
- **零依赖**：后端仅用 Python 标准库，`python3 server.py` 直接启动；前端原生 HTML/CSS/JS，无构建步骤

## 快速开始

```bash
git clone https://github.com/<你的用户名>/mowen.git
cd mowen
cp .env.example .env   # 填入至少一家服务商的 API Key
python3 server.py
# 打开 http://127.0.0.1:8765
```

只想本地免费跑：装 [Ollama](https://ollama.com)，拉一个模型（如 `ollama pull qwen2.5:14b`），在 `config.json` 里把 `provider` 设为 `ollama` 即可，无需任何 Key。

## 配置 AI

两种方式，任选其一（`config.json` 优先级更高）：

1. **`.env`**：填 Key，并可用 `MOWEN_PROVIDER` / `MOWEN_MODEL` 指定默认服务商与模型。
2. **`config.json`**：复制 `config.example.json` 为 `config.json`，改 `provider` / `model` / `base_url`。

| 服务商 | provider | Key 环境变量 | 默认模型 |
|---|---|---|---|
| DeepSeek | `deepseek` | `DEEPSEEK_API_KEY` | deepseek-chat |
| 通义千问 | `qwen` | `DASHSCOPE_API_KEY` | qwen-plus |
| Kimi | `kimi` | `MOONSHOT_API_KEY` | moonshot-v1-32k |
| 智谱 GLM | `glm` | `ZHIPU_API_KEY` | glm-4-plus |
| OpenAI | `openai` | `OPENAI_API_KEY` | gpt-4o-mini |
| OpenRouter | `openrouter` | `OPENROUTER_API_KEY` | anthropic/claude-sonnet-4 |
| Ollama 本地 | `ollama` | 无需 | qwen2.5:14b |

Claude / Gemini：官方接口不是 OpenAI 格式，经 OpenRouter 等兼容网关接入——`provider` 设 `openrouter`，`model` 设 `anthropic/claude-sonnet-4` 或 `google/gemini-2.5-pro`。

⚠️ Key 只从环境变量读取，`.env` 与 `config.json` 已被 `.gitignore` 忽略，**不要把真实 Key 提交到仓库**。

## 目录结构

```
mowen/
├── server.py            # 零依赖后端：静态服务 + /api/chat + /api/scan + /api/providers
├── static/              # 前端单页应用（八区域 + 语音输入）
├── skills/              # 内置 8 合 1 网文 Skill（SKILL.md + 完整原文）
├── .env.example         # 环境变量模板
├── config.example.json  # 服务商配置模板
└── docs/                # 截图等文档资源
```

## 路线图

- [ ] 项目数据云同步 / 多端
- [ ] 章节库与状态台账结构化编辑
- [ ] 拆书文件上传（txt / epub）
- [ ] 导师主动布置练习与批改
- [ ] Docker 镜像与桌面打包
- [ ] Skill 市场：安装社区写作 Skill

## 参与贡献

见 [CONTRIBUTING.md](CONTRIBUTING.md)。欢迎提 Issue 与 PR，尤其是新的服务商预设、Skill 与方法论课程。

## 许可证

[Apache-2.0](LICENSE)
