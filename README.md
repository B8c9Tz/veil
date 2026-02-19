<p align="center">
  <img src="logo.svg" alt="Veil — Headless LLM Browser for Claude Code" width="760"/>
</p>

<p align="center">
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen?style=flat-square&logo=node.js&logoColor=white" alt="Node.js version"/></a>
  <a href="https://playwright.dev"><img src="https://img.shields.io/badge/powered%20by-Playwright-2EAD33?style=flat-square&logo=playwright&logoColor=white" alt="Playwright"/></a>
  <img src="https://img.shields.io/badge/Claude%20Code-skill-a855f7?style=flat-square" alt="Claude Code skill"/>
  <img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="MIT License"/>
</p>

<p align="center">
  <b>Lift the veil on any LLM conversation.</b><br/>
  A Claude Code <code>/browse</code> skill that uses a real headless browser to read JavaScript-heavy shared links from Claude.ai, ChatGPT, Perplexity, Gemini, and more.
</p>

---

## The Problem

Shared LLM conversation links render entirely in the browser via React/Next.js. Tools like `curl`, Python `requests`, or Claude's built-in `WebFetch` only receive the empty HTML shell — no conversation content.

## The Solution

**Veil** launches a real headless Chromium browser via [Playwright](https://playwright.dev), waits for the JavaScript to fully hydrate, then extracts the conversation into clean structured JSON. Claude reads that JSON and presents the full conversation to you.

---

## Supported Platforms

| Platform | URL Pattern | Extraction Quality |
|---|---|---|
| **Claude.ai** | `claude.ai/share/*` | Excellent |
| **ChatGPT** | `chatgpt.com/share/*` | Excellent |
| **OpenAI** | `chat.openai.com/share/*` | Excellent |
| **Perplexity** | `perplexity.ai/*` | Good |
| **Gemini** | `gemini.google.com/*` | Good |
| **Poe** | `poe.com/*` | Good |
| **Any JS page** | `*` | Basic (full-page text) |

---

## Requirements

- **Node.js** v18 or later — [nodejs.org](https://nodejs.org)
- **Claude Code** CLI — [claude.ai/claude-code](https://claude.ai/claude-code)
- ~300 MB disk space for Chromium (downloaded automatically by the installer)

---

## Installation

### Windows (PowerShell) — Recommended

```powershell
git clone https://github.com/B8c9Tz/veil "$HOME\.claude\skills\veil"
cd "$HOME\.claude\skills\veil"
.\install.ps1
```

### Windows (Command Prompt)

```bat
git clone https://github.com/B8c9Tz/veil "%USERPROFILE%\.claude\skills\veil"
cd "%USERPROFILE%\.claude\skills\veil"
install.bat
```

### Linux / macOS

```bash
git clone https://github.com/B8c9Tz/veil ~/.claude/skills/veil
cd ~/.claude/skills/veil
chmod +x install.sh
./install.sh
```

### Manual Installation

```bash
# 1. Clone the repo
git clone https://github.com/B8c9Tz/veil ~/.claude/skills/veil

# 2. Install dependencies
cd ~/.claude/skills/veil
npm install

# 3. Download Chromium (~280 MB)
npx playwright install chromium

# 4. Register the /browse command with Claude Code
mkdir -p ~/.claude/commands
cp commands/browse.md ~/.claude/commands/browse.md
```

---

## Usage

Once installed, use `/browse` inside any Claude Code session:

```
/browse https://claude.ai/share/your-link-here
/browse https://chatgpt.com/share/your-link-here
/browse Can you summarize this? https://perplexity.ai/search/abc123
```

Veil will:
1. Launch a headless Chromium browser in the background
2. Navigate to the URL and wait for JavaScript to render
3. Extract the full conversation into structured JSON
4. Present the conversation in a clean, readable format
5. Offer to summarize, answer questions, or extract key points

---

## Project Structure

```
veil/
├── README.md                  ← You are here
├── logo.svg                   ← Project logo
├── package.json               ← Node.js dependencies (playwright only)
├── .gitignore
│
├── src/
│   ├── browser.js             ← Headless browser engine (Playwright)
│   └── extractors.js          ← Platform-specific DOM extractors
│
├── commands/
│   └── browse.md              ← Claude Code /browse skill definition
│
├── install.sh                 ← Installer: Linux / macOS
├── install.bat                ← Installer: Windows (CMD)
└── install.ps1                ← Installer: Windows (PowerShell)
```

---

## How It Works

```
User types /browse <url>
        │
        ▼
Claude reads commands/browse.md
        │
        ▼
Claude runs: node ~/.claude/skills/veil/src/browser.js "<url>"
        │
        ▼
browser.js ──► launches headless Chromium via Playwright
            ──► navigates to the URL
            ──► waits for React/Next.js hydration (3–5 seconds)
            ──► calls extractors.js with the live DOM
        │
        ▼
extractors.js ──► detects platform (claude / chatgpt / perplexity / ...)
              ──► tries multiple DOM strategies in priority order
              ──► falls back to generic full-page text extraction
        │
        ▼
JSON output to stdout:
  {
    "platform": "claude",
    "url": "https://...",
    "title": "...",
    "messageCount": 6,
    "messages": [
      { "role": "human",     "content": "..." },
      { "role": "assistant", "content": "..." }
    ],
    "extractedAt": "2025-01-01T00:00:00.000Z"
  }
        │
        ▼
Claude formats and presents the conversation
```

---

## CLI — Direct Usage

You can also run the browser engine directly from the terminal:

```bash
# Extract a conversation
node src/browser.js https://chatgpt.com/share/abc123

# Extract + save a screenshot
node src/browser.js https://claude.ai/share/abc123 --screenshot

# Verbose output (shows browser steps)
node src/browser.js https://perplexity.ai/search/abc123 --verbose

# Verify the installation
node src/browser.js --self-test

# Show help
node src/browser.js --help
```

---

## Troubleshooting

### `Cannot find module 'playwright'`
```bash
cd ~/.claude/skills/veil && npm install
```

### Chromium launch error / `Executable doesn't exist`
```bash
cd ~/.claude/skills/veil && npx playwright install chromium
```

### `messageCount: 0` — page loaded but no messages extracted
The share link may have expired or requires login. Only **public** share links work.

### `/browse` command not found in Claude Code
```bash
cp ~/.claude/skills/veil/commands/browse.md ~/.claude/commands/browse.md
```
Restart Claude Code after copying.

### Smoke test
```bash
node ~/.claude/skills/veil/src/browser.js --self-test
# Expected: {"status": "ok", "message": "Playwright + Chromium working correctly"}
```

---

## Uninstall

**Linux / macOS:**
```bash
rm -rf ~/.claude/skills/veil
rm ~/.claude/commands/browse.md
```

**Windows (PowerShell):**
```powershell
Remove-Item -Recurse -Force "$HOME\.claude\skills\veil"
Remove-Item "$HOME\.claude\commands\browse.md"
```

---

## Contributing

Pull requests are welcome. To add support for a new platform:

1. Add the hostname to `detectPlatform()` in [src/extractors.js](src/extractors.js)
2. Write a dedicated `extractPlatformName(page)` function
3. Add a `case` in the `extractConversation()` switch
4. Test against real public share links from that platform

---

## License

MIT — see [LICENSE](LICENSE) for details.

---

<p align="center">
  Built with <a href="https://playwright.dev">Playwright</a> &nbsp;·&nbsp;
  Designed for <a href="https://claude.ai/claude-code">Claude Code</a>
</p>
