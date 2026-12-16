import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../services/api";
import { ErrorNote, Field } from "../components/ui";

export default function NewDrive() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    company_name: "",
    company_description: "",
    role_title: "",
    description: "",
    location: "Chennai",
    ctc: "",
    vacancies: "",
    eligible_departments: "CSE,AI-DS",
    min_cgpa: "",
    max_backlogs: "0",
    graduation_year: "2027",
    required_skills: "",
    preferred_skills: "",
    deadline: "",
    drive_date: "",
    registration_url: "",
    rounds: "Online assessment, Technical interview, HR interview",
    notes: "",
    status: "draft" as "draft" | "published",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload = {
        company_name: form.company_name,
        company_description: form.company_description || null,
        role_title: form.role_title,
        description: form.description || null,
        location: form.location || null,
        ctc: form.ctc || null,
        vacancies: form.vacancies ? Number(form.vacancies) : null,
        eligible_departments: form.eligible_departments.split(",").map((item) => item.trim()).filter(Boolean),
        min_cgpa: form.min_cgpa ? Number(form.min_cgpa) : null,
        max_backlogs: form.max_backlogs ? Number(form.max_backlogs) : null,
        graduation_year: form.graduation_year ? Number(form.graduation_year) : null,
        required_skills: form.required_skills.split(",").map((item) => item.trim()).filter(Boolean),
        preferred_skills: form.preferred_skills.split(",").map((item) => item.trim()).filter(Boolean),
        deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
        drive_date: form.drive_date ? new Date(form.drive_date).toISOString() : null,
        registration_url: form.registration_url || null,
        rounds: form.rounds.split(",").map((item) => ({ name: item.trim() })).filter((item) => item.name),
        notes: form.notes || null,
        status: form.status,
      };
      await api.post("/placement/drives", payload);
      navigate("/placement");
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  const update = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((state) => ({ ...state, [key]: event.target.value }));

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Placement office</div>
          <h1>Create a campus drive</h1>
          <p className="lede">Publishing notifies every eligible student. Leave a field empty when the employer has not confirmed it.</p>
        </div>
      </div>

      <form className="card" onSubmit={submit}>
        <div className="grid cols-2">
          <Field label="Company name" htmlFor="company"><input id="company" className="input" required value={form.company_name} onChange={update("company_name")} /></Field>
          <Field label="Role title" htmlFor="role"><input id="role" className="input" required value={form.role_title} onChange={update("role_title")} /></Field>
          <Field label="Location" htmlFor="location"><input id="location" className="input" value={form.location} onChange={update("location")} /></Field>
          <Field label="CTC (as published)" htmlFor="ctc"><input id="ctc" className="input" value={form.ctc} onChange={update("ctc")} placeholder="6.5 LPA" /></Field>
          <Field label="Vacancies" htmlFor="vacancies"><input id="vacancies" type="number" className="input" min={1} value={form.vacancies} onChange={update("vacancies")} /></Field>
          <Field label="Eligible departments (comma separated)" htmlFor="departments"><input id="departments" className="input" value={form.eligible_departments} onChange={update("eligible_departments")} /></Field>
          <Field label="Minimum CGPA" htmlFor="cgpa"><input id="cgpa" type="number" step={0.1} min={0} max={10} className="input" value={form.min_cgpa} onChange={update("min_cgpa")} /></Field>
          <Field label="Maximum backlogs" htmlFor="backlogs"><input id="backlogs" type="number" min={0} className="input" value={form.max_backlogs} onChange={update("max_backlogs")} /></Field>
          <Field label="Graduation year" htmlFor="year"><input id="year" type="number" className="input" value={form.graduation_year} onChange={update("graduation_year")} /></Field>
          <Field label="Application deadline" htmlFor="deadline"><input id="deadline" type="datetime-local" className="input" value={form.deadline} onChange={update("deadline")} /></Field>
          <Field label="Drive date" htmlFor="drive"><input id="drive" type="datetime-local" className="input" value={form.drive_date} onChange={update("drive_date")} /></Field>
          <Field label="Registration link" htmlFor="reg"><input id="reg" className="input" value={form.registration_url} onChange={update("registration_url")} placeholder="https://" /></Field>
          <Field label="Required skills (slugs)" htmlFor="req" hint="For example: sql, pandas"><input id="req" className="input" value={form.required_skills} onChange={update("required_skills")} /></Field>
          <Field label="Preferred skills" htmlFor="pref"><input id="pref" className="input" value={form.preferred_skills} onChange={update("preferred_skills")} /></Field>
        </div>
        <div className="grid cols-2" style={{ marginTop: 12 }}>
          <Field label="Role description" htmlFor="desc"><textarea id="desc" className="textarea" value={form.description} onChange={update("description")} /></Field>
          <Field label="Recruitment rounds (comma separated)" htmlFor="rounds"><textarea id="rounds" className="textarea" value={form.rounds} onChange={update("rounds")} /></Field>
        </div>
        <Field label="Internal note" htmlFor="notes"><input id="notes" className="input" value={form.notes} onChange={update("notes")} /></Field>
        <div className="row" style={{ marginTop: 14 }}>
          <select className="select" style={{ maxWidth: 200 }} aria-label="Status" value={form.status} onChange={(event) => setForm((state) => ({ ...state, status: event.target.value as "draft" | "published" }))}>
            <option value="draft">Save as draft</option>
            <option value="published">Publish immediately</option>
          </select>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Saving" : "Create drive"}</button>
        </div>
        <ErrorNote error={error} />
      </form>
    </div>
  );
}
