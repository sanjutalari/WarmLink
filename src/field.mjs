const ones =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const tens =
  "zero ten twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
export function spokenCount(raw) {
  const words = raw
    .toLowerCase()
    .trim()
    .replace(/[.!?]$/, "")
    .replace(/-/g, " ")
    .replace(/^(?:we |i )?(?:please )?(?:need |request |send )?/, "")
    .split(/\s+/);
  let count;
  if (/^\d{1,5}$/.test(words[0])) count = Number(words.shift());
  else if (ones.includes(words[0]) || tens.includes(words[0])) {
    count = 0;
    if (words[1] === "hundred" && ones.indexOf(words[0]) > 0) {
      count = 100 * ones.indexOf(words.shift());
      words.shift();
      if (words[0] === "and") words.shift();
    }
    if (tens.indexOf(words[0]) >= 2) count += tens.indexOf(words.shift()) * 10;
    if (ones.includes(words[0])) count += ones.indexOf(words.shift());
  }
  const item = words.join(" ");
  if (
    count === undefined ||
    count > 10000 ||
    /\d/.test(item) ||
    item.length > 32 ||
    words.some(
      (x) =>
        ones.includes(x) ||
        tens.includes(x) ||
        ["hundred", "thousand", "point", "and"].includes(x),
    )
  )
    return null;
  return { count, item };
}
export function distanceKm([lng, lat], [x, y]) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((lat - y) * rad) / 2) ** 2 +
    Math.cos(lat * rad) *
      Math.cos(y * rad) *
      Math.sin(((lng - x) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function mapDirections(
  point,
  mode = "driving",
  origin,
  preview = false,
) {
  if (
    !Array.isArray(point) ||
    point.length !== 2 ||
    !point.every(Number.isFinite) ||
    Math.abs(point[0]) > 180 ||
    Math.abs(point[1]) > 85.05112878 ||
    !["walking", "driving"].includes(mode)
  )
    return null;
  const params = new URLSearchParams({
    api: "1",
    destination: point[1] + "," + point[0],
    travelmode: mode,
    dir_action: "navigate",
  });
  if (preview) params.delete("dir_action");
  if (
    Array.isArray(origin) &&
    origin.length === 2 &&
    origin.every(Number.isFinite) &&
    Math.abs(origin[0]) <= 180 &&
    Math.abs(origin[1]) <= 90
  )
    params.set("origin", origin[1] + "," + origin[0]);
  return "https://www.google.com/maps/dir/?" + params;
}
