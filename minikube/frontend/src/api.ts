import {
  AuthSession,
  Institution,
  StatusEvent,
  SubmissionStatus,
  SubmissionSummary,
  UploadedFile,
  UserRole,
} from "./types";

declare global {
  interface Window {
    __ENV__?: {
      VITE_API_URL?: string;
    };
  }
}

const API_BASE =
  window.__ENV__?.VITE_API_URL ||
  import.meta.env.VITE_API_URL ||
  "http://localhost:8000/api";

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errData = await res.json();
      if (errData.detail) {
        message =
          typeof errData.detail === "string"
            ? errData.detail
            : JSON.stringify(errData.detail);
      }
    } catch {
      // Ignore non-JSON error bodies
    }
    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export const api = {
  getInstitutions: () => request<Institution[]>("/institutions"),

  register: (payload: {
    name: string;
    surname: string;
    email: string;
    password: string;
    institution_id: number;
    role: UserRole;
  }) =>
    request("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  login: (email: string, password: string) =>
    request<AuthSession>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  logout: (refresh_token: string) =>
    request<void>("/auth/logout", {
      method: "POST",
      body: JSON.stringify({ refresh_token }),
    }),

  uploadCsv: (file: File, token: string) => {
    const formData = new FormData();
    formData.append("file", file);
    return request<UploadedFile>(
      "/files",
      {
        method: "POST",
        body: formData,
      },
      token
    );
  },

  downloadCsv: async (fileId: string, fileName: string, token: string) => {
    const res = await fetch(`${API_BASE}/files/${fileId}/download`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error("Failed to download CSV file");
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  createSubmission: (
    payload: { file_id: string; comment?: string },
    token: string
  ) =>
    request(
      "/submissions",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      token
    ),

  getMySubmissions: (token: string) =>
    request<SubmissionSummary[]>("/submissions/me", {}, token),

  getAllSubmissions: (statusFilter: string, token: string) =>
    request<SubmissionSummary[]>(
      `/submissions?status=${encodeURIComponent(statusFilter)}`,
      {},
      token
    ),

  getSubmissionStatuses: (submissionId: string, token: string) =>
    request<StatusEvent[]>(`/submissions/${submissionId}/statuses`, {}, token),

  addSubmissionStatus: (
    submissionId: string,
    payload: { status: SubmissionStatus; comment?: string },
    token: string
  ) =>
    request<StatusEvent>(
      `/submissions/${submissionId}/statuses`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      token
    ),
};
