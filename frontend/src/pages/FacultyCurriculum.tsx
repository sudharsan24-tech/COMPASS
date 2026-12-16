import { useState } from "react";
import { api, getToken } from "../services/api";
import { Badge, Card, Empty, ErrorNote, Field, Skeleton, formatDate, useApiGet } from "../components/ui";

interface FacultySubject {
  id: number;
  code: string;
  title: string;
  semester: number;
  verification_status: string;
  concept_count: number;
  source_ref: string | null;
}

interface DocumentRow {
  id: number;
  title: string;
  pages: number | null;
  method: string;
  status: string;
  imported_at: string | null;
}

interface UploadResult {
  document_id: number;
  status: string;
  pages?: number;
  units_detected?: number;
  units?: { number: number; title: string; concepts: { name: string }[] }[];
  warnings: string[];
  note?: string;
}

const SAMPLE = {
  semester: 5,
  code: "CS599",
  title: "Example elective",
  credits: 3,
  verification_status: "faculty_reviewed",
  description: "Imported by faculty from a reviewed syllabus.",
  units: [
    { number: 1, title: "Unit title", hours: 9, concepts: [{ name: "First concept", description: "What it covers." }] },
  ],
};

export default function FacultyCurriculum() {
  const subjects = useApiGet<FacultySubject[]>("/faculty/subjects");
  const documents = useApiGet<DocumentRow[]>("/faculty/documents");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [upload, setUpload] = useState<UploadResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [json, setJson] = useState(JSON.stringify(SAMPLE, null, 2));
  const [importMessage, setImportMessage] = useState<string | null>(null);

  async function uploadPdf() {
    if (!file) return;
    setBusy(true);
    setError(null);
    setUpload(null);
    try {
      const data = new FormData();
      data.append("file", file);
      data.append("title", title || file.name);
      data.append("source_note", note);
      const response = await fetch("/api/v1/faculty/curriculum/upload", {
        method: "POST",
        headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : {},
        body: data,
      });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).detail ?? "Upload failed");
      setUpload((await response.json()) as UploadResult);
      documents.reload();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  async function importStructured() {
    setBusy(true);
    setError(null);
    setImportMessage(null);
    try {
      const parsed = JSON.parse(json) as Record<string, unknown>;
      const result = await api.post<{ subject_id: number; title: string; concepts: number; linked: number }>("/faculty/curriculum/import", { subject: parsed });
      setImportMessage(`${result.title}: ${result.concepts} concepts embedded, ${result.linked} concept-skill links created.`);
      subjects.reload();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  async function verify(subjectId: number) {
    try {
      await api.post(`/faculty/subjects/${subjectId}/verify`);
      subjects.reload();
    } catch (cause) {
      setError(cause);
    }
  }

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Curriculum studio</div>
          <h1>Import, review, then publish</h1>
          <p className="lede">
            A PDF is parsed into draft units for review. Nothing is written as curriculum until you import reviewed
            structure. Scanned documents are stored for OCR review and create no records.
          </p>
        </div>
      </div>

      <ErrorNote error={error} />

      <div className="grid cols-2">
        <Card>
          <h2>Upload a regulation or syllabus PDF</h2>
          <div className="stack">
            <Field label="Document title" htmlFor="doc-title">
              <input id="doc-title" className="input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="B.E. CSE Regulation 2025" />
            </Field>
            <Field label="Source note" htmlFor="doc-note" hint="Record where the document came from and its date.">
              <input id="doc-note" className="input" value={note} onChange={(event) => setNote(event.target.value)} />
            </Field>
            <Field label="PDF file" htmlFor="doc-file">
              <input id="doc-file" type="file" accept="application/pdf" className="input" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
            </Field>
            <button className="btn btn-primary" onClick={() => void uploadPdf()} disabled={busy || !file}>
              {busy ? "Parsing" : "Parse for review"}
            </button>
          </div>
          {upload && (
            <div className="stack" style={{ marginTop: 12 }}>
              <Badge tone={upload.status === "needs_review" ? "coral" : "sun"}>{upload.status}</Badge>
              {upload.warnings.map((warning) => <div key={warning} className="callout warn">{warning}</div>)}
              {upload.units && upload.units.length > 0 && (
                <div className="list">
                  {upload.units.map((unit) => (
                    <div className="list-item" key={unit.number}>
                      <div>
                        <div style={{ fontWeight: 600 }}>Unit {unit.number}: {unit.title || "Untitled"}</div>
                        <div className="meta">{unit.concepts.length} concept(s) detected</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Card>

        <Card>
          <h2>Import reviewed structure</h2>
          <p className="lede" style={{ fontSize: "var(--text-sm)" }}>
            Structured JSON is the only path that marks a subject faculty reviewed. Concepts are embedded and linked to
            skills automatically.
          </p>
          <textarea className="textarea" style={{ minHeight: 220, fontFamily: "var(--font-mono)", fontSize: 12 }} value={json} onChange={(event) => setJson(event.target.value)} aria-label="Curriculum JSON" />
          <button className="btn btn-primary" style={{ marginTop: 10 }} onClick={() => void importStructured()} disabled={busy}>Import subject</button>
          {importMessage && <div className="callout good" style={{ marginTop: 10 }}>{importMessage}</div>}
        </Card>
      </div>

      <div className="grid cols-2">
        <Card>
          <div className="card-head"><h2>Subjects</h2><Badge tone="violet">{subjects.data?.length ?? 0}</Badge></div>
          {subjects.loading && <Skeleton height={120} />}
          {subjects.data && subjects.data.length === 0 && <Empty title="No subjects">Import a subject to begin.</Empty>}
          <div className="list">
            {(subjects.data ?? []).map((subject) => (
              <div className="list-item" key={subject.id}>
                <div>
                  <div style={{ fontWeight: 600 }}>{subject.code} — {subject.title}</div>
                  <div className="meta">Semester {subject.semester} · {subject.concept_count} concepts</div>
                  {subject.source_ref && <div className="meta" style={{ fontSize: 11 }}>{subject.source_ref}</div>}
                </div>
                <div style={{ textAlign: "right" }}>
                  <Badge tone={subject.verification_status === "faculty_reviewed" ? "mint" : "sun"}>{subject.verification_status}</Badge>
                  {subject.verification_status !== "faculty_reviewed" && (
                    <div><button className="btn btn-quiet btn-sm" onClick={() => void verify(subject.id)}>Mark reviewed</button></div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2>Imported documents</h2>
          <div className="list">
            {(documents.data ?? []).map((document) => (
              <div className="list-item" key={document.id}>
                <div>
                  <div style={{ fontWeight: 600 }}>{document.title}</div>
                  <div className="meta">{document.pages ?? "?"} pages · {document.method} · {formatDate(document.imported_at)}</div>
                </div>
                <Badge tone={document.status === "reviewed" ? "mint" : "sun"}>{document.status}</Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
