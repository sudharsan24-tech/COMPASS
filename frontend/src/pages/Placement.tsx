import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api";
import { Badge, Card, Empty, ErrorNote, Modal, Skeleton, STATUS_TONE, formatDate, useApiGet } from "../components/ui";
import type { CampusDrive } from "../types";

interface EligibleStudent {
  student_id: number;
  name: string;
  department: string | null;
  cgpa: number | null;
  eligibility: string;
  missing_skills: string[];
}

export default function Placement() {
  const { data, error, loading, reload } = useApiGet<CampusDrive[]>("/placement/drives");
  const [active, setActive] = useState<CampusDrive | null>(null);
  const [eligible, setEligible] = useState<EligibleStudent[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);

  async function publish(drive: CampusDrive) {
    setBusy(true);
    setActionError(null);
    try {
      await api.post(`/placement/drives/${drive.id}/publish`);
      reload();
    } catch (cause) {
      setActionError(cause);
    } finally {
      setBusy(false);
    }
  }

  async function loadEligible(drive: CampusDrive) {
    setActive(drive);
    setEligible(null);
    try {
      const result = await api.get<{ students: EligibleStudent[] }>(`/placement/drives/${drive.id}/eligible`);
      setEligible(result.students);
    } catch (cause) {
      setActionError(cause);
    }
  }

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Placement office</div>
          <h1>Campus drives</h1>
          <p className="lede">
            Publish a drive with explicit eligibility. Students see it in the same opportunity feed as external roles, and
            eligibility is evaluated by rules from stored profiles.
          </p>
        </div>
        <Link to="/placement/new" className="btn btn-primary">Create a drive</Link>
      </div>

      <ErrorNote error={error} />
      <ErrorNote error={actionError} />

      {loading && <div className="grid cols-2"><Skeleton height={160} /><Skeleton height={160} /></div>}
      {data && data.length === 0 && <Card><Empty title="No drives yet">Create the first campus drive.</Empty></Card>}

      <div className="grid cols-2">
        {(data ?? []).map((drive) => (
          <Card key={drive.id}>
            <div className="spread" style={{ alignItems: "flex-start" }}>
              <div>
                <div className="row" style={{ marginBottom: 6 }}>
                  <Badge tone={STATUS_TONE[drive.status] ?? "neutral"}>{drive.status}</Badge>
                  <Badge tone="neutral">{drive.eligible_departments?.join(", ") || "All departments"}</Badge>
                </div>
                <h3>{drive.role_title}</h3>
                <div style={{ color: "var(--muted)", fontSize: "var(--text-sm)" }}>{drive.company_name}{drive.location ? ` · ${drive.location}` : ""}</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>Applications</div>
                <div style={{ fontWeight: 800, fontSize: "1.3rem", color: "var(--navy)" }}>{drive.applications ?? 0}</div>
              </div>
            </div>

            <div className="grid cols-3" style={{ marginTop: 12, gap: 10 }}>
              <div><div className="stat-label">CTC</div><strong>{drive.ctc ?? "Not set"}</strong></div>
              <div><div className="stat-label">Vacancies</div><strong>{drive.vacancies ?? "Not set"}</strong></div>
              <div><div className="stat-label">Deadline</div><strong>{formatDate(drive.deadline)}</strong></div>
            </div>

            <div className="row" style={{ marginTop: 12 }}>
              {drive.min_cgpa !== null && <Badge tone="neutral">Min CGPA {drive.min_cgpa}</Badge>}
              {drive.max_backlogs !== null && <Badge tone="neutral">Max {drive.max_backlogs} backlogs</Badge>}
              {drive.required_skills?.map((skill) => <Badge key={skill} tone="violet">{skill}</Badge>)}
            </div>

            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => void loadEligible(drive)}>Eligible students</button>
              {drive.status !== "published" && (
                <button className="btn btn-primary btn-sm" onClick={() => void publish(drive)} disabled={busy}>Publish and notify</button>
              )}
              {drive.registration_url && <a className="btn btn-quiet btn-sm" href={drive.registration_url} target="_blank" rel="noreferrer">Registration link</a>}
            </div>
          </Card>
        ))}
      </div>

      <Modal open={active !== null} onClose={() => setActive(null)} title={`Eligible students — ${active?.company_name ?? ""}`}>
        {!eligible && <Skeleton height={120} />}
        {eligible && eligible.length === 0 && <Empty title="No student matches the published rules">Relax a criterion only if the employer allows it.</Empty>}
        {eligible && (
          <table className="table">
            <thead><tr><th>Student</th><th>Department</th><th>CGPA</th><th>Eligibility</th></tr></thead>
            <tbody>
              {eligible.map((student) => (
                <tr key={student.student_id}>
                  <td>{student.name}</td>
                  <td>{student.department ?? "—"}</td>
                  <td>{student.cgpa ?? "—"}</td>
                  <td><Badge tone={STATUS_TONE[student.eligibility] ?? "neutral"}>{student.eligibility}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)", marginTop: 10 }}>
          Only readiness-relevant fields are shown. Conversations, resumes and evidence detail stay private.
        </p>
      </Modal>
    </div>
  );
}
