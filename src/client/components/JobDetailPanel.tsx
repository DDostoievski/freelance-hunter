import { useEffect, useRef } from 'react';
import type { JobWithStatus } from '../types';
import { parseJobDate, formatAge } from '../dateUtils';
import './JobDetailPanel.css';

interface Props {
  job: JobWithStatus;
  onClose: () => void;
  onGenerateLetter: () => void;
}

export default function JobDetailPanel({ job, onClose, onGenerateLetter }: Props) {
  const backdropRef = useRef<HTMLDivElement>(null);

  const title = job.title ?? 'Titre non disponible';
  const company = job.company ?? job.companyName ?? 'Entreprise inconnue';
  const location = job.location ?? '';
  const type = job.employmentType ?? job.contractType ?? '';
  const level = job.seniorityLevel ?? '';
  const salary = job.salary ?? '';
  const applicants = job.applicantsCount ? `${job.applicantsCount} candidats` : null;
  const isRemote = job.workRemoteAllowed || job.workplaceTypes?.some(t => t.toLowerCase().includes('remote'));
  const linkedinUrl = job.link ?? job.url ?? job.linkedinUrl ?? job.jobUrl ?? '';
  const applyUrl = job.applyUrl ?? '';
  const hasExternalApply = applyUrl && applyUrl !== linkedinUrl;
  const descriptionHtml = job.descriptionHtml ?? '';
  const descriptionText = job.description ?? job.descriptionText ?? job.jobDescription ?? '';
  const postedAtRaw = job.postedAt ?? job.postedDate ?? '';
  const parsedDate = parseJobDate(postedAtRaw);
  const freshness = parsedDate ? formatAge(parsedDate) : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleBackdrop = (e: React.MouseEvent) => {
    if (e.target === backdropRef.current) onClose();
  };

  return (
    <div className="panel-backdrop" ref={backdropRef} onClick={handleBackdrop}>
      <div className="panel" role="dialog" aria-modal="true">

        {/* Header */}
        <div className="panel-header">
          {job.companyLogo ? (
            <img src={job.companyLogo} alt={company} className="panel-logo" />
          ) : (
            <div className="panel-logo-placeholder">🏢</div>
          )}
          <div className="panel-header-info">
            <h2 className="panel-title">{title}</h2>
            <span className="panel-company">{company}</span>
          </div>
          <button className="panel-close" onClick={onClose} aria-label="Fermer">✕</button>
        </div>

        {/* Meta */}
        <div className="panel-meta">
          {location && (
            <span className="panel-meta-item">📍 {location}</span>
          )}
          {type && (
            <span className="panel-meta-item">📄 {type}</span>
          )}
          {level && (
            <span className="panel-meta-item">⭐ {level}</span>
          )}
          {isRemote && (
            <span className="panel-meta-item highlight">🏠 Remote</span>
          )}
          {salary && (
            <span className="panel-meta-item">💰 {salary}</span>
          )}
          {freshness && (
            <span className={`panel-meta-item ${freshness.level === 'fresh' ? 'highlight' : ''}`}>
              🕐 {freshness.label}
            </span>
          )}
          {applicants && (
            <span className="panel-meta-item">👥 {applicants}</span>
          )}
        </div>

        {/* Links */}
        <div className="panel-links">
          {hasExternalApply && (
            <a href={applyUrl} target="_blank" rel="noopener noreferrer" className="link-primary">
              Voir l'offre ↗
            </a>
          )}
          {linkedinUrl && (
            <a href={linkedinUrl} target="_blank" rel="noopener noreferrer" className="link-secondary">
              LinkedIn ↗
            </a>
          )}
          {!linkedinUrl && !applyUrl && (
            <span style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>Aucun lien disponible</span>
          )}
        </div>

        {/* Description */}
        <div className="panel-body">
          <p className="panel-section-title">Description du poste</p>
          {descriptionHtml ? (
            <div
              className="panel-description"
              dangerouslySetInnerHTML={{ __html: descriptionHtml }}
            />
          ) : descriptionText ? (
            <p className="panel-description" style={{ whiteSpace: 'pre-wrap' }}>{descriptionText}</p>
          ) : (
            <p className="panel-description" style={{ fontStyle: 'italic' }}>Aucune description disponible.</p>
          )}
        </div>

        {/* Footer — generate letter */}
        <div className="panel-footer">
          {job.applyStatus === 'done' && job.coverLetter ? (
            <span style={{ fontSize: '0.8rem', color: 'var(--success)', marginRight: 'auto' }}>
              ✓ Lettre générée
            </span>
          ) : null}
          <button className="ghost" onClick={onClose}>Fermer</button>
          <button
            className={job.applyStatus === 'done' ? 'success' : 'primary'}
            onClick={onGenerateLetter}
            disabled={job.applyStatus === 'generating'}
          >
            {job.applyStatus === 'generating' && (
              <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="spinner">
                <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
              </svg>
            )}
            {job.applyStatus === 'idle' && '✉ Générer une lettre'}
            {job.applyStatus === 'generating' && 'Rédaction…'}
            {job.applyStatus === 'done' && '✉ Voir la lettre'}
            {job.applyStatus === 'error' && '↺ Réessayer'}
          </button>
        </div>
      </div>
    </div>
  );
}
