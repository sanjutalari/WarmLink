import React, { useState, useEffect } from "react";
import {
  Layers,
  BookOpen,
  HeartHandshake,
  LayoutDashboard,
  Users,
  ShieldCheck,
  Smartphone,
  ArrowRight,
  UserRoundCheck,
  LogOut,
  RefreshCw,
} from "lucide-react";
import "./login.css";
import { gmailHint } from "../email.mjs";
import Push, { detach } from "./Push.jsx";
import { ThemeToggle } from "./ui.jsx";
const options = {
  co: "Coordinator",
  donor: "Public donor",
  lead: "Collection lead",
  vol: "Volunteer",
  s0: "Shelter staff · AIIMS",
  s1: "Shelter staff · Safdarjung",
  s2: "Shelter staff · Green Park",
};
export const label = (role) =>
  role?.startsWith("v:")
    ? "Volunteer"
    : role === "audit"
      ? "Sub-admin"
      : options[role];
export const adminOptions = { ...options, audit: "Sub-admin · Read only" };
export const demo = location.pathname === "/demo";
export let account = null;
export async function post(a, path = "/auth") {
  const resp = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(a),
  });
  const result = await resp.json();
  if (!resp.ok) throw Object.assign(Error(result.error), { code: result.code });
  return result;
}
export function SignOut() {
  const [err, set] = useState("");
  return (
    <>
      <button
        onClick={async () => {
          try {
            await detach().catch(() => {});
            await post({ type: "logout" });
            location.replace("/");
          } catch {
            set("Reconnect to sign out.");
          }
        }}
      >
        <LogOut />
        Sign out
      </button>
      {err}
    </>
  );
}
const choices = Object.entries(options).map(([k, v]) => (
  <option key={k} value={k}>
    {v}
  </option>
));
export function People({ onChange, roster }) {
  const [items, set] = useState([]),
    [note, msg] = useState("");
  async function load() {
    try {
      set(await post({ type: "members" }, "/team"));
    } catch (e) {
      msg(e.message);
    }
  }
  useEffect(() => {
    if (roster)
      set(
        [...roster].sort(
          (a, b) =>
            Number(b.status === "pending") - Number(a.status === "pending"),
        ),
      );
    else load();
  }, [roster]);
  async function review(m, role, status) {
    try {
      await post({ type: "review", sub: m.sub, role, status }, "/team");
      await load();
      await onChange?.();
      msg(status === "approved" ? "Access saved." : "Access removed.");
    } catch (e) {
      msg(e.message);
    }
  }
  return (
    <>
      <header>
        <b>Team access</b>
        <button onClick={load}>
          <RefreshCw />
          Refresh
        </button>
      </header>
      {note && <p role="status">{note}</p>}
      {items.length === 1 && (
        <p>
          Share the home address with your team. Requests appear here after
          email verification and first sign-in.
        </p>
      )}
      {items.map((m) => (
        <form
          className="review"
          key={m.sub + m.status + m.role}
          onSubmit={(e) => {
            e.preventDefault();
            review(m, e.target.roleChoice.value, "approved");
          }}
        >
          <b>{m.email}</b>
          <small>
            {m.status} · {label(m.role) || label(m.requested)}{" "}
            {m.inactive ? " · Inactive for 90 days" : ""}
            {m.lastLoginAt && (
              <span>
                {" "}
                · Last sign-in{" "}
                {new Date(m.lastLoginAt).toLocaleDateString("en-IN")}
              </span>
            )}
          </small>
          {account.owner && !m.owner && m.sub !== account.sub && (
            <>
              <select
                aria-label={"Role for " + m.email}
                name="roleChoice"
                defaultValue={
                  m.role.startsWith("v:")
                    ? "vol"
                    : adminOptions[m.role]
                      ? m.role
                      : m.requested
                }
              >
                {choices}
                <option value="audit">Sub-admin · Read only</option>
              </select>
              <div className="actions">
                <button className="primary">
                  {m.status === "approved" ? "Save role" : "Approve"}
                </button>
                {m.status !== "denied" && (
                  <button
                    type="button"
                    onClick={() => review(m, m.requested, "denied")}
                  >
                    {m.status === "pending" ? "Decline" : "Revoke"}
                  </button>
                )}
              </div>
            </>
          )}
        </form>
      ))}
    </>
  );
}
export function AccountPanel() {
  return (
    <>
      <p>
        {account.email} · {label(account.role)}
      </p>
      <div className="actions">
        <SignOut />
        <button onClick={() => location.assign("/demo")}>
          Open judges’ demo
        </button>
      </div>
      <hr />
      <Push user={account} />
      {account.owner ? (
        <a href="/#admin">Open Admin centre</a>
      ) : (
        account.role === "co" && (
          <p>
            The owner reviews membership. Assign approved members in Dispatch
            network.
          </p>
        )
      )}
    </>
  );
}
export function Gate({ children }) {
  const [user, set] = useState(null),
    [stage, go] = useState(demo ? "app" : "loading"),
    [email, change] = useState(""),
    [note, msg] = useState(""),
    [busy, wait] = useState(false);
  function update(m) {
    account = m;
    set(m);
    go(!m ? "login" : m.status === "approved" ? "app" : m.status);
  }
  const hint = gmailHint(email);
  const [resendAt, setResendAt] = useState(0);
  useEffect(() => {
    if (!resendAt) return;
    const id = setTimeout(
      () => setResendAt(0),
      Math.max(0, resendAt - Date.now()),
    );
    return () => clearTimeout(id);
  }, [resendAt]);
  useEffect(() => {
    if (stage !== "pending") return;
    const refresh = () => {
      if (!document.hidden)
        post({ type: "me" })
          .then(update)
          .catch(() => {});
    };
    const id = setInterval(refresh, 12000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", refresh);
    };
  }, [stage]);
  async function resend() {
    if (resendAt || busy) return;
    if (!email.trim() || hint)
      return msg(
        "Check your email spelling first. If it was wrong during signup, create an account with the corrected email.",
      );
    wait(true);
    try {
      await post({ type: "resend", email });
      setResendAt(Date.now() + 30000);
      msg(
        "If verification is pending, check " +
          email +
          " for the latest code, including Spam. If you already verified, sign in.",
      );
    } catch (e) {
      msg(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (!demo)
      post({ type: "me" })
        .then(update)
        .catch(() => go("login"));
  }, []);
  if (stage === "app") return children;
  const titles = {
    loading: "Opening WarmLink…",
    login: "Welcome back",
    signup: "Join the team",
    confirm: "Verify your email",
    forgot: "Reset password",
    reset: "Set a new password",
    register: "Request team access",
    pending: "Awaiting approval",
    denied: "Access declined",
  };
  async function submit(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    wait(true);
    msg("");
    try {
      if (stage === "pending" || stage === "denied") {
        update(await post({ type: "me" }));
        return;
      }
      const address = email.trim().toLowerCase();
      if (stage === "signup" && hint)
        return msg(
          "Did you mean " +
            hint +
            "? Check the address before creating an account.",
        );
      const savedRole =
        sessionStorage.getItem("wlrequestEmail") === address
          ? sessionStorage.getItem("wlrequest")
          : null;
      const r = await post({
        ...f,
        email,
        type: stage === "register" ? "request" : stage,
        role:
          f.role || (stage === "login" ? savedRole : undefined) || undefined,
      });
      if (["login", "register"].includes(stage)) {
        sessionStorage.removeItem("wlrequest");
        sessionStorage.removeItem("wlrequestEmail");
        update(r);
      } else if (stage === "forgot") {
        go("reset");
        msg("Check your inbox for a reset code.");
      } else if (stage === "signup") {
        sessionStorage.setItem("wlrequestEmail", address);
        sessionStorage.setItem("wlrequest", f.role);
        go("confirm");
        msg(
          "Check " +
            address +
            " for your code. After verifying, sign in to activate access or send your request.",
        );
      } else {
        go("login");
        msg(
          stage === "reset"
            ? "Password updated. Sign in again."
            : "Email verified. Sign in now to activate access or submit your role request.",
        );
      }
    } catch (e) {
      msg(e.message);
      if (e.code === "UserNotConfirmedException") go("confirm");
      if (
        e.code === "UsernameExistsException" ||
        e.code === "CodeDeliveryFailureException"
      )
        go("confirm");
    } finally {
      wait(false);
    }
  }
  function link(to, text) {
    return (
      <button
        className="authlink"
        type="button"
        onClick={() => {
          msg("");
          go(to);
        }}
      >
        {text}
      </button>
    );
  }
  const pending = ["pending", "denied"].includes(stage);
  return (
    <main className="portal">
      <div className="portal-theme-corner">
        <ThemeToggle />
      </div>
      <aside>
        <div className="brand">
          <span className="wl-brand-mark">
            <Layers size={18} strokeWidth={2} />
          </span>
          <span>WarmLink</span>
        </div>
        <div>
          <h1>
            Winter relief
            <br />
            in South Delhi
          </h1>
          <p>
            One shared record for every pickup, route change and confirmed
            delivery.
          </p>
        </div>
      </aside>
      <section>
        <div className="loginbox">
          <span className="tag">
            <UserRoundCheck size={16} /> Team workspace
          </span>
          <h1>{titles[stage]}</h1>
          {stage === "signup" && (
            <p>
              Verify your email and sign in. The owner reviews access unless you
              were preapproved.
            </p>
          )}
          {pending && (
            <p>
              {user.email} · {label(user.requested)}
              <br />
              {stage === "pending"
                ? user.inactive
                  ? "Your last sign-in was at least 90 days ago. The owner has been asked to review access."
                  : "The owner must approve your assignment. This page checks for approval automatically."
                : "Contact your coordinator to review access."}
            </p>
          )}
          {stage !== "loading" && (
            <form key={stage} onSubmit={submit}>
              {!pending && stage !== "register" && (
                <label className="field">
                  Email address
                  <input
                    type="email"
                    name="email"
                    value={email}
                    required
                    autoComplete="email"
                    placeholder="you@example.org"
                    onChange={(e) => change(e.target.value)}
                  />
                  {hint && (
                    <small className="email-warning">
                      Check the domain.{" "}
                      <button
                        className="authlink"
                        type="button"
                        onClick={() => change(hint)}
                      >
                        Use {hint}
                      </button>
                    </small>
                  )}
                </label>
              )}
              {["confirm", "reset"].includes(stage) && (
                <label className="field">
                  Verification code
                  <input
                    name="code"
                    required
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                  />
                  {stage === "confirm" && (
                    <small>
                      Use the latest six digits. Check Spam. If your address was
                      misspelled, return to Create account and register the
                      corrected address.
                    </small>
                  )}
                </label>
              )}
              {["signup", "login", "reset"].includes(stage) && (
                <label className="field">
                  Password
                  <input
                    name="password"
                    type="password"
                    required
                    minLength={12}
                    autoComplete={
                      stage === "login" ? "current-password" : "new-password"
                    }
                  />
                  {stage !== "login" && (
                    <small>
                      12+ characters with upper and lower case, a number and a
                      symbol.
                    </small>
                  )}
                </label>
              )}
              {["register", "signup"].includes(stage) && (
                <label className="field">
                  Requested role
                  <select
                    name="role"
                    defaultValue={location.hash === "#donor" ? "donor" : "vol"}
                  >
                    {choices}
                  </select>
                </label>
              )}
              {note && (
                <p role="alert" className="notice">
                  {note}
                </p>
              )}
              <button className="primary full" disabled={busy}>
                {busy
                  ? "Please wait…"
                  : {
                      login: "Sign in",
                      signup: "Create account",
                      forgot: "Send reset code",
                      confirm: "Verify email",
                      reset: "Save password",
                      register: "Continue",
                    }[stage] || "Check access"}
                <ArrowRight />
              </button>
            </form>
          )}
          <div className="loginlinks">
            {stage === "login" ? (
              <>
                {link("signup", "Create account")}
                {link("forgot", "Forgot password?")}
                {link("confirm", "Verify email or resend code")}
              </>
            ) : user ? (
              <SignOut />
            ) : (
              link("login", "Back to sign in")
            )}
            {stage === "confirm" && (
              <>
                <button
                  className="authlink"
                  disabled={!!resendAt || busy}
                  onClick={resend}
                >
                  {resendAt ? "Wait 30 seconds" : "Resend code"}
                </button>
                {link("signup", "Create account")}
              </>
            )}
          </div>
          <hr />
          <div className="portal-demo-grid">
            <a href="/demo#judges">
              <BookOpen size={18} aria-hidden="true" />
              <span>Judge walkthrough</span> <ArrowRight size={16} />
            </a>
            <a href="/#give">
              <HeartHandshake size={18} aria-hidden="true" />
              <span>Match a donation</span> <ArrowRight size={16} />
            </a>
            <a href="/demo">
              <LayoutDashboard size={18} aria-hidden="true" />
              <span>Explore the judges’ demo</span> <ArrowRight size={16} />
            </a>
            <a href="/demo#relay">
              <Users size={18} aria-hidden="true" />
              <span>Play the four-person relay</span> <ArrowRight size={16} />
            </a>
            <a href="/demo#admin">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>Preview admin dashboard</span> <ArrowRight size={16} />
            </a>
            <a href="#install">
              <Smartphone size={18} aria-hidden="true" />
              <span>Install WarmLink on this device</span> <ArrowRight size={16} />
            </a>
          </div>
          <small style={{ marginTop: 10 }}>
            Sample shifts require no account.
          </small>
        </div>
      </section>
    </main>
  );
}
