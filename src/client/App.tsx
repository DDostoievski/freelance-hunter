import { useState, useEffect, useCallback } from 'react';
import type { Job, JobWithStatus } from './types';
import { parseJobDate } from './dateUtils';
import JobCard from './components/JobCard';
import JobDetailPanel from './components/JobDetailPanel';
import CoverLetterModal from './components/CoverLetterModal';
import './App.css';

type FetchState = 'idle' | 'loading' | 'scraping' | 'polling' | 'malt-scraping' | 'error';

export default function App() {
  const [jobs, setJobs] = useState<JobWithStatus[]>([]);
  const [fetchState, setFetchState] = useState<FetchState>('idle');
  const [fetchError, setFetchError] = useState('');
  const [detailJob, setDetailJob] = useState<JobWithStatus | null>(null);
  const [modalJob, setModalJob] = useState<JobWithStatus | null>(null);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const normalize = (raw: Job[]): JobWithStatus[] =>
    raw
      .filter((j, i, arr) => {
        // Deduplicate by id
        if (!j.id) return true;
        return arr.findIndex(x => x.id === j.id) === i;
      })
      .map((j) => ({ ...j, applyStatus: 'idle' as const }))
      .sort((a, b) => {
        const da = parseJobDate(a.postedAt ?? a.postedDate ?? '');
        const db = parseJobDate(b.postedAt ?? b.postedDate ?? '');
        if (!da && !db) return 0;
        if (!da) return 1;
        if (!db) return -1;
        return db.getTime() - da.getTime();
      });

  const loadJobs = useCallback(async () => {
    setFetchState('loading');
    setFetchError('');
    try {
      const res = await fetch('/api/jobs');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: Job[] = await res.json();
      setJobs(normalize(data));
      setFetchState('idle');
    } catch (err) {
      setFetchError(String(err));
      setFetchState('error');
    }
  }, []);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const triggerScrape = async () => {
    setFetchState('scraping');
    setFetchError('');
    try {
      const res = await fetch('/api/scrape', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const run = await res.json();
      const runId: string = run?.data?.id ?? run?.id;
      if (!runId) throw new Error('No run ID returned');
      await pollUntilDone(runId);
    } catch (err) {
      setFetchError(String(err));
      setFetchState('error');
    }
  };

  const pollUntilDone = async (runId: string) => {
    setFetchState('polling');
    const MAX = 60;
    for (let i = 0; i < MAX; i++) {
      await new Promise((r) => setTimeout(r, 5000));
      try {
        const res = await fetch(`/api/run-status/${runId}`);
        const data = await res.json();
        const status: string = data?.status ?? '';
        if (status === 'SUCCEEDED') {
          await loadJobs();
          return;
        }
        if (['FAILED', 'ABORTED', 'TIMED-OUT'].includes(status)) {
          throw new Error(`Scraping failed: ${status}`);
        }
      } catch (err) {
        if (String(err).includes('Scraping failed')) throw err;
      }
    }
    throw new Error('Timeout: scraping took too long');
  };

  const jobKey = (j: JobWithStatus) => j.id ?? j.link ?? j.url ?? j.jobUrl ?? '';

  const handleGenerateLetter = async (job: JobWithStatus) => {
    const key = jobKey(job);

    setJobs((prev) =>
      prev.map((j) => jobKey(j) === key ? { ...j, applyStatus: 'generating' } : j)
    );
    // Keep panel open with updated status
    setDetailJob((prev) => prev && jobKey(prev) === key ? { ...prev, applyStatus: 'generating' } : prev);

    try {
      const res = await fetch('/api/cover-letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ job }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }
      const { coverLetter } = await res.json();

      setJobs((prev) =>
        prev.map((j) => jobKey(j) === key ? { ...j, applyStatus: 'done', coverLetter } : j)
      );

      const updated = { ...job, applyStatus: 'done' as const, coverLetter };
      setDetailJob((prev) => prev && jobKey(prev) === key ? updated : prev);
      setModalJob(updated);

      try {
        await navigator.clipboard.writeText(coverLetter);
        showToast('Lettre copiée dans le presse-papier !');
      } catch {
        showToast('Lettre générée — copiez-la dans le modal');
      }
    } catch (err) {
      setJobs((prev) =>
        prev.map((j) => jobKey(j) === key ? { ...j, applyStatus: 'error', errorMsg: String(err) } : j)
      );
      setDetailJob((prev) => prev && jobKey(prev) === key ? { ...prev, applyStatus: 'error', errorMsg: String(err) } : prev);
      showToast(`Erreur : ${String(err)}`);
    }
  };

  const triggerMaltScrape = async () => {
    setFetchState('malt-scraping');
    setFetchError('');
    try {
      const res = await fetch('/api/malt-scrape', { method: 'POST' });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }
      const { count } = await res.json();
      showToast(`${count} missions Malt récupérées !`);
      await loadJobs();
    } catch (err) {
      setFetchError(String(err));
      setFetchState('error');
    }
  };

  const isBusy = fetchState === 'loading' || fetchState === 'scraping' || fetchState === 'polling' || fetchState === 'malt-scraping';

  return (
    <div className="app">
      <header className="header">
        <div className="header-left">
          <span className="logo">🎯</span>
          <div>
            <h1>Freelance Hunter</h1>
            <p className="header-sub">Missions LinkedIn pour Henri MIRANDE</p>
          </div>
        </div>
        <div className="header-actions">
          <button className="ghost" onClick={loadJobs} disabled={isBusy}>
            {fetchState === 'loading' ? <Spinner /> : '↻'} Rafraîchir
          </button>
          <button className="ghost malt-btn" onClick={triggerMaltScrape} disabled={isBusy}>
            {fetchState === 'malt-scraping' ? <><Spinner /> Malt…</> : '🟠 Scraper Malt'}
          </button>
          <button className="primary" onClick={triggerScrape} disabled={isBusy}>
            {fetchState === 'scraping' || fetchState === 'polling' ? (
              <>
                <Spinner />
                {fetchState === 'polling' ? 'Scraping en cours…' : 'Démarrage…'}
              </>
            ) : (
              '⚡ LinkedIn'
            )}
          </button>
        </div>
      </header>

      <main className="main">
        {fetchState === 'loading' && (
          <div className="state-view">
            <Spinner size={32} />
            <p>Chargement des offres…</p>
          </div>
        )}

        {(fetchState === 'scraping' || fetchState === 'polling') && (
          <div className="state-view">
            <Spinner size={32} />
            <p>{fetchState === 'polling' ? 'Scraping LinkedIn en cours… (peut prendre 1-2 min)' : 'Démarrage du scraper…'}</p>
          </div>
        )}

        {fetchState === 'error' && (
          <div className="state-view error">
            <span className="error-icon">⚠️</span>
            <p>{fetchError}</p>
            <button className="ghost" onClick={loadJobs}>Réessayer</button>
          </div>
        )}

        {fetchState === 'idle' && jobs.length === 0 && (
          <div className="state-view">
            <p className="text-muted">Aucune offre trouvée.</p>
            <p className="text-dim">Lance un nouveau scraping pour récupérer les offres LinkedIn.</p>
            <button className="primary" onClick={triggerScrape} style={{ marginTop: '1rem' }}>
              ⚡ Lancer le scraping
            </button>
          </div>
        )}

        {fetchState === 'idle' && jobs.length > 0 && (
          <>
            <div className="jobs-header">
              <span className="jobs-count">{jobs.length} offre{jobs.length > 1 ? 's' : ''} trouvée{jobs.length > 1 ? 's' : ''}</span>
            </div>
            <div className="jobs-grid">
              {jobs.map((job) => {
                const key = jobKey(job) || Math.random().toString();
                return (
                  <JobCard
                    key={key}
                    job={job}
                    onDetails={() => setDetailJob(job)}
                  />
                );
              })}
            </div>
          </>
        )}
      </main>

      {detailJob && (
        <JobDetailPanel
          job={detailJob}
          onClose={() => setDetailJob(null)}
          onGenerateLetter={() => {
            if (detailJob.applyStatus === 'done' && detailJob.coverLetter) {
              setModalJob(detailJob);
            } else {
              handleGenerateLetter(detailJob);
            }
          }}
        />
      )}

      {modalJob && (
        <CoverLetterModal
          job={modalJob}
          onClose={() => setModalJob(null)}
          onToast={showToast}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function Spinner({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      className="spinner"
    >
      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
    </svg>
  );
}
