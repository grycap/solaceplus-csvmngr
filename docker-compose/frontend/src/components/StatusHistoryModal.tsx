import { useEffect, useState } from "react";
import { api } from "../api";
import { StatusEvent } from "../types";

interface Props {
  submissionId: string;
  fileName: string;
  token: string;
  onClose: () => void;
}

export function StatusHistoryModal({
  submissionId,
  fileName,
  token,
  onClose,
}: Props) {
  const [events, setEvents] = useState<StatusEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getSubmissionStatuses(submissionId, token)
      .then(setEvents)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [submissionId, token]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "1rem",
          }}
        >
          <h3 style={{ margin: 0 }}>Status History & Comments</h3>
          <button className="btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>

        <p style={{ fontSize: "0.875rem", color: "#64748b", marginTop: 0 }}>
          Submission <span className="mono">{submissionId}</span> —{" "}
          <strong>{fileName}</strong>
        </p>

        {loading && <p>Loading status history...</p>}
        {error && <div className="alert-error">{error}</div>}

        {!loading &&
          !error &&
          events.map((ev) => (
            <div key={ev.id} className="timeline-item">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span
                  className={`status-badge status-${ev.status.replace(/\s+/g, "-")}`}
                >
                  {ev.status}
                </span>
                <span style={{ fontSize: "0.8rem", color: "#64748b" }}>
                  {new Date(ev.created_at).toLocaleString()}
                </span>
              </div>
              <p style={{ margin: "0.5rem 0 0", fontSize: "0.92rem" }}>
                {ev.comment ? (
                  ev.comment
                ) : (
                  <em style={{ color: "#94a3b8" }}>No comment recorded.</em>
                )}
              </p>
            </div>
          ))}
      </div>
    </div>
  );
}