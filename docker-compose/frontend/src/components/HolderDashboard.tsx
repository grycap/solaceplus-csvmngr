import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { SubmissionSummary, UploadedFile } from "../types";
import { StatusHistoryModal } from "./StatusHistoryModal";

interface Props {
  token: string;
}

export function HolderDashboard({ token }: Props) {
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [selectedRawFile, setSelectedRawFile] = useState<File | null>(null);
  const [selectedUploadedFileId, setSelectedUploadedFileId] = useState("");
  const [comment, setComment] = useState("");

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [activeModalSub, setActiveModalSub] =
    useState<SubmissionSummary | null>(null);

  const loadSubmissions = useCallback(async () => {
    try {
      const data = await api.getMySubmissions(token);
      setSubmissions(data);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [token]);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  const handleUploadCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRawFile) return;

    setError(null);
    setFeedback(null);
    setUploading(true);
    try {
      const uploaded = await api.uploadCsv(selectedRawFile, token);
      setUploadedFiles((prev) => [uploaded, ...prev]);
      setSelectedUploadedFileId(uploaded.id);
      setSelectedRawFile(null);
      setFeedback(
        `Uploaded "${uploaded.name}" (v${uploaded.version}). Ready to submit.`
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleCreateSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUploadedFileId) {
      setError("Please upload and select a CSV file first.");
      return;
    }

    setError(null);
    setFeedback(null);
    setSubmitting(true);
    try {
      await api.createSubmission(
        {
          file_id: selectedUploadedFileId,
          comment: comment.trim() || undefined,
        },
        token
      );
      setUploadedFiles((prev) =>
        prev.filter((f) => f.id !== selectedUploadedFileId)
      );
      setSelectedUploadedFileId("");
      setComment("");
      setFeedback("Submission created successfully.");
      await loadSubmissions();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async (fileId: string, fileName: string) => {
    try {
      await api.downloadCsv(fileId, fileName, token);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div>
      {error && <div className="alert-error">{error}</div>}
      {feedback && <div className="alert-success">{feedback}</div>}

      <div className="grid-2">
        {/* Step 1: Upload CSV File */}
        <div className="card">
          <h3>1. Upload CSV File</h3>
          <form onSubmit={handleUploadCsv}>
            <label htmlFor="csv-input">Select .csv file</label>
            <input
              id="csv-input"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) =>
                setSelectedRawFile(e.target.files?.[0] || null)
              }
              style={{ marginBottom: "1rem" }}
            />
            <button
              type="submit"
              className="btn-primary"
              disabled={!selectedRawFile || uploading}
            >
              {uploading ? "Uploading..." : "Upload CSV"}
            </button>
          </form>
        </div>

        {/* Step 2: Post Submission with Uploaded File & Comment */}
        <div className="card">
          <h3>2. Post Submission</h3>
          <form onSubmit={handleCreateSubmission}>
            <label htmlFor="uploaded-select">Uploaded CSV File</label>
            <select
              id="uploaded-select"
              value={selectedUploadedFileId}
              onChange={(e) => setSelectedUploadedFileId(e.target.value)}
            >
              <option value="">-- Select an uploaded file --</option>
              {uploadedFiles.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} (v{f.version})
                </option>
              ))}
            </select>

            <label htmlFor="sub-comment">Initial Comment</label>
            <textarea
              id="sub-comment"
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Optional notes for the Data Manager..."
            />

            <button
              type="submit"
              className="btn-primary"
              disabled={!selectedUploadedFileId || submitting}
            >
              {submitting ? "Submitting..." : "Submit CSV"}
            </button>
          </form>
        </div>
      </div>

      {/* Submissions List */}
      <div className="card">
        <h2>My Submissions</h2>
        {submissions.length === 0 ? (
          <p style={{ color: "#64748b" }}>No submissions yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Submission ID</th>
                <th>CSV File (Click to Download)</th>
                <th>Most Recent Status (Click for Comments)</th>
                <th>Status Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((sub) => (
                <tr key={sub.id}>
                  <td className="mono">{sub.id}</td>
                  <td>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => handleDownload(sub.file_id, sub.file_name)}
                    >
                      {sub.file_name} (v{sub.file_version})
                    </button>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`status-badge status-${sub.latest_status.replace(/\s+/g, "-")}`}
                      onClick={() => setActiveModalSub(sub)}
                      title="Click to view status comments"
                    >
                      {sub.latest_status}
                    </button>
                  </td>
                  <td>
                    {new Date(sub.latest_status_timestamp).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {activeModalSub && (
        <StatusHistoryModal
          submissionId={activeModalSub.id}
          fileName={activeModalSub.file_name}
          token={token}
          onClose={() => setActiveModalSub(null)}
        />
      )}
    </div>
  );
}