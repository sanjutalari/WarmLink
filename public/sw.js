// Keep only the public offline screen and its logo. Never store account data.
const shellCache = "warmlink-offline-1";
self.addEventListener("install", (event) => event.waitUntil(
  caches.open(shellCache).then((c) => c.addAll(["/offline.html", "/icon-192.png"]))
    .catch(() => {}).then(() => self.skipWaiting())
));
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === "navigate" || new URL(req.url).pathname === "/icon-192.png") {
    event.respondWith(fetch(req).catch(async () => {
      const key = req.mode === "navigate" ? "/offline.html" : "/icon-192.png";
      return (await caches.match(key)) || Response.error();
    }));
  }
});
const notices = {
  route: [
    "Route change waiting",
    "Stop safely before reviewing your new stop.",
    "/#network",
  ],
  shiftRoute: ["Route change waiting", "Review the proposal when parked.", "/"],
  arrival: [
    "Delivery at your desk",
    "Count the supplies and confirm the receipt.",
    "/#network",
  ],
  review: [
    "Access request",
    "Review a verified member in Admin centre.",
    "/#admin",
  ],
  reviewRoute: [
    "Guide found an overlap",
    "Review the recommended change in Dispatch.",
    "/#network",
  ],
  pickup: [
    "New pickup",
    "Check the required capacity before reserving.",
    "/#network",
  ],
  assignment: [
    "Team assignment changed",
    "Open Dispatch to check your role.",
    "/#network",
  ],
  dispatch: ["Dispatch updated", "Review the latest change.", "/#network"],
  receipt: ["Receipt recorded", "Check your remaining load.", "/#network"],
  shift: ["Shift updated", "Review the latest change.", "/"],
  access: ["Access reviewed", "Sign in to check your status.", "/"],
  test: [
    "Alerts are ready",
    "WarmLink can reach this device while the website is closed.",
    "/",
  ],
};
self.addEventListener("push", (e) => {
  let kind;
  try {
    kind = e.data.json().kind;
  } catch {}
  const [title, body, url] = notices[kind] || notices.shift;
  e.waitUntil(
    self.registration.showNotification("WarmLink · " + title, {
      body,
      icon: "/icon-192.png",
      data: { url },
      tag: "wl-" + kind,
      renotify: true,
    }),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = e.notification.data?.url;
  e.waitUntil(
    self.clients.openWindow(
      ["/", "/#admin", "/#network"].includes(url) ? url : "/",
    ),
  );
});
