// Only catch common lookalikes. Never silently rewrite a recipient.
export function gmailHint(input) {
  const email = String(input || "")
    .trim()
    .toLowerCase();
  const [name, host] = email.split("@");
  if (!name || !host || host === "gmail.com" || host === "googlemail.com")
    return "";
  const gmail =
    /^(gamil|gmai|gmial|gmal|gmaill|gmmail|gmali|gmaul|gmail|gemail|gmaik|gmaili|gail|gnail|gmajl|gmaol|gmaip|mailg)\.(com|co|om|in|c0m|cm|con|cim|comn|coml|vom|ocm|com\.com|comm)$/;
  return gmail.test(host) ||
    /^gmail[a-z]?\.com$/.test(host) ||
    /^gmail\.c[a-z]{1,3}$/.test(host) ||
    /^gmailcom$/.test(host)
    ? name + "@gmail.com"
    : "";
}
