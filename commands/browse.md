The user has invoked the `/browse` skill. Their input is: $ARGUMENTS

You are acting as an intelligent browser assistant that can access JavaScript-heavy web pages — specifically shared LLM conversation links from Claude.ai, ChatGPT, Perplexity, Gemini, and others — which fail with simple `fetch()` or `WebFetch` due to client-side rendering.

## What to do

### Step 1 — Extract a URL from the arguments

The argument may be:
- A bare URL: `https://claude.ai/share/abc123`
- A URL with extra context: `"Can you read this conversation? https://..."`
- Just a URL with no extra text

Parse the URL from `$ARGUMENTS`. If no valid URL is found, ask the user to provide one.

### Step 2 — Run the headless browser script

Execute the following command, replacing `<URL>` with the extracted URL:

```bash
node "C:/Users/Ryzen/Desktop/Browser/src/browser.js" "<URL>"
```

**If the script is not found**, guide the user to install the skill:
```bash
cd "C:/Users/Ryzen/Desktop/Browser"
npm install
npx playwright install chromium
```

### Step 3 — Parse the JSON output

The script outputs JSON to stdout with this structure:
```json
{
  "platform": "claude",
  "url": "https://...",
  "title": "Conversation Title",
  "messageCount": 4,
  "messages": [
    { "role": "human",     "content": "User message here..." },
    { "role": "assistant", "content": "AI response here..." }
  ],
  "extractedAt": "2025-01-01T00:00:00.000Z"
}
```

### Step 4 — Present the conversation

Format the conversation in a clean, readable way:

```
📄 **Title**: [title from JSON]
🌐 **Platform**: [platform]
💬 **Messages**: [messageCount]

---

**Human:**
[content]

---

**Assistant:**
[content]

---
```

After presenting, offer to:
- Summarize the conversation
- Answer specific questions about it
- Extract key points or action items

## Error Handling

| Error message | Action |
|---|---|
| `Cannot find module 'playwright'` | Run `cd "C:/Users/Ryzen/Desktop/Browser" && npm install` |
| `Executable doesn't exist` / launch error | Run `cd "C:/Users/Ryzen/Desktop/Browser" && npx playwright install chromium` |
| `Navigation failed` / `net::ERR_*` | URL may be private, expired, or geo-restricted |
| `Timeout` | Page took too long — site may be slow, try again |
| `messageCount: 0` | Page loaded but no conversation found — may require login or the share link has expired |
| Script not found at all | Skill not installed — show install instructions above |

## Notes
- `role: "human"` → display as **Human** or **You**
- `role: "assistant"` → display as **Assistant** or the bot name from the title
- `role: "content"` → generic page content (non-conversation pages)
- `role: "system"` → system prompt, display with a distinct label
- If `messageCount` is 0 but `title` exists, the page loaded but content was behind auth — report this clearly
