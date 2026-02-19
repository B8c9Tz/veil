#!/usr/bin/env node
/**
 * llm-browser-skill — src/browser.js
 *
 * Headless Playwright browser engine for extracting conversation content
 * from JavaScript-heavy LLM pages (Claude.ai, ChatGPT, Perplexity, Gemini, etc.)
 *
 * Usage:
 *   node src/browser.js <url>               — extract conversation
 *   node src/browser.js <url> --screenshot  — also save a screenshot
 *   node src/browser.js --self-test         — smoke test installation
 *
 * Output: JSON on stdout, errors on stderr
 */

'use strict';

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { extractConversation } = require('./extractors');

// ─── CLI Argument Parsing ────────────────────────────────────────────────────

const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`
llm-browser — headless LLM conversation extractor

Usage:
  node src/browser.js <url>                Extract conversation from URL
  node src/browser.js <url> --screenshot   Extract + save screenshot.png
  node src/browser.js --self-test          Verify Playwright installation
  node src/browser.js --help               Show this help

Supported platforms:
  • claude.ai      (shared conversation links)
  • chatgpt.com    (shared conversation links)
  • chat.openai.com
  • perplexity.ai  (shared threads)
  • gemini.google.com
  • Any generic JS-heavy page (fallback mode)

Output: JSON to stdout
  {
    "platform": "claude",
    "url": "https://...",
    "title": "Page Title",
    "messageCount": 4,
    "messages": [
      { "role": "human",     "content": "..." },
      { "role": "assistant", "content": "..." }
    ],
    "extractedAt": "2025-01-01T00:00:00.000Z"
  }
`.trim());
  process.exit(0);
}

if (args.includes('--self-test')) {
  runSelfTest();
} else {
  const urlArg = args.find(a => !a.startsWith('--'));
  const screenshot = args.includes('--screenshot');
  const verbose = args.includes('--verbose');

  if (!urlArg) {
    process.stderr.write(JSON.stringify({
      error: 'No URL provided',
      usage: 'node src/browser.js <url>',
    }) + '\n');
    process.exit(1);
  }

  run(urlArg, { screenshot, verbose });
}

// ─── Main Browser Runner ─────────────────────────────────────────────────────

async function run(url, { screenshot = false, verbose = false } = {}) {
  let browser;

  try {
    if (verbose) process.stderr.write(`[llm-browser] Launching Chromium...\n`);

    browser = await chromium.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-blink-features=AutomationControlled',
        '--disable-web-security',
      ],
    });

    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
        '(KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
      viewport: { width: 1440, height: 900 },
      locale: 'en-US',
      timezoneId: 'America/New_York',
      // Disable navigator.webdriver flag
      javaScriptEnabled: true,
    });

    // Hide automation signals
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    });

    const page = await context.newPage();
    page.setDefaultTimeout(45000);
    page.setDefaultNavigationTimeout(45000);

    if (verbose) process.stderr.write(`[llm-browser] Navigating to ${url}\n`);

    // Navigate with generous timeout
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    } catch (navErr) {
      throw new Error(`Navigation failed: ${navErr.message}`);
    }

    // Give React/Next.js time to hydrate
    await page.waitForTimeout(3500);

    // Try to reach network idle (best-effort)
    try {
      await page.waitForLoadState('networkidle', { timeout: 12000 });
    } catch {
      // Not fatal — SPA may never fully idle
      if (verbose) process.stderr.write('[llm-browser] networkidle timed out, continuing...\n');
    }

    // Additional settle time for slow JS renderers
    await page.waitForTimeout(1500);

    if (screenshot) {
      const screenshotPath = path.join(process.cwd(), 'screenshot.png');
      await page.screenshot({ path: screenshotPath, fullPage: true });
      if (verbose) process.stderr.write(`[llm-browser] Screenshot saved: ${screenshotPath}\n`);
    }

    if (verbose) process.stderr.write('[llm-browser] Extracting conversation...\n');

    const result = await extractConversation(page, url);
    result.extractedAt = new Date().toISOString();

    process.stdout.write(JSON.stringify(result, null, 2) + '\n');

  } catch (err) {
    process.stderr.write(JSON.stringify({
      error: err.message,
      url,
      hint: getHint(err.message),
    }) + '\n');
    process.exit(1);
  } finally {
    if (browser) {
      try { await browser.close(); } catch { /* ignore */ }
    }
  }
}

// ─── Self-Test ────────────────────────────────────────────────────────────────

async function runSelfTest() {
  let browser;
  try {
    process.stderr.write('[llm-browser] Running self-test...\n');
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.goto('data:text/html,<h1>OK</h1>');
    const text = await page.locator('h1').innerText();
    if (text === 'OK') {
      console.log(JSON.stringify({ status: 'ok', message: 'Playwright + Chromium working correctly' }));
    } else {
      throw new Error('Unexpected page content');
    }
  } catch (err) {
    process.stderr.write(JSON.stringify({ status: 'error', message: err.message }) + '\n');
    process.exit(1);
  } finally {
    if (browser) await browser.close();
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getHint(message) {
  if (message.includes('Executable doesn\'t exist') || message.includes('browserType.launch')) {
    return 'Chromium not installed. Run: cd ~/.claude/skills/llm-browser && npx playwright install chromium';
  }
  if (message.includes('Navigation failed') || message.includes('net::ERR')) {
    return 'Page unreachable. Check the URL is public and not behind a login wall.';
  }
  if (message.includes('Timeout')) {
    return 'Page timed out. The site may be slow or the conversation may have expired.';
  }
  if (message.includes('Cannot find module')) {
    return 'Dependencies missing. Run: cd ~/.claude/skills/llm-browser && npm install';
  }
  return 'Run with --verbose for more details.';
}
