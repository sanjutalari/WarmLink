import React, { useEffect, useState } from "react";
import { Bell, BellRing } from "lucide-react";
import { post } from "./Login";
const call = (type, subscription) => post({ type, subscription }, "/control");
const supported = () =>
  isSecureContext &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;
export async function detach() {
  if (window.WarmLinkPhone) {
    window.WarmLinkPhone.postMessage("off");
    return;
  }
  if (!supported()) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    try {
      await call("pushOff", sub);
    } finally {
      await sub.unsubscribe();
    }
  }
  localStorage.removeItem("wl-push");
  window.dispatchEvent(new Event("wl-alerts"));
}
export default function Push({ user }) {
  const [active, set] = useState(false),
    [busy, wait] = useState(false),
    [note, msg] = useState("");
  useEffect(() => {
    if (!supported()) return;
    const sync = () =>
      navigator.serviceWorker
        .getRegistration()
        .then((r) => r?.pushManager.getSubscription())
        .then((sub) =>
          set(
            !!sub &&
              Notification.permission === "granted" &&
              localStorage.getItem("wl-push") === user.sub,
          ),
        )
        .catch(() => {});
    sync();
    window.addEventListener("wl-alerts", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("wl-alerts", sync);
      window.removeEventListener("storage", sync);
    };
  }, [user.sub]);
  async function run(mode) {
    wait(true);
    msg("");
    try {
      if (!supported())
        throw Error(
          "Use a supported HTTPS browser. On iPhone, install WarmLink on the Home Screen first.",
        );
      if (mode === "off") {
        await detach();
        set(false);
        msg("Alerts turned off on this device.");
        return;
      }
      if ((await Notification.requestPermission()) !== "granted")
        throw Error(
          "Allow notifications in your browser’s site settings to receive alerts.",
        );
      await navigator.serviceWorker.register("/sw.js");
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (sub && localStorage.getItem("wl-push") !== user.sub) {
        await sub.unsubscribe();
        sub = null;
      }
      if (!sub) {
        const { key } = await call("pushKey");
        const raw = key.replace(/-/g, "+").replace(/_/g, "/");
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: Uint8Array.from(
            atob(raw + "=".repeat((4 - (raw.length % 4)) % 4)),
            (c) => c.charCodeAt(0),
          ),
        });
      }
      await call("pushOn", sub);
      localStorage.setItem("wl-push", user.sub);
      window.dispatchEvent(new Event("wl-alerts"));
      set(true);
      await call("pushTest", sub);
      msg("Test sent. Keep browser notifications enabled.");
    } catch (e) {
      msg(e.message);
    } finally {
      wait(false);
    }
  }
  if (window.WarmLinkPhone)
    return (
      <div className="push-card">
        <p>Set up Android notifications, check the last sync or test a closed-app alert.</p>
        <button className="primary" onClick={() => window.WarmLinkPhone.postMessage("alerts")}>
          <Bell size={16} /> Android alerts
        </button>
      </div>
    );
  return (
    <details className="push-card">
      <summary>
        {active ? <BellRing size={16} /> : <Bell size={16} />}{" "}
        {active ? "Device alerts on" : "Enable device alerts"}
      </summary>
      <p>
        Receive role-specific updates even with the tab closed. Use a private
        device. Alerts expire after 90 days or when you sign out.
      </p>
      <div className="wl-actions">
        <button disabled={busy} className="primary" onClick={() => run("on")}>
          {active ? "Renew and test" : "Enable and test"}
        </button>
        {active && (
          <button disabled={busy} onClick={() => run("off")}>
            Turn off
          </button>
        )}
      </div>
      <small role="status">{note}</small>
    </details>
  );
}
