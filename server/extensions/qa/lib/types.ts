// QA records, as stored (snake_case, like qa.evoke.black's) and sent to the client.
export type BuildStatus = 'testing' | 'needs_fixes' | 'passed' | 'released';
export type ResultStatus = 'pass' | 'fail' | 'blocked' | 'skip';
export type Severity = 'urgent' | 'high' | 'medium' | 'low';
export type FeedbackKind = 'bug' | 'improvement' | 'note';

export interface BuildCard {
  id: string;
  app: string;
  version: string;
  build_number: string;
  platform: string | null;
  title: string;
  status: BuildStatus;
  created_at: string;
  case_count: number;
  run_count: number;
  pass: number;
  fail: number;
  blocked: number;
  feedback_count: number;
  testers: string[];
  slug: string;
}

export interface Build {
  id: string;
  app: string;
  version: string;
  build_number: string;
  platform: string | null;
  api: string | null;
  channel: string | null;
  commit_sha: string | null;
  build_date: string | null;
  title: string;
  intro: string;
  info: { title: string; body: string }[];
  template: string;
  status: BuildStatus;
  created_at: string;
}

export interface Section {
  id: string;
  code: string;
  title: string;
  tags: string[];
  position: number;
}

export interface Case {
  id: string;
  section_id: string;
  code: string;
  steps: string;
  expected: string;
  position: number;
}

export interface Run {
  id: string;
  build_id: string;
  tester: string;
  user_id?: string | null;
  device: string;
  notes: string;
  finished_at: string | null;
  created_at: string;
}

export interface Result {
  run_id: string;
  case_id: string;
  status: ResultStatus;
  note: string;
  severity: Severity | null;
  updated_at: string;
}

export interface Feedback {
  id: string;
  run_id: string;
  kind: FeedbackKind;
  title: string;
  body: string;
  severity: Severity | null;
  case_code: string | null;
  created_at: string;
  tester?: string;
}

export interface Attachment {
  id: string;
  run_id: string;
  case_id: string | null;
  feedback_id: string | null;
  url: string;
  pathname: string;
  content_type: string;
  size: number;
  created_at: string;
}

export interface BuildData {
  build: Build;
  sections: Section[];
  cases: Case[];
  runs: Run[];
  results: Result[];
  feedback: Feedback[];
  attachments: Attachment[];
}

export interface RunData {
  run: Run;
  build: Build;
  sections: Section[];
  cases: Case[];
  results: Result[];
  feedback: Feedback[];
  attachments: Attachment[];
}
