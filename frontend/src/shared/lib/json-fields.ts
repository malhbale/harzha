// On a validated JSON shape, compare its expected field count with the
// unquoted colons in the input. JSON.parse alone discards duplicate names,
// including keys written with different escapes.
export function jsonFieldCount(raw: string) {
  let quoted = false;
  let fields = 0;
  for (let i = 0; i < raw.length; i++) {
    if (quoted && raw[i] === "\\") i++;
    else if (raw[i] === '"') quoted = !quoted;
    else if (!quoted && raw[i] === ":") fields++;
  }
  return fields;
}
