import { useState, type FormEvent } from "react";
import { authClient } from "../lib/auth";
import "./AuthPanel.css";

interface AuthPanelProps {
  onClose: () => void;
  onAuthenticated: () => void;
}

function AuthPanel({ onClose, onAuthenticated }: AuthPanelProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setLoading(true);
    setError("");

    try {
      const result =
        mode === "signup"
          ? await authClient.signUp.email({
              name: name.trim(),
              email: email.trim(),
              password,
            })
          : await authClient.signIn.email({
              email: email.trim(),
              password,
            });

      if (result.error) {
        setError(result.error.message || "Authentication failed.");
        return;
      }

      onAuthenticated();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-backdrop" onClick={onClose}>
      <section
        className="auth-panel"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
      >
        <button
          className="auth-close"
          onClick={onClose}
          aria-label="Close authentication"
          type="button"
        >
          ×
        </button>

        <div className="auth-brand-mark">✦</div>

        <span className="section-kicker">WELCOME TO TWIGGY GENIE</span>

        <h2 id="auth-title">
          {mode === "signin" ? "Welcome back!" : "Create your account"}
        </h2>

        <p className="auth-description">
          {mode === "signin"
            ? "Sign in to continue your food journey."
            : "Join Twiggy Genie and discover your next favourite meal."}
        </p>

        <form onSubmit={handleSubmit}>
          {mode === "signup" && (
            <label className="auth-field">
              Full name
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Enter your name"
                autoComplete="name"
                required
              />
            </label>
          )}

          <label className="auth-field">
            Email address
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </label>

          <label className="auth-field">
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              autoComplete={
                mode === "signin" ? "current-password" : "new-password"
              }
              minLength={8}
              required
            />
          </label>

          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}

          <button
            className="auth-submit"
            type="submit"
            disabled={loading}
          >
            {loading
              ? "Please wait..."
              : mode === "signin"
                ? "Sign in"
                : "Create account"}
          </button>
        </form>

        <p className="auth-switch">
          {mode === "signin"
            ? "New to Twiggy Genie?"
            : "Already have an account?"}{" "}
          <button
            type="button"
            onClick={() => {
              setMode(mode === "signin" ? "signup" : "signin");
              setError("");
            }}
          >
            {mode === "signin" ? "Create account" : "Sign in"}
          </button>
        </p>

        <p className="auth-security-note">
          Your account is secured by Neon Authentication.
        </p>
      </section>
    </div>
  );
}

export default AuthPanel;