export interface Job {
  id?: string;
  title?: string;
  company?: string;
  companyName?: string;
  companyLogo?: string;
  companyLinkedinUrl?: string;
  location?: string;
  description?: string;
  descriptionText?: string;
  descriptionHtml?: string;
  jobDescription?: string;
  url?: string;
  link?: string;
  linkedinUrl?: string;
  jobUrl?: string;
  applyUrl?: string;
  postedAt?: string;
  postedDate?: string;
  postedAtTimestamp?: number;
  employmentType?: string;
  contractType?: string;
  seniorityLevel?: string;
  industries?: string[] | string;
  jobFunctions?: string[];
  workplaceTypes?: string[];
  workRemoteAllowed?: boolean;
  applicantsCount?: string | number;
  salary?: string;
  benefits?: string[];
  [key: string]: unknown;
}

export type ApplyStatus = 'idle' | 'generating' | 'done' | 'error';

export interface JobWithStatus extends Job {
  applyStatus: ApplyStatus;
  coverLetter?: string;
  errorMsg?: string;
}
