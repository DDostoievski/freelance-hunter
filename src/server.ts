import 'dotenv/config';
import express from 'express';
import path from 'path';
import Anthropic from '@anthropic-ai/sdk';
import { scrapeMalt } from './scrapers/malt';

const app = express();
const PORT = 3002;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'client')));

const APIFY_TOKEN = process.env.APIFY_TOKEN ?? '';
const APIFY_ACTOR = 'curious_coder~linkedin-jobs-scraper';
const APIFY_BASE = 'https://api.apify.com/v2';

// URLs LinkedIn de recherche ciblées sur le profil Henri MIRANDE (GenAI / LLM / Agentic / Fractional CTO)
// L'actor curious_coder~linkedin-jobs-scraper attend un champ "urls" avec des URLs LinkedIn complètes
// Stratégie : "freelance" dans les keywords est plus fiable que f_JT=C (ignoré par l'actor Apify)
// geoId=90009659 = France (depuis l'URL LinkedIn native de l'utilisateur)
const LINKEDIN_GEO_FRANCE = '90009659';

const buildLinkedInSearchUrls = (queries: string[]) =>
  queries.map((q) =>
    `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(q)}&geoId=${LINKEDIN_GEO_FRANCE}`
  );

// "freelance" présent dans chaque query = LinkedIn ne retourne que des offres avec ce mot
const SEARCH_QUERIES = [
  'freelance intelligence artificielle',
  'freelance LLM RAG Python',
  'freelance GenAI LangChain',
  'freelance CTO IA',
  'freelance Lead AI',
  'freelance machine learning senior',
  'mission freelance IA Paris',
  'freelance agentic AI',
];

const SCRAPE_CONFIG = {
  urls: buildLinkedInSearchUrls(SEARCH_QUERIES),
  maxResults: 100,
};

const CV = {
  name: 'Henri MIRANDE',
  title: 'Fractional CTO & AI Expert | GenAI, LLM & DeepTech | Ex-Co-founder (Série A)',
  contact: {
    email: 'henri.mirand@gmail.com',
    phone: '+33682025495',
    location: 'Paris, FR',
  },
  summary:
    "J'aide les entreprises DeepTech et les PME à transformer leur vision IA en produits scalables. " +
    "Fort d'une expérience de Co-fondateur (Exit partiel / Série A 15M€), j'interviens sur l'architecture " +
    "complexe (LLM/RAG), le scaling d'équipe tech et la stratégie R&D. Je comble le fossé entre la " +
    'complexité technique et les impératifs business.',
  services: [
    { title: 'Audit & Stratégie IA', description: 'Analyse de faisabilité, choix Build vs Buy, Architecture LLM & RAG.' },
    { title: 'Fractional CTO', description: "Structuration d'équipe Tech (0→20 personnes), Agile & CI/CD, recrutement." },
    { title: 'Hands-on Development', description: 'Prototypage rapide (MVP), pipelines Data (Snowflake/Databricks), Python/C++.' },
  ],
  skills: [
    {
      category: 'Expertise IA & Data',
      description:
        'LLMs, Fine-tuning (LoRA/QLoRA), RAG, Graph RAG, Hybrid Search, Reranking, LangChain, LangGraph, ' +
        'Agentic AI, Computer Vision, PyTorch, Snowflake, Vector DBs (Pinecone, Weaviate)',
    },
    {
      category: 'Tech Stack & DevOps',
      description: 'Python, C++, Node.js, React, Kubernetes, Docker, Terraform, AWS/GCP',
    },
    {
      category: 'Leadership & Business',
      description: "Levée de fonds (Due Diligence tech), Recrutement Tech, Roadmap Produit, CIR/JEI",
    },
  ],
  experience: [
    {
      title: 'Co-fondateur & CTO',
      company: 'Holoscope',
      period: 'sept. 2024 – Présent',
      highlights: [
        'Architecture Multi-Agents autonomes (Agentic AI) pour analyse organisationnelle temps réel',
        'Digital Twin d\'entreprise alimenté par agents Voice-to-Action',
        'Direction technique end-to-end : IA, backend, frontend, DevOps, MLOps',
      ],
    },
    {
      title: 'Co-fondateur & CTO — Série A (15M€)',
      company: 'Kinetix',
      period: 'juil. 2020 – sept. 2024',
      highlights: [
        'Scaling équipe Tech de 0 à 20 ingénieurs (dont 8 PhDs), état de l\'art mondial en animation 3D générative',
        'Architecture SaaS/SDK traitant des millions de requêtes (AWS/GCP/Kubernetes)',
        'Pilotage Due Diligence technique levée de fonds Série A (15M€)',
      ],
    },
    {
      title: 'Ingénieur Machine Learning',
      company: 'Shift Technology',
      period: 'févr. – mai 2020',
      highlights: ['Modèles ML détection de fraudes (computer vision + NLP)'],
    },
    {
      title: 'Stages de recherche Deep Learning',
      company: 'Dassault Systèmes · Université d\'Essex · Dynamixyz',
      period: '2016 – 2019',
      highlights: [
        'Reconstruction 3D à partir d\'images 2D (Dassault)',
        'Détection de crimes via analyse images satellites pour l\'ONU (Essex)',
        'Animations faciales génératives pour jeux vidéo (Dynamixyz)',
      ],
    },
  ],
  education: [
    { degree: 'Ingénieur', school: 'CentraleSupélec', year: '2015–2018' },
    { degree: 'Master Mathématiques pour l\'analyse statistique', school: 'Université de Nancy', year: '2017–2018' },
  ],
};

// ── Apify endpoints ──────────────────────────────────────────────────────────

// LinkedIn tag parfois des offres "Freelance" avec employmentType=Full-time.
// Règle : garder si Contract/Temporary/Other, OU si Full-time mais "freelance" est dans le titre.
const FREELANCE_TITLE_KEYWORDS = ['freelance', 'mission', 'indépendant', 'independant', 'contractor'];

function isFreelance(job: Record<string, unknown>): boolean {
  const type = String(job.employmentType ?? '').toLowerCase();
  if (['internship'].includes(type)) return false;
  if (['contract', 'temporary', 'other', 'part-time', ''].includes(type)) return true;
  // Full-time : garder seulement si "freelance" (ou synonyme) dans le titre
  const title = String(job.title ?? '').toLowerCase();
  return FREELANCE_TITLE_KEYWORDS.some(kw => title.includes(kw));
}

app.get('/api/jobs', async (_req, res) => {
  try {
    // ── LinkedIn (Apify) ──
    const url = `${APIFY_BASE}/acts/${APIFY_ACTOR}/runs/last/dataset/items?token=${APIFY_TOKEN}&status=SUCCEEDED`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Apify responded with ${response.status}: ${await response.text()}`);
    }
    const linkedinJobs = await response.json() as Record<string, unknown>[];
    const filtered = (Array.isArray(linkedinJobs) ? linkedinJobs.filter(isFreelance) : [])
      .map(j => ({ ...j, source: 'linkedin' }));

    // ── Malt (cache in-memory) ──
    const maltJobs = maltCache.jobs as Record<string, unknown>[];

    res.json([...filtered, ...maltJobs]);
  } catch (err) {
    console.error('GET /api/jobs error:', err);
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/scrape', async (req, res) => {
  try {
    const url = `${APIFY_BASE}/acts/${APIFY_ACTOR}/runs?token=${APIFY_TOKEN}`;
    const config = { ...SCRAPE_CONFIG, ...req.body };
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    if (!response.ok) {
      throw new Error(`Apify responded with ${response.status}: ${await response.text()}`);
    }
    const result = await response.json();
    res.json(result);
  } catch (err) {
    console.error('POST /api/scrape error:', err);
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/run-status/:runId', async (req, res) => {
  try {
    const { runId } = req.params;
    const url = `${APIFY_BASE}/actor-runs/${runId}?token=${APIFY_TOKEN}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Apify responded with ${response.status}`);
    }
    const result = await response.json() as { data?: unknown };
    res.json(result?.data ?? result);
  } catch (err) {
    console.error('GET /api/run-status error:', err);
    res.status(500).json({ error: String(err) });
  }
});

// ── Malt scraping ────────────────────────────────────────────────────────────

// Cache in-memory des missions Malt (évite de relancer le browser à chaque GET /api/jobs)
let maltCache: { jobs: unknown[]; fetchedAt: number } = { jobs: [], fetchedAt: 0 };
const MALT_CACHE_TTL_MS = 30 * 60 * 1000; // 30 min

app.post('/api/malt-scrape', async (_req, res) => {
  const email = process.env.MALT_EMAIL;
  const password = process.env.MALT_PASSWORD;

  if (!email || !password) {
    res.status(500).json({ error: 'MALT_EMAIL et MALT_PASSWORD requis dans .env' });
    return;
  }

  try {
    console.log('[Malt] Lancement du scraping…');
    const missions = await scrapeMalt(email, password);
    maltCache = { jobs: missions, fetchedAt: Date.now() };
    res.json({ count: missions.length, missions });
  } catch (err) {
    console.error('POST /api/malt-scrape error:', err);
    res.status(500).json({ error: String(err) });
  }
});

// ── Cover letter generation ──────────────────────────────────────────────────

app.post('/api/cover-letter', async (req, res) => {
  const { job } = req.body as { job: Record<string, unknown> };
  if (!job) {
    res.status(400).json({ error: 'Missing job data' });
    return;
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: 'ANTHROPIC_API_KEY not set in .env' });
    return;
  }

  const client = new Anthropic({ apiKey });

  const systemPrompt = `Tu es Henri MIRANDE et tu rédiges des messages de candidature courts et percutants pour des missions freelance LinkedIn.

=== TON PROFIL ===
Nom : ${CV.name}
Titre : ${CV.title}
Email : ${CV.contact.email} | Tél : ${CV.contact.phone} | ${CV.contact.location}

Résumé : ${CV.summary}

Expériences :
${CV.experience.map(e => `• ${e.title} @ ${e.company} (${e.period})\n  ${e.highlights.join(' / ')}`).join('\n')}

Compétences :
${CV.skills.map(s => `• ${s.category} : ${s.description}`).join('\n')}

Formation :
${CV.education.map(e => `• ${e.degree} — ${e.school} (${e.year})`).join('\n')}

=== INSTRUCTIONS ===
- Écris un message de candidature COURT (3 paragraphes max) et direct
- ADAPTE LA LANGUE à celle de l'offre (français si l'offre est en français, anglais si en anglais)
- Mets en avant UNIQUEMENT les points de CV directement pertinents pour CE poste
- Commence directement par le contenu (pas d'objet, pas "Madame, Monsieur")
- Termine ainsi : "Cordialement,\\nHenri MIRANDE\\n${CV.contact.email} | ${CV.contact.phone}"
- Style : confiant, concis, sans bullshit`;

  const userMessage = `Rédige un message de candidature pour cette offre :

Titre : ${job.title ?? 'N/A'}
Entreprise : ${(job.company ?? job.companyName) ?? 'N/A'}
Localisation : ${job.location ?? 'N/A'}
Type : ${(job.employmentType ?? job.contractType) ?? 'N/A'}
Niveau : ${job.seniorityLevel ?? 'N/A'}

Description :
${(job.description ?? job.descriptionText ?? job.jobDescription ?? 'Aucune description disponible')}`;

  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 800,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }],
    });

    const coverLetter = message.content[0].type === 'text' ? message.content[0].text : '';
    res.json({ coverLetter });
  } catch (err) {
    console.error('Cover letter generation error:', err);
    res.status(500).json({ error: String(err) });
  }
});

// ── SPA fallback ─────────────────────────────────────────────────────────────

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'client', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n🎯 Freelance Hunter → http://localhost:${PORT}\n`);
});
