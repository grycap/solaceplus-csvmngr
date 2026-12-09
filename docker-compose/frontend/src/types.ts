export type UserRole = "Data Holder" | "Data Manager";

export type SubmissionStatus =
  | "Submitted"
  | "Under review"
  | "Approved"
  | "Changes needed";

export interface Institution {
  id: number;
  name: string;
  country: string;
}

export interface User {
  id: string;
  name: string;
  surname: string;
  email: string;
  role: UserRole;
  institution_id: number;
}

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: User;
}

export interface UploadedFile {
  id: string;
  name: string;
  version: number;
  created_at: string;
}

export interface StatusEvent {
  id: number;
  submission_id: string;
  status: SubmissionStatus;
  comment: string | null;
  created_at: string;
}

export interface SubmissionSummary {
  id: string;
  user_id: string;
  user_full_name: string;
  user_email: string;
  institution_name: string;
  file_id: string;
  file_name: string;
  file_version: number;
  latest_status: SubmissionStatus;
  latest_status_timestamp: string;
  latest_comment: string | null;
  created_at: string;
}