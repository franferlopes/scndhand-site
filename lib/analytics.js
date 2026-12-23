// Shared by the middleware (bots) and /api/t (people). Bot list ported from the NODE site.
export const BOTS = [
  [/Googlebot|Google-InspectionTool|GoogleOther|Storebot-Google|AdsBot-Google/i, 'Googlebot', 'search'],
  [/Google-Extended/i, 'Google AI (Gemini)', 'ai'],
  [/bingbot|BingPreview|msnbot/i, 'Bingbot', 'search'],
  [/DuckAssistBot/i, 'DuckDuckGo AI', 'ai'],
  [/DuckDuckBot/i, 'DuckDuckGo', 'search'],
  [/YandexBot|YandexImages/i, 'YandexBot', 'search'],
  [/Baiduspider/i, 'Baidu', 'search'],
  [/Applebot-Extended/i, 'Apple AI', 'ai'],
  [/Applebot/i, 'Applebot', 'search'],
  [/Qwant/i, 'Qwant', 'search'],
  [/SeznamBot/i, 'Seznam', 'search'],
  [/PetalBot/i, 'PetalBot (Huawei)', 'search'],
  [/Slurp/i, 'Yahoo', 'search'],
  [/GPTBot/i, 'GPTBot (OpenAI training)', 'ai'],
  [/OAI-SearchBot/i, 'OpenAI search', 'ai'],
  [/ChatGPT-User|ChatGPT Agent/i, 'ChatGPT (user asked)', 'ai'],
  [/ClaudeBot|anthropic-ai/i, 'ClaudeBot (Anthropic)', 'ai'],
  [/Claude-SearchBot/i, 'Claude search', 'ai'],
  [/Claude-User|Claude-Web/i, 'Claude (user asked)', 'ai'],
  [/PerplexityBot/i, 'PerplexityBot', 'ai'],
  [/Perplexity-User/i, 'Perplexity (user asked)', 'ai'],
  [/meta-externalagent|meta-externalfetcher|FacebookBot/i, 'Meta AI', 'ai'],
  [/Amazonbot/i, 'Amazonbot', 'ai'],
  [/Bytespider|TikTokSpider/i, 'Bytespider (ByteDance)', 'ai'],
  [/CCBot/i, 'Common Crawl', 'ai'],
  [/cohere-ai|cohere-training/i, 'Cohere', 'ai'],
  [/MistralAI-User/i, 'Mistral (user asked)', 'ai'],
  [/DeepSeekBot/i, 'DeepSeek', 'ai'],
  [/YouBot/i, 'You.com', 'ai'],
  [/Diffbot/i, 'Diffbot', 'ai'],
  [/AI2Bot|Ai2Bot/i, 'AI2', 'ai'],
  [/facebookexternalhit|facebookcatalog/i, 'Facebook / Instagram preview', 'social'],
  [/LinkedInBot/i, 'LinkedIn preview', 'social'],
  [/WhatsApp/i, 'WhatsApp preview', 'social'],
  [/Twitterbot|XBot/i, 'X / Twitter preview', 'social'],
  [/Slackbot|Slack-ImgProxy/i, 'Slack preview', 'social'],
  [/TelegramBot/i, 'Telegram preview', 'social'],
  [/Discordbot/i, 'Discord preview', 'social'],
  [/redditbot/i, 'Reddit preview', 'social'],
  [/SkypeUriPreview|MicrosoftPreview/i, 'Microsoft Teams preview', 'social'],
  [/Iframely|Embedly/i, 'Link preview service', 'social'],
  [/AhrefsBot|SemrushBot|MJ12bot|DotBot|DataForSeoBot|BLEXBot|serpstatbot|SeekportBot|Barkrowler|rogerbot|Screaming Frog/i, null, 'seo'],
  [/UptimeRobot|Pingdom|StatusCake|Better Uptime|Site24x7/i, null, 'monitor'],
  [/curl|wget|python|aiohttp|httpx|Go-http-client|node-fetch|axios|undici|okhttp|Java\/|libwww|Scrapy|HeadlessChrome|PhantomJS|Puppeteer|Playwright/i, null, 'script'],
  [/bot|crawl|spider|scrape|fetch|preview|archive/i, null, 'other'],
];

const SCANNER_PATH = /(^|\/)(wp-|wordpress|xmlrpc|phpmyadmin|pma|cgi-bin|\.env|\.git|\.aws|\.ssh|\.DS_Store|config\.|server-status|actuator|vendor\/|boaform|HNAP1|owa\/|autodiscover)|\.(php|asp|aspx|jsp|cgi|sql|bak|zip|tar|gz)$/i;

function shortName(ua) {
  const m = ua.match(/([A-Za-z][\w.-]*(?:bot|crawler|spider|Bot|Crawler|Spider|agent|Agent))/) || ua.match(/^([\w.-]+)/);
  return m ? m[1].slice(0, 60) : 'Unknown';
}

export function classify(ua, path) {
  if (SCANNER_PATH.test(path)) return { bot: 'Scanner', category: 'scanner' };
  if (!ua) return { bot: 'No user agent', category: 'script' };
  for (const [re, name, category] of BOTS) if (re.test(ua)) return { bot: name || shortName(ua), category };
  if (!/^Mozilla\//.test(ua)) return { bot: shortName(ua), category: 'script' };
  return null;
}

// Refused with 403 (except robots.txt). Still logged, marked blocked.
const BLOCK_CATEGORIES = new Set(['scanner', 'seo', 'script']);
const BLOCK_BOTS = new Set(['Bytespider (ByteDance)']);
export const isBlocked = (hit) => BLOCK_CATEGORIES.has(hit.category) || BLOCK_BOTS.has(hit.bot);

export const ASSET = /\.(css|js|mjs|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|json|mp4|webm)$/i;

export const clip = (v, n) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);

// Cloudflare gives location and network with every request: no IP database needed.
export function where(request) {
  const cf = request.cf || {};
  return { country: cf.country || null, city: cf.city || null, network: cf.asOrganization || null };
}

export async function visitorId(salt, ip, ua) {
  const day = new Date().toISOString().slice(0, 10);
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${day}|${ip}|${ua}`));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function deviceOf(ua) {
  if (/ipad|tablet/i.test(ua)) return 'tablet';
  if (/mobi|iphone|android/i.test(ua)) return 'mobile';
  return 'desktop';
}

export function referrerHost(ref, ownHost) {
  try {
    const h = new URL(ref).hostname.replace(/^www\./, '');
    return h && h !== ownHost.replace(/^www\./, '') ? h : null;
  } catch { return null; }
}
