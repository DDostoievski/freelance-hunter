import { chromium, type BrowserContext, type Page } from 'playwright';
import path from 'path';
import fs from 'fs/promises';

const SESSION_FILE = path.join(process.cwd(), '.malt-session.json');
const MALT_BASE = 'https://www.malt.fr';

// Queries ciblées profil Henri — "freelance" implicite via le contexte de la page /missions
const MALT_QUERIES = [
  'intelligence artificielle',
  'LLM RAG',
  'GenAI',
  'machine learning',
  'CTO',
  'agentic AI',
  'Python IA',
];

export interface MaltMission {
  id: string;
  source: 'malt';
  title?: string;
  company?: string;
  companyName?: string;
  location?: string;
  descriptionText?: string;
  link?: string;
  applyUrl?: string;
  employmentType: 'Contract';
  postedAt?: string;
  salary?: string;
  workRemoteAllowed?: boolean;
  workplaceTypes?: string[];
  seniorityLevel?: string;
  [key: string]: unknown;
}

// ── Session management ──────────────────────────────────────────────────────

async function saveSession(context: BrowserContext): Promise<void> {
  const cookies = await context.cookies();
  await fs.writeFile(SESSION_FILE, JSON.stringify(cookies, null, 2));
  console.log('[Malt] Session sauvegardée');
}

async function loadSession(context: BrowserContext): Promise<boolean> {
  try {
    const data = await fs.readFile(SESSION_FILE, 'utf8');
    const cookies = JSON.parse(data);
    await context.addCookies(cookies);
    return true;
  } catch {
    return false;
  }
}

async function isLoggedIn(page: Page): Promise<boolean> {
  try {
    await page.goto(`${MALT_BASE}/missions`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    return !page.url().includes('/signin') && !page.url().includes('/login');
  } catch {
    return false;
  }
}

// ── Login ───────────────────────────────────────────────────────────────────

async function login(page: Page, email: string, password: string): Promise<void> {
  console.log('[Malt] Login en cours…');
  await page.goto(`${MALT_BASE}/signin`, { waitUntil: 'domcontentloaded' });

  // Dismiss cookie banner if present
  try {
    await page.click('button:has-text("Non merci")', { timeout: 3000 });
  } catch { /* pas de bandeau */ }

  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('button:has-text("Connexion")');

  try {
    await page.waitForURL(/\/(missions|dashboard|profile|s\?)/, { timeout: 20000 });
    console.log('[Malt] Login réussi → ' + page.url());
  } catch {
    const currentUrl = page.url();
    if (currentUrl.includes('/signin')) {
      throw new Error('Login Malt échoué — vérifier MALT_EMAIL / MALT_PASSWORD dans .env');
    }
  }
}

// ── Mission extraction ──────────────────────────────────────────────────────

async function scrapePage(page: Page, query: string): Promise<MaltMission[]> {
  const url = `${MALT_BASE}/missions?q=${encodeURIComponent(query)}`;
  await page.goto(url, { waitUntil: 'networkidle', timeout: 20000 });

  // Attendre que les cards soient présentes
  await page.waitForSelector('[class*="mission"], [class*="project"], article, li[class*="card"]', {
    timeout: 10000,
  }).catch(() => { /* page peut être vide */ });

  const missions = await page.evaluate((sourceQuery) => {
    const results: Record<string, unknown>[] = [];

    // Malt utilise des data-testid ou des classes spécifiques — on tente plusieurs sélecteurs
    const cardSelectors = [
      '[data-testid*="mission"]',
      '[class*="MissionCard"]',
      '[class*="mission-card"]',
      '[class*="ProjectCard"]',
      'article[class*="card"]',
      'li[class*="mission"]',
      // Fallback: toutes les cartes avec un lien /missions/
      'a[href*="/missions/"]',
    ];

    let cards: Element[] = [];
    for (const sel of cardSelectors) {
      const found = Array.from(document.querySelectorAll(sel));
      if (found.length > 0) {
        // Si le sélecteur est un lien, remonter au parent carte
        cards = sel.startsWith('a[') ? found.map(el => el.closest('article, li, div[class]') ?? el) : found;
        break;
      }
    }

    for (const card of cards) {
      const linkEl = card.querySelector('a[href*="/missions/"]') as HTMLAnchorElement | null;
      const link = linkEl ? linkEl.href : '';
      const id = link.split('/').filter(Boolean).pop() ?? crypto.randomUUID();

      const titleEl = card.querySelector('h2, h3, [class*="title"], [class*="Title"]');
      const companyEl = card.querySelector('[class*="company"], [class*="Company"], [class*="client"]');
      const locationEl = card.querySelector('[class*="location"], [class*="Location"], [class*="city"]');
      const descEl = card.querySelector('[class*="description"], [class*="Description"], p');
      const salaryEl = card.querySelector('[class*="rate"], [class*="Rate"], [class*="budget"], [class*="tjm"]');
      const remoteEl = card.querySelector('[class*="remote"], [class*="Remote"]');

      results.push({
        id,
        source: 'malt',
        title: titleEl?.textContent?.trim(),
        company: companyEl?.textContent?.trim(),
        companyName: companyEl?.textContent?.trim(),
        location: locationEl?.textContent?.trim(),
        descriptionText: descEl?.textContent?.trim(),
        link,
        applyUrl: link,
        employmentType: 'Contract',
        salary: salaryEl?.textContent?.trim(),
        workRemoteAllowed: !!remoteEl,
        workplaceTypes: remoteEl ? ['Remote'] : [],
        _query: sourceQuery,
      });
    }

    return results;
  }, query);

  console.log(`[Malt] "${query}" → ${missions.length} missions trouvées`);
  return missions as MaltMission[];
}

// ── Diagnostic : loguer la structure de la page si aucun résultat ───────────

async function logPageStructure(page: Page): Promise<void> {
  const structure = await page.evaluate(() => ({
    url: window.location.href,
    title: document.title,
    h2s: Array.from(document.querySelectorAll('h2')).slice(0, 5).map(el => el.textContent?.trim()),
    articleCount: document.querySelectorAll('article').length,
    liCount: document.querySelectorAll('li[class]').length,
    dataTestIds: [...new Set(Array.from(document.querySelectorAll('[data-testid]'))
      .map(el => el.getAttribute('data-testid') ?? ''))].slice(0, 20),
  }));
  console.log('[Malt] Structure page:', JSON.stringify(structure, null, 2));
}

// ── Export principal ────────────────────────────────────────────────────────

export async function scrapeMalt(email: string, password: string): Promise<MaltMission[]> {
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'],
  });

  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    viewport: { width: 1280, height: 900 },
    locale: 'fr-FR',
  });

  try {
    const page = await context.newPage();

    // Essai session sauvegardée d'abord
    const sessionLoaded = await loadSession(context);
    if (!sessionLoaded || !(await isLoggedIn(page))) {
      await login(page, email, password);
      await saveSession(context);
    } else {
      console.log('[Malt] Session existante valide');
    }

    const allMissions: MaltMission[] = [];

    for (const query of MALT_QUERIES) {
      try {
        const missions = await scrapePage(page, query);
        if (missions.length === 0) {
          await logPageStructure(page);
        }
        allMissions.push(...missions);
      } catch (err) {
        console.error(`[Malt] Erreur sur query "${query}":`, err);
      }
    }

    // Déduplication par id
    const seen = new Set<string>();
    const deduped = allMissions.filter(m => {
      if (!m.id || seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });

    console.log(`[Malt] Total après dédup: ${deduped.length} missions`);
    return deduped;

  } finally {
    await context.close();
    await browser.close();
  }
}
