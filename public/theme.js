// Restore the selected theme before React mounts, even under the Lambda CSP.
try {
  if (localStorage.getItem("wltheme") === "dark") {
    document.documentElement.dataset.theme = "dark";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#000000");
  }
} catch {
  // Storage can be disabled in private browsing. Keep the light default.
}
