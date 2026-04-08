import { useEffect, useRef } from 'react';
import type { JobWithStatus } from '../types';
import './CoverLetterModal.css';

interface Props {
  job: JobWithStatus;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export default function CoverLetterModal({ job, onClose, onToast }: Props) {
  const backdropRef = useRef<HTMLDivElement>(null);

  const title = job.title ?? 'Offre';
  const company = job.company ?? job.companyName ?? '';
  const coverLetter = job.coverLetter ?? '';
  const link = job.url ?? job.linkedinUrl ?? job.jobUrl ?? '';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleBackdrop = (e: React.MouseEvent) => {
    if (e.target === backdropRef.current) onClose();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(coverLetter);
      onToast('Lettre copiée !');
    } catch {
      onToast('Erreur copie — sélectionnez le texte manuellement');
    }
  };

  const openLinkedIn = () => {
    if (link) window.open(link, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="modal-backdrop" ref={backdropRef} onClick={handleBackdrop}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Lettre de motivation">
        <div className="modal-header">
          <div className="modal-title">
            <span className="modal-icon">✉️</span>
            <div>
              <h2>Lettre de motivation</h2>
              <p className="modal-sub">{title}{company ? ` · ${company}` : ''}</p>
            </div>
          </div>
          <button className="ghost modal-close" onClick={onClose} aria-label="Fermer">✕</button>
        </div>

        <div className="modal-body">
          <pre className="cover-letter-text">{coverLetter}</pre>
        </div>

        <div className="modal-footer">
          <button className="ghost" onClick={copy}>
            📋 Copier
          </button>
          {link && (
            <button className="primary" onClick={openLinkedIn}>
              Ouvrir LinkedIn ↗
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
