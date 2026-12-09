import React, { useEffect, useState } from "react";
import { api } from "../api";
import { AuthSession, Institution, UserRole } from "../types";
import { SolaceLogo } from "./SolaceLogo";

interface Props {
  onAuthenticated: (session: AuthSession) => void;
}

export function AuthPage({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // Login fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Additional registration fields
  const [name, setName] = useState("");
  const [surname, setSurname] = useState("");
  const [institutionId, setInstitutionId] = useState<number>(0);
  const [role, setRole] = useState<UserRole>("Data Holder");

  useEffect(() => {
    api
      .getInstitutions()
      .then((list) => {
        setInstitutions(list);
        if (list.length > 0) {
          setInstitutionId(list[0].id);
        }
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      const session = await api.login(email, password);
      onAuthenticated(session);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    if (!institutionId) {
      setError("Please select an institution.");
      return;
    }
    setLoading(true);
    try {
      await api.register({
        name,
        surname,
        email,
        password,
        institution_id: institutionId,
        role,
      });
      // Do NOT auto-login: account must be enabled by the Keycloak administrator first
      setPassword("");
      setMode("login");
      setInfoMessage(
        "Registration submitted! Your account must be validated by an administrator before you can log in."
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: "490px", margin: "2.5rem auto", padding: "0 1rem", width: "100%" }}>
      <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
        <SolaceLogo height={54} />
        <p
          style={{
            margin: "0.45rem 0 0",
            fontSize: "0.85rem",
            color: "var(--solace-teal-dark)",
            fontWeight: 600,
          }}
        >
          Strengthening the screening of Lung Cancer in Europe
        </p>
        <p style={{ margin: "0.15rem 0 0", fontSize: "0.82rem", color: "var(--muted)" }}>
          CSV Data Submission & Validation Portal
        </p>
      </div>

      <div className="card">
        <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.5rem" }}>
          <button
            type="button"
            className={mode === "login" ? "btn-primary" : "btn-secondary"}
            style={{ flex: 1 }}
            onClick={() => {
              setMode("login");
              setError(null);
            }}
          >
            Log In
          </button>
          <button
            type="button"
            className={mode === "register" ? "btn-primary" : "btn-secondary"}
            style={{ flex: 1 }}
            onClick={() => {
              setMode("register");
              setError(null);
              setInfoMessage(null);
            }}
          >
            Register
          </button>
        </div>

        {error && <div className="alert-error">{error}</div>}
        {infoMessage && <div className="alert-success">{infoMessage}</div>}

        {mode === "login" ? (
          <form onSubmit={handleLogin}>
            <h2>Sign In</h2>
            <label htmlFor="login-email">Email (Username)</label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@institution.org"
            />

            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            <button
              type="submit"
              className="btn-primary"
              style={{ width: "100%" }}
              disabled={loading}
            >
              {loading ? "Signing in..." : "Log In"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister}>
            <h2>Request Account</h2>

            <label htmlFor="reg-name">Name</label>
            <input
              id="reg-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />

            <label htmlFor="reg-surname">Surname</label>
            <input
              id="reg-surname"
              type="text"
              required
              value={surname}
              onChange={(e) => setSurname(e.target.value)}
            />

            <label htmlFor="reg-email">Email</label>
            <input
              id="reg-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <label htmlFor="reg-password">Password</label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            <label htmlFor="reg-institution">Institution</label>
            <select
              id="reg-institution"
              required
              value={institutionId}
              onChange={(e) => setInstitutionId(Number(e.target.value))}
            >
              {institutions.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.name} ({inst.country})
                </option>
              ))}
            </select>

            <label htmlFor="reg-role">User Profile</label>
            <select
              id="reg-role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
            >
              <option value="Data Holder">Data Holder</option>
              <option value="Data Manager">Data Manager</option>
            </select>

            <button
              type="submit"
              className="btn-primary"
              style={{ width: "100%" }}
              disabled={loading}
            >
              {loading ? "Submitting Registration..." : "Register"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
