'use strict';

/**
 * llm-browser-skill — src/extractors.js
 *
 * Platform-specific conversation extractors.
 * Each extractor attempts multiple DOM strategies in order of reliability,
 * falling back gracefully to generic text extraction.
 */

// ─── Platform Detection ───────────────────────────────────────────────────────

function detectPlatform(url) {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, '');
    if (hostname === 'claude.ai')                           return 'claude';
    if (hostname === 'chatgpt.com')                         return 'chatgpt';
    if (hostname === 'chat.openai.com')                     return 'chatgpt';
    if (hostname === 'perplexity.ai')                       return 'perplexity';
    if (hostname === 'gemini.google.com')                   return 'gemini';
    if (hostname === 'bard.google.com')                     return 'gemini';
    if (hostname === 'poe.com')                             return 'poe';
    if (hostname === 'character.ai')                        return 'character';
    if (hostname === 'cohere.com')                          return 'cohere';
    if (hostname === 'huggingface.co')                      return 'huggingface';
  } catch {
    // Malformed URL — fall through to generic
  }
  return 'generic';
}

// ─── Main Dispatcher ─────────────────────────────────────────────────────────

async function extractConversation(page, url) {
  const platform = detectPlatform(url);
  let title = '';
  try { title = await page.title(); } catch { /* ignore */ }

  let messages = [];

  switch (platform) {
    case 'claude':      messages = await extractClaude(page);     break;
    case 'chatgpt':     messages = await extractChatGPT(page);    break;
    case 'perplexity':  messages = await extractPerplexity(page); break;
    case 'gemini':      messages = await extractGemini(page);     break;
    case 'poe':         messages = await extractPoe(page);        break;
    default:            messages = await extractGeneric(page);
  }

  // Final fallback — nothing extracted at all
  if (messages.length === 0) {
    messages = await extractGeneric(page);
  }

  return {
    platform,
    url,
    title,
    messageCount: messages.length,
    messages,
  };
}

// ─── Claude.ai ────────────────────────────────────────────────────────────────

async function extractClaude(page) {
  // Give React extra hydration time on claude.ai
  await page.waitForTimeout(2000);

  const messages = [];

  // Strategy 1: data-testid selectors (most reliable, used in Claude's React app)
  try {
    const humanSelector  = '[data-testid="human-turn"]';
    const aiSelector     = '[data-testid="ai-turn"]';
    const combined       = `${humanSelector}, ${aiSelector}`;

    const count = await page.locator(combined).count();
    if (count > 0) {
      const turns = page.locator(combined);
      for (let i = 0; i < count; i++) {
        const el     = turns.nth(i);
        const testId = await el.getAttribute('data-testid');
        const role   = testId === 'human-turn' ? 'human' : 'assistant';
        const text   = (await el.innerText()).trim();
        if (text) messages.push({ role, content: text });
      }
      if (messages.length > 0) return messages;
    }
  } catch { /* try next strategy */ }

  // Strategy 2: generic message container class patterns
  const classPatterns = [
    '[class*="ConversationTurn"]',
    '[class*="conversation-turn"]',
    '[class*="MessageRow"]',
    '[class*="message-row"]',
    '[class*="ChatMessage"]',
    '[class*="chat-message"]',
  ];

  for (const selector of classPatterns) {
    try {
      const count = await page.locator(selector).count();
      if (count > 0) {
        const turns = page.locator(selector);
        for (let i = 0; i < count; i++) {
          const text = (await turns.nth(i).innerText()).trim();
          if (text.length > 5) messages.push({ role: guessRole(text, i), content: text });
        }
        if (messages.length > 0) return messages;
      }
    } catch { /* continue */ }
  }

  // Strategy 3: Look for alternating <article> or <section> blocks
  try {
    const articles = page.locator('article');
    const count = await articles.count();
    if (count > 0) {
      for (let i = 0; i < count; i++) {
        const text = (await articles.nth(i).innerText()).trim();
        if (text.length > 5) messages.push({ role: guessRole(text, i), content: text });
      }
      if (messages.length > 0) return messages;
    }
  } catch { /* continue */ }

  // Strategy 4: full page text from <main>
  return await mainTextFallback(page);
}

// ─── ChatGPT / chat.openai.com ────────────────────────────────────────────────

async function extractChatGPT(page) {
  await page.waitForTimeout(2000);
  const messages = [];

  // Strategy 1: data-message-author-role attribute (canonical ChatGPT selector)
  try {
    const selector = '[data-message-author-role]';
    const count = await page.locator(selector).count();
    if (count > 0) {
      const turns = page.locator(selector);
      for (let i = 0; i < count; i++) {
        const el   = turns.nth(i);
        const role = await el.getAttribute('data-message-author-role');
        const text = (await el.innerText()).trim();
        if (text) messages.push({ role: normalizeRole(role), content: text });
      }
      if (messages.length > 0) return messages;
    }
  } catch { /* try next */ }

  // Strategy 2: class-based selectors
  const chatGptSelectors = [
    '[class*="ConversationItem"]',
    '[class*="message-bubble"]',
    '.group\\/conversation-turn',
    '[class*="group"][class*="turn"]',
  ];

  for (const selector of chatGptSelectors) {
    try {
      const count = await page.locator(selector).count();
      if (count > 0) {
        const turns = page.locator(selector);
        for (let i = 0; i < count; i++) {
          const text = (await turns.nth(i).innerText()).trim();
          if (text.length > 5) messages.push({ role: guessRole(text, i), content: text });
        }
        if (messages.length > 0) return messages;
      }
    } catch { /* continue */ }
  }

  // Strategy 3: article elements (ChatGPT shared links use these)
  try {
    const count = await page.locator('article').count();
    if (count > 0) {
      const articles = page.locator('article');
      for (let i = 0; i < count; i++) {
        const text = (await articles.nth(i).innerText()).trim();
        if (text.length > 5) messages.push({ role: guessRole(text, i), content: text });
      }
      if (messages.length > 0) return messages;
    }
  } catch { /* continue */ }

  return await mainTextFallback(page);
}

// ─── Perplexity.ai ────────────────────────────────────────────────────────────

async function extractPerplexity(page) {
  // Perplexity is slower — give it more time
  await page.waitForTimeout(3500);
  const messages = [];

  const selectors = [
    '[class*="AnswerHead"]',
    '[class*="answer"]',
    '[class*="Answer"]',
    '[class*="QuerySection"]',
    '[class*="query"]',
    '[class*="Response"]',
    '[class*="response"]',
    '[class*="prose"]',
  ];

  for (const selector of selectors) {
    try {
      const count = await page.locator(selector).count();
      if (count > 0) {
        const els = page.locator(selector);
        for (let i = 0; i < count; i++) {
          const text = (await els.nth(i).innerText()).trim();
          if (text.length > 10) messages.push({ role: 'content', content: text });
        }
        if (messages.length > 0) return deduplicateMessages(messages);
      }
    } catch { /* continue */ }
  }

  return await mainTextFallback(page);
}

// ─── Gemini (Google) ─────────────────────────────────────────────────────────

async function extractGemini(page) {
  await page.waitForTimeout(3000);
  const messages = [];

  const selectors = [
    'user-query',
    'model-response',
    '[class*="user-query"]',
    '[class*="model-response"]',
    '[class*="conversation-turn"]',
    'message-content',
  ];

  for (const selector of selectors) {
    try {
      const count = await page.locator(selector).count();
      if (count > 0) {
        const els = page.locator(selector);
        for (let i = 0; i < count; i++) {
          const text = (await els.nth(i).innerText()).trim();
          if (text.length > 5) {
            const role = selector.includes('user') ? 'human' : 'assistant';
            messages.push({ role, content: text });
          }
        }
        if (messages.length > 0) return messages;
      }
    } catch { /* continue */ }
  }

  return await mainTextFallback(page);
}

// ─── Poe.com ─────────────────────────────────────────────────────────────────

async function extractPoe(page) {
  await page.waitForTimeout(2500);
  const messages = [];

  const selectors = [
    '[class*="Message_humanMessageBubble"]',
    '[class*="Message_botMessageBubble"]',
    '[class*="humanMessageBubble"]',
    '[class*="botMessageBubble"]',
    '[class*="ChatMessage"]',
  ];

  for (const selector of selectors) {
    try {
      const count = await page.locator(selector).count();
      if (count > 0) {
        const els = page.locator(selector);
        for (let i = 0; i < count; i++) {
          const text = (await els.nth(i).innerText()).trim();
          const role = selector.toLowerCase().includes('human') ? 'human' : 'assistant';
          if (text.length > 5) messages.push({ role, content: text });
        }
        if (messages.length > 0) return messages;
      }
    } catch { /* continue */ }
  }

  return await mainTextFallback(page);
}

// ─── Generic Fallback ─────────────────────────────────────────────────────────

async function extractGeneric(page) {
  await page.waitForTimeout(2000);

  // Ordered list of candidates for main content
  const candidates = [
    'main',
    '[role="main"]',
    'article',
    '#content',
    '#main',
    '.content',
    '.main-content',
    '.container',
    'body',
  ];

  for (const selector of candidates) {
    try {
      const el = page.locator(selector).first();
      const count = await page.locator(selector).count();
      if (count > 0) {
        const text = (await el.innerText()).trim();
        if (text.length > 30) {
          return [{ role: 'content', content: text }];
        }
      }
    } catch { /* continue */ }
  }

  // Absolute last resort
  try {
    const text = (await page.evaluate(() => document.body.innerText)).trim();
    if (text) return [{ role: 'content', content: text }];
  } catch { /* nothing left to try */ }

  return [];
}

// ─── Utilities ────────────────────────────────────────────────────────────────

async function mainTextFallback(page) {
  try {
    const main = page.locator('main').first();
    const count = await page.locator('main').count();
    if (count > 0) {
      const text = (await main.innerText()).trim();
      if (text.length > 20) return [{ role: 'content', content: text }];
    }
  } catch { /* ignore */ }
  return await extractGeneric(page);
}

/** Alternating guess: even index = human, odd = assistant */
function guessRole(text, index) {
  // Heuristic: if text starts with common human patterns, call it human
  const humanStarters = /^(hi|hello|hey|can you|could you|please|what|how|why|when|who|where|tell me|explain|write|create|help|make|show|give|find|is|are|do|does|did|will|would|should)/i;
  if (index % 2 === 0 || humanStarters.test(text.slice(0, 60))) return 'human';
  return 'assistant';
}

function normalizeRole(role) {
  if (!role) return 'unknown';
  role = role.toLowerCase();
  if (role === 'user')      return 'human';
  if (role === 'assistant') return 'assistant';
  if (role === 'system')    return 'system';
  return role;
}

function deduplicateMessages(messages) {
  const seen = new Set();
  return messages.filter(m => {
    const key = m.role + ':' + m.content.slice(0, 100);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

module.exports = { extractConversation, detectPlatform };
