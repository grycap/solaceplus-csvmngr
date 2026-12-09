import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { SubmissionStatus, SubmissionSummary } from "../types";
import { StatusHistoryModal } from "./StatusHistoryModal";

interface Props {
  token: string;
}

const FILTER_OPTIONS = [
  "All",
  "Submitted",
  "Under review",
  "Approved",
  "Changes needed",
];

export function ManagerDashboard({ token }: Props) {
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Status history modal state
  const [historySub, setHistorySub] = useState<SubmissionSummary | null>(null);

  // Change status modal state
  const [reviewSub, setReviewSub] = useState<SubmissionSummary | null>(null);
  const [decisionMode, setDecisionMode] = useState<"approve" | "review">(
    "approve"
  );
  const [reviewSubStatus, setReviewSubStatus] =
    useState<SubmissionStatus>("Under review");
  const [comment, setComment] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);

  const loadSubmissions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAllSubmissions(statusFilter, token);
      setSubmissions(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, token]);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  const openChangeStatusModal = (sub: SubmissionSummary) => {
    setReviewSub(sub);
    setDecisionMode("approve");
    setReviewSubStatus("Under review");
    setComment("");
  };

  const handleSaveStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewSub) return;

    const targetStatus: SubmissionStatus =
      decisionMode === "approve" ? "Approved" : reviewSubStatus;

    setSavingStatus(true);
    setError(null);
    try {
      await api.addSubmissionStatus(
        reviewSub.id,
        {
          status: targetStatus,
          comment: comment.trim() || undefined,
        },
        token
      );
      setReviewSub(null);
      await loadSubmissions();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingStatus(false);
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

      <div className="card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "1rem",
            marginBottom: "1rem",
          }}
        >
          <h2 style={{ margin: 0 }}>All Submissions</h2>

          {/* Top Filter Control */}
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <label
              htmlFor="status-filter"
              style={{ margin: 0, whiteSpace: "nowrap" }}
            >
              Filter by Status:
            </label>
            <select
              id="status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ margin: 0, width: "190px" }}
            >
              {FILTER_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <p>Loading submissions...</p>
        ) : submissions.length === 0 ? (
          <p style={{ color: "#64748b" }}>
            No submissions found for filter "{statusFilter}".
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Submission ID</th>
                <th>Data Holder</th>
                <th>CSV File</th>
                <th>Status</th>
                <th>Timestamp</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((sub) => (
                <tr key={sub.id}>
                  <td className="mono">{sub.id}</td>
                  <td>
                    <div>{sub.user_full_name}</div>
                    <div style={{ fontSize: "0.8rem", color: "#64748b" }}>
                      {sub.institution_name}
                    </div>
                  </td>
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
                      onClick={() => setHistorySub(sub)}
                      title="Click to view status comments"
                    >
                      {sub.latest_status}
                    </button>
                  </td>
                  <td>
                    {new Date(sub.latest_status_timestamp).toLocaleString()}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => openChangeStatusModal(sub)}
                    >
                      Change Status
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Change Status Modal (Approve / Review + Comment) */}
      {reviewSub && (
        <div className="modal-backdrop" onClick={() => setReviewSub(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>Update Submission Status</h3>
            <p style={{ fontSize: "0.875rem", color: "#64748b" }}>
              File: <strong>{reviewSub.file_name}</strong> — Submitted by{" "}
              {reviewSub.user_full_name}
            </p>

            <form onSubmit={handleSaveStatus}>
              <label>Decision</label>
              <div
                style={{
                  display: "flex",
                  gap: "1rem",
                  marginBottom: "1rem",
                }}
              >
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.4rem",
                    fontWeight: 500,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="radio"
                    name="decision"
                    checked={decisionMode === "approve"}
                    onChange={() => setDecisionMode("approve")}
                  />
                  Approve
                </label>

                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.4rem",
                    fontWeight: 500,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="radio"
                    name="decision"
                    checked={decisionMode === "review"}
                    onChange={() => setDecisionMode("review")}
                  />
                  Review
                </label>
              </div>

              {decisionMode === "review" && (
                <div>
                  <label htmlFor="review-stage">Review Status</label>
                  <select
                    id="review-stage"
                    value={reviewSubStatus}
                    onChange={(e) =>
                      setReviewSubStatus(e.target.value as SubmissionStatus)
                    }
                  >
                    <option value="Under review">
                      Under review (Acknowledge reception)
                    </option>
                    <option value="Changes needed">
                      Changes needed (Request revisions)
                    </option>
                  </select>
                </div>
              )}

              <label htmlFor="manager-comment">Comment</label>
              <textarea
                id="manager-comment"
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Add validation feedback or approval notes..."
                required={
                  decisionMode === "review" &&
                  reviewSubStatus === "Changes needed"
                }
              />

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "0.75rem",
                }}
              >
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setReviewSub(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={savingStatus}
                >
                  {savingStatus ? "Saving..." : "Save Status"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Status History Modal */}
      {historySub && (
        <StatusHistoryModal
          submissionId={historySub.id}
          fileName={historySub.file_name}
          token={token}
          onClose={() => setHistorySub(null)}
        />
      )}
    </div>
  );
}