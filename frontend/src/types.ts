export type Role = "student" | "faculty" | "placement";

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: Role;
  is_demo: boolean;
  student_profile_id: number | null;
  institution_id: number | null;
  department_id: number | null;
  onboarding_complete: boolean;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface SkillState {
  slug: string;
  name: string;
  category: string;
  level: number;
  status: string;
  confidence: number;
  evidence_count: number;
  last_evidence_at: string | null;
}

export interface ReadinessSkill {
  slug: string;
  name: string;
  required_level: number;
  student_level: number;
  weight: number;
  status: string;
  coverage: number;
  adjusted: number;
  classification: "verified" | "partially_demonstrated" | "missing" | "unknown";
}

export interface Readiness {
  role_slug: string;
  role_title: string;
  readiness: number;
  weighted_coverage: number;
  confidence: number;
  counts: Record<string, number>;
  note: string;
  skills: ReadinessSkill[];
}

export interface RoleMatch extends Omit<Readiness, "skills"> {
  skills: ReadinessSkill[];
}

export interface Gap {
  slug: string;
  name: string;
  required_level: number;
  student_level: number;
  classification: string;
  priority: number;
  unlocks: string[];
  resource: { title: string; url: string; provider: string; cost: string } | null;
}

export interface Dashboard {
  student: { name: string; semester: number; department: string | null; target_role: string | null; is_demo: boolean };
  skills: { tracked: number; verified: number; evidence: number; by_status: Record<string, number> };
  readiness: Readiness | null;
  priority_gaps: Gap[];
  progress: { month: string; evidence: number }[];
  assessments: { id: number; score: number | null; status: string; submitted_at: string | null }[];
  interviews: { id: number; mode: string; score: number | null; completed_at: string | null }[];
  projects: { count: number; reviewed: number };
  resume: { exists: boolean; ats_score: number | null; completeness: number | null; pending_suggestions: number };
  applications: number;
  upcoming_deadlines: { id: number; title: string; company: string; deadline: string }[];
  notifications: { id: number; title: string; body: string; kind: string; read: boolean }[];
  next_actions: { kind: string; title: string; detail: string; link: string }[];
  note: string;
}

export interface RoadmapNode {
  slug: string;
  name: string;
  status: "completed" | "in_progress" | "recommended" | "blocked";
  priority: number;
  depth: number;
  coverage: number;
  weight: number;
  unlocks: string[];
  prerequisites: string[];
}

export interface Roadmap {
  role: { slug: string; title: string };
  readiness: number;
  nodes: RoadmapNode[];
  edges: { from: string; to: string }[];
  next: string[];
  blocked: string[];
  completed: string[];
  cycles: string[][];
  note: string;
}

export interface OpportunityRow {
  opportunity_id: number;
  id: number;
  title: string;
  company: string;
  eligibility: "eligible" | "potential" | "unknown" | "not_eligible";
  missing_skills: string[];
  score: number;
  components: Record<string, number>;
  kind: string;
  location: string | null;
  apply_url: string;
  deadline: string | null;
  posted_at: string | null;
  ctc: string | null;
  vacancies: number | null;
  is_remote: boolean;
  bookmarked: boolean;
  application_status: string | null;
  reasons: string[];
  failed: string[];
}

export interface RecommendedResponse {
  generated_at: string;
  target_role: string | null;
  note: string;
  opportunities: OpportunityRow[];
}

export interface OpportunityDetail {
  id: number;
  kind: string;
  title: string;
  company: string;
  location: string | null;
  is_remote: boolean;
  description: string | null;
  employment_type: string | null;
  apply_url: string;
  posted_at: string | null;
  deadline: string | null;
  synced_at: string | null;
  source: string | null;
  source_health: string | null;
  ctc: string | null;
  vacancies: number | null;
  required_skills: string[] | null;
  preferred_skills: string[] | null;
  rounds: { name: string; type?: string }[] | null;
  eligibility: { status: string; reasons: string[]; failed: string[] };
  bookmarked: boolean;
  application_status: string | null;
  note: string;
}

export interface AssessmentSummary {
  id: number;
  title: string;
  kind: string;
  difficulty: string;
  concept: string | null;
  question_count: number;
  generated_by: string;
}

export interface AssessmentQuestion {
  id: number;
  position: number;
  prompt: string;
  kind: "mcq" | "short" | "coding" | "scenario";
  options: string[] | null;
  points: number;
  skill_slugs: string[];
}

export interface Assessment {
  id: number;
  title: string;
  kind: string;
  difficulty: string;
  concept: string | null;
  subject: string | null;
  generated_by: string;
  questions: AssessmentQuestion[];
}

export interface AssessmentResult {
  attempt_id: number;
  score: number;
  status: string;
  per_question: Record<string, { score: number; reason: string; points: number; needs_review?: boolean }>;
  feedback: string;
  awarded_skills: { skill: string; level: number; accuracy: number }[];
  needs_review: boolean;
}

export interface TutorSource {
  id: string;
  title: string;
  heading: string;
  url: string | null;
  source_type: string;
  score: number;
  cited?: boolean;
}

export interface TutorAnswer {
  conversation_id: number;
  answer: string;
  sources: TutorSource[];
  grounded: boolean;
  degraded: boolean;
  latency_ms: number;
}

export interface Subject {
  id: number;
  code: string;
  title: string;
  semester: number;
  credits: number | null;
  description: string | null;
  verification_status: string;
  source_ref: string | null;
  concept_count: number;
}

export interface Concept {
  id: number;
  name: string;
  description: string | null;
  learning_outcome: string | null;
  industry_note: string | null;
  unit: { id: number; title: string; number: number };
  subject: { id: number; title: string; semester: number; verification_status: string };
  skills: { slug: string; name: string; strength: number; method: string }[];
}

export interface SubjectDetail {
  id: number;
  code: string;
  title: string;
  semester: number;
  credits: number | null;
  description: string | null;
  learning_outcomes: string[] | null;
  verification_status: string;
  source_ref: string | null;
  units: {
    id: number;
    number: number;
    title: string;
    hours: number | null;
    concepts: { id: number; name: string; description: string | null; learning_outcome: string | null; industry_note: string | null }[];
  }[];
}

export interface CareerRoleSummary {
  id: number;
  title: string;
  slug: string;
  description: string;
  typical_tools: string[] | null;
  skill_count: number;
}

export interface ResumePayload {
  headline: string | null;
  summary: string | null;
  content: Record<string, unknown>;
  quality: { ats_score: number; completeness: number; issues: string[]; checks: Record<string, boolean> };
  suggestions: {
    id: number;
    section: string;
    proposed_text: string;
    rationale: string | null;
    status: string;
    created_at: string | null;
  }[];
  note: string;
}

export interface InterviewSession {
  id: number;
  mode: string;
  status: string;
  score: number | null;
  feedback: string | null;
  current_index: number;
  turns: { index: number; question: string; answer: string | null; score: number | null; feedback: string | null; rubric: Record<string, unknown> | null }[];
}

export interface FacultyOverview {
  cohort_size: number;
  suppressed: boolean;
  message?: string;
  department: string | null;
  skills?: { slug: string; name: string; practising_students: number; verified_students: number; mean_level: number }[];
  weakest_skills?: { slug: string; name: string; practising_students: number; verified_students: number; mean_level: number }[];
  role_readiness?: { role: string; mean_readiness: number; students_above_60: number }[];
  assessment_stats?: { attempts: number; mean_score: number };
  subjects?: { subject: string; semester: number; concepts: number; verification: string }[];
  note?: string;
}

export interface CampusDrive {
  id: number;
  company_name: string;
  role_title: string;
  location: string | null;
  ctc: string | null;
  vacancies: number | null;
  eligible_departments: string[] | null;
  min_cgpa: number | null;
  max_backlogs: number | null;
  graduation_year: number | null;
  deadline: string | null;
  drive_date: string | null;
  registration_url: string | null;
  rounds: { name: string; type?: string }[] | null;
  status: string;
  required_skills: string[] | null;
  preferred_skills: string[] | null;
  notes: string | null;
  applications: number | null;
}

export interface StudioState {
  quality: "high" | "balanced" | "low";
  last_object: string | null;
  visited_count: number;
  student: { name: string; semester: number };
  target_role: string | null;
  achievements: { skill: string; level: number; status: string }[];
  evidence_count: number;
  projects: { title: string; status: string }[];
  note: string;
}
