import { useEffect, useState } from "react";
import { api } from "../services/api";
import { Badge, Card, ErrorNote, Field, Skeleton, useApiGet } from "../components/ui";

interface ProfilePayload {
  id: number;
  name: string;
  email: string;
  institution: string | null;
  department: string | null;
  department_id: number | null;
  semester: number;
  graduation_year: number | null;
  cgpa: number | null;
  backlogs: number;
  target_role: { id: number; title: string; slug: string } | null;
  github_url: string | null;
  linkedin_url: string | null;
  location_preference: string | null;
  interests: string[];
  preferred_difficulty: string;
  onboarding_complete: boolean;
  is_demo: boolean;
}

interface RoleOption { id: number; title: string; slug: string }
interface DepartmentOption { id: number; name: string; code: string }

export default function Profile() {
  const { data, error, loading, reload } = useApiGet<ProfilePayload>("/students/me/profile");
  const roles = useApiGet<RoleOption[]>("/catalog/roles");
  const departments = useApiGet<DepartmentOption[]>("/catalog/departments");
  const [form, setForm] = useState({
    current_semester: 1,
    cgpa: "",
    backlog_count: "0",
    graduation_year: "",
    target_role_id: "",
    github_url: "",
    linkedin_url: "",
    location_preference: "",
    preferred_difficulty: "beginner",
    department_id: "",
  });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!data) return;
    setForm({
      current_semester: data.semester,
      cgpa: data.cgpa !== null ? String(data.cgpa) : "",
      backlog_count: String(data.backlogs ?? 0),
      graduation_year: data.graduation_year ? String(data.graduation_year) : "",
      target_role_id: data.target_role ? String(data.target_role.id) : "",
      github_url: data.github_url ?? "",
      linkedin_url: data.linkedin_url ?? "",
      location_preference: data.location_preference ?? "",
      preferred_difficulty: data.preferred_difficulty,
      department_id: data.department_id ? String(data.department_id) : "",
    });
  }, [data]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await api.patch("/students/me/profile", {
        current_semester: Number(form.current_semester),
        cgpa: form.cgpa ? Number(form.cgpa) : null,
        backlog_count: Number(form.backlog_count),
        graduation_year: form.graduation_year ? Number(form.graduation_year) : null,
        target_role_id: form.target_role_id ? Number(form.target_role_id) : null,
        github_url: form.github_url || null,
        linkedin_url: form.linkedin_url || null,
        location_preference: form.location_preference || null,
        preferred_difficulty: form.preferred_difficulty,
        department_id: form.department_id ? Number(form.department_id) : null,
      });
      setSaved(true);
      reload();
    } catch (cause) {
      setSaveError(cause);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="stack"><Skeleton height={120} /><Skeleton height={320} /></div>;
  if (error) return <ErrorNote error={error} />;
  if (!data) return null;

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Profile</div>
          <h1>{data.name}</h1>
          <p className="lede">
            {data.department ?? "Department not set"} · {data.institution ?? "Institution not set"}
          </p>
        </div>
        <div className="row">
          {data.is_demo && <Badge tone="sun">Demo account</Badge>}
          <Badge tone={data.onboarding_complete ? "mint" : "coral"}>{data.onboarding_complete ? "Onboarding complete" : "Onboarding incomplete"}</Badge>
        </div>
      </div>

      <form onSubmit={save} className="card">
        <h2>Academic and career settings</h2>
        <p className="lede" style={{ fontSize: "var(--text-sm)" }}>
          These values feed eligibility checks. COMPASS does not infer sensitive personal attributes and does not use them
          for recommendations.
        </p>
        <div className="grid cols-2" style={{ marginTop: 16 }}>
          <Field label="Department" htmlFor="department">
            <select id="department" className="select" value={form.department_id} onChange={(event) => setForm((state) => ({ ...state, department_id: event.target.value }))}>
              <option value="">Not set</option>
              {(departments.data ?? []).map((department) => (
                <option key={department.id} value={department.id}>{department.name} ({department.code})</option>
              ))}
            </select>
          </Field>
          <Field label="Current semester" htmlFor="semester">
            <select id="semester" className="select" value={form.current_semester} onChange={(event) => setForm((state) => ({ ...state, current_semester: Number(event.target.value) }))}>
              {Array.from({ length: 8 }, (_, index) => index + 1).map((value) => <option key={value} value={value}>Semester {value}</option>)}
            </select>
          </Field>
          <Field label="CGPA (10 point scale)" htmlFor="cgpa" hint="Used only for eligibility rules that require it.">
            <input id="cgpa" className="input" type="number" min={0} max={10} step={0.01} value={form.cgpa} onChange={(event) => setForm((state) => ({ ...state, cgpa: event.target.value }))} />
          </Field>
          <Field label="Backlogs" htmlFor="backlogs">
            <input id="backlogs" className="input" type="number" min={0} max={40} value={form.backlog_count} onChange={(event) => setForm((state) => ({ ...state, backlog_count: event.target.value }))} />
          </Field>
          <Field label="Graduation year" htmlFor="graduation">
            <input id="graduation" className="input" type="number" min={2000} max={2100} value={form.graduation_year} onChange={(event) => setForm((state) => ({ ...state, graduation_year: event.target.value }))} />
          </Field>
          <Field label="Target role" htmlFor="role">
            <select id="role" className="select" value={form.target_role_id} onChange={(event) => setForm((state) => ({ ...state, target_role_id: event.target.value }))}>
              <option value="">Not set</option>
              {(roles.data ?? []).map((role) => <option key={role.id} value={role.id}>{role.title}</option>)}
            </select>
          </Field>
          <Field label="GitHub" htmlFor="github">
            <input id="github" className="input" value={form.github_url} onChange={(event) => setForm((state) => ({ ...state, github_url: event.target.value }))} placeholder="https://github.com/..." />
          </Field>
          <Field label="LinkedIn" htmlFor="linkedin">
            <input id="linkedin" className="input" value={form.linkedin_url} onChange={(event) => setForm((state) => ({ ...state, linkedin_url: event.target.value }))} placeholder="https://www.linkedin.com/in/..." />
          </Field>
          <Field label="Preferred location" htmlFor="location">
            <input id="location" className="input" value={form.location_preference} onChange={(event) => setForm((state) => ({ ...state, location_preference: event.target.value }))} />
          </Field>
          <Field label="Explanation level" htmlFor="difficulty">
            <select id="difficulty" className="select" value={form.preferred_difficulty} onChange={(event) => setForm((state) => ({ ...state, preferred_difficulty: event.target.value }))}>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </Field>
        </div>
        <ErrorNote error={saveError} />
        {saved && <div className="callout good" style={{ marginTop: 12 }}>Profile saved. Readiness and eligibility use the new values.</div>}
        <button className="btn btn-primary" type="submit" style={{ marginTop: 16 }} disabled={saving}>{saving ? "Saving" : "Save profile"}</button>
      </form>

      <Card>
        <h2>Data controls</h2>
        <p className="lede" style={{ fontSize: "var(--text-sm)" }}>
          Your resume, evidence and conversations are private to you. Faculty see aggregates only. A deletion request is
          handled by the institution administrator.
        </p>
        <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>
          Account email: {data.email}. Model output is advisory and never a guarantee of employment.
        </p>
      </Card>
    </div>
  );
}
