/**
 * Script one-shot : ouvre un vrai Chrome visible, tu te connectes à Malt,
 * les cookies sont sauvegardés dans .malt-session.json automatiquement.
 *
 * Usage : npx tsx scripts/malt-login.ts
 */
import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs/promises';

const SESSION_FILE = path.join(process.cwd(), '.malt-session.json');

(async () => {
  console.log('\n🟠 Malt Login Helper\n');
  console.log('1. Un browser Chrome va s\'ouvrir');
  console.log('2. Connecte-toi à Malt normalement (email/password ou Google)');
  console.log('3. Une fois sur la page d\'accueil/missions, attends 3 secondes');
  console.log('4. Les cookies seront sauvegardés automatiquement\n');

  const browser = await chromium.launch({
    headless: false,            // Browser VISIBLE pour que tu puisses te connecter
    args: ['--start-maximized'],
  });

  const context = await browser.newContext({
    viewport: null,             // Taille naturelle de l'écran
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  });

  const page = await context.newPage();
  await page.goto('https://www.malt.fr/signin');

  console.log('⏳ En attente de ta connexion…\n');

  // Polling : dès que l'URL n'est plus /signin → login réussi
  let attempts = 0;
  const MAX_WAIT = 180; // 3 minutes max

  while (attempts < MAX_WAIT) {
    await page.waitForTimeout(1000);
    attempts++;

    const url = page.url();
    if (!url.includes('/signin') && !url.includes('/login') && url.includes('malt.fr')) {
      console.log(`✓ Connecté → ${url}`);

      // Attendre 3s que les cookies de session soient bien établis
      await page.waitForTimeout(3000);

      // Sauvegarder les cookies
      const cookies = await context.cookies();
      await fs.writeFile(SESSION_FILE, JSON.stringify(cookies, null, 2));
      console.log(`\n✅ ${cookies.length} cookies sauvegardés dans ${SESSION_FILE}`);
      console.log('   Tu peux fermer le browser manuellement ou il se fermera dans 5s.\n');

      await page.waitForTimeout(5000);
      break;
    }

    if (attempts % 10 === 0) {
      console.log(`   … attente ${attempts}s (URL: ${url})`);
    }
  }

  if (attempts >= MAX_WAIT) {
    console.log('⚠️  Timeout — login non détecté après 3 minutes.');
  }

  await browser.close();
  process.exit(0);
})();
