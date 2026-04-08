import type { JobWithStatus } from '../types';
import { parseJobDate, formatAge } from '../dateUtils';
import './JobCard.css';

interface Props {
  job: JobWithStatus;
  onDetails: () => void;
}

export default function JobCard({ job, onDetails }: Props) {
  const title = job.title ?? 'Titre non disponible';
  const company = job.company ?? job.companyName ?? 'Entreprise inconnue';
  const location = job.location ?? '';
  const type = job.employmentType ?? job.contractType ?? '';
  const level = job.seniorityLevel ?? '';
  const description = job.descriptionText ?? job.description ?? job.jobDescription ?? '';
  const snippet = description.length > 200 ? description.slice(0, 200).trimEnd() + '…' : description;
  const postedAtRaw = job.postedAt ?? job.postedDate ?? '';
  const parsedDate = parseJobDate(postedAtRaw);
  const freshness = parsedDate ? formatAge(parsedDate) : null;
  const isRemote = job.workRemoteAllowed || job.workplaceTypes?.some(t => t.toLowerCase().includes('remote'));

  const { applyStatus } = job;
  const source = (job as { source?: string }).source ?? 'linkedin';

  return (
    <div
      className={`job-card ${applyStatus === 'done' ? 'done' : ''} source-${source}`}
      onClick={onDetails}
      style={{ cursor: 'pointer' }}
    >
      {applyStatus === 'done' && <div className="done-badge">✓ Lettre prête</div>}
      {source === 'malt' && <div className="source-badge malt">🟠 Malt</div>}

      <div className="job-card-body">
        <div className="job-title-row">
          <h2 className="job-title">{title}</h2>
        </div>

        <div className="job-meta">
          <span className="meta-company">{company}</span>
          {location && <span className="meta-sep">·</span>}
          {location && <span className="meta-location">{location}</span>}
        </div>

        <div className="job-tags">
          {type && <span className="tag">{type}</span>}
          {level && <span className="tag">{level}</span>}
          {isRemote && <span className="tag tag-fresh">Remote</span>}
          {Array.isArray(job.industries)
            ? job.industries.slice(0, 2).map((ind) => (
                <span key={ind} className="tag tag-dim">{ind}</span>
              ))
            : job.industries
            ? <span className="tag tag-dim">{String(job.industries).split(',')[0].trim()}</span>
            : null}
          {freshness
            ? <span className={`tag tag-${freshness.level}`}>{freshness.label}</span>
            : postedAtRaw
            ? <span className="tag tag-dim">{postedAtRaw}</span>
            : null}
        </div>

        {snippet && <p className="job-snippet">{snippet}</p>}
      </div>

      <div className="job-card-footer">
        <button
          className={applyStatus === 'done' ? 'success' : 'ghost'}
          onClick={(e) => { e.stopPropagation(); onDetails(); }}
          style={{ marginLeft: 'auto' }}
        >
          {applyStatus === 'done' ? '✓ Voir la lettre' : 'Détails →'}
        </button>
      </div>
    </div>
  );
}
