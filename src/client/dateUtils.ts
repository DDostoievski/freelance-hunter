/**
 * Parses a job date string from Apify (LinkedIn format).
 * Handles ISO dates AND relative strings like "2 days ago", "1 week ago".
 */
export function parseJobDate(str: string): Date | null {
  if (!str) return null;

  // ISO / standard date string
  const iso = new Date(str);
  if (!isNaN(iso.getTime())) return iso;

  const now = new Date();
  const s = str.toLowerCase().trim();

  const hours = s.match(/^(\d+)\s*hour/);
  if (hours) {
    const d = new Date(now);
    d.setHours(d.getHours() - parseInt(hours[1]));
    return d;
  }

  const days = s.match(/^(\d+)\s*day/);
  if (days) {
    const d = new Date(now);
    d.setDate(d.getDate() - parseInt(days[1]));
    return d;
  }

  const weeks = s.match(/^(\d+)\s*week/);
  if (weeks) {
    const d = new Date(now);
    d.setDate(d.getDate() - parseInt(weeks[1]) * 7);
    return d;
  }

  const months = s.match(/^(\d+)\s*month/);
  if (months) {
    const d = new Date(now);
    d.setMonth(d.getMonth() - parseInt(months[1]));
    return d;
  }

  return null;
}

export type FreshnessLevel = 'fresh' | 'recent' | 'aging' | 'stale';

export function formatAge(date: Date): { label: string; level: FreshnessLevel } {
  const diffDays = Math.floor((Date.now() - date.getTime()) / 86_400_000);

  if (diffDays === 0) return { label: "Aujourd'hui", level: 'fresh' };
  if (diffDays === 1) return { label: 'Hier', level: 'fresh' };
  if (diffDays < 7)  return { label: `il y a ${diffDays}j`, level: 'fresh' };
  if (diffDays < 14) return { label: 'il y a 1 sem', level: 'recent' };
  if (diffDays < 28) return { label: `il y a ${Math.floor(diffDays / 7)} sem`, level: 'aging' };
  return { label: `il y a ${Math.floor(diffDays / 30)} mois`, level: 'stale' };
}
