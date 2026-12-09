import { useState } from "react";
import { AuthSession } from "./types";
import { api } from "./api";
import { AuthPage } from "./components/AuthPage";
import { HolderDashboard } from "./components/HolderDashboard";
import { ManagerDashboard } from "./components/ManagerDashboard";
import { SolaceLogo, EuFundingFooter } from "./components/SolaceLogo";

const STORAGE_KEY = "csv_validator_session";

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? (JSON.parse(saved) as AuthSession) : null;
  });

  const handleAuthenticated = (newSession: AuthSession) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newSession));
    setSession(newSession);
  };

  const handleLogout = async () => {
    if (session?.refresh_token) {
      try {
        await api.logout(session.refresh_token);
      } catch {
        // Clear local session even if Keycloak token already expired
      }
    }
    localStorage.removeItem(STORAGE_KEY);
    setSession(null);
  };

  if (!session) {
    return (
      <div className="app-shell">
        <AuthPage onAuthenticated={handleAuthenticated} />
        <EuFundingFooter />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="navbar">
        <div className="navbar-brand">
          <SolaceLogo height={40} />
          <span className="navbar-subtitle">CSV Validation Portal</span>
          <span className="role-pill">{session.user.role}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <span style={{ fontSize: "0.9rem", color: "var(--muted)" }}>
            {session.user.name} {session.user.surname} ({session.user.email})
          </span>
          <button className="btn-secondary" onClick={handleLogout}>
            Log Out
          </button>
        </div>
      </header>

      <main className="container">
        {session.user.role === "Data Holder" ? (
          <HolderDashboard token={session.access_token} />
        ) : (
          <ManagerDashboard token={session.access_token} />
        )}
      </main>

      <EuFundingFooter />
    </div>
  );
}
