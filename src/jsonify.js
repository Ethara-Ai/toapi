/**
 * Flask's `jsonify` serialises with `sort_keys=True` and `ensure_ascii=True`,
 * appends a newline, and sends a bare `application/json`. Express' `res.json`
 * does none of it, so the response body and its type are built by hand to keep
 * the wire format aligned with the Python original.
 */

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function sortKeysDeep(value) {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (!isPlainObject(value)) return value;
  const sorted = {};
  for (const key of Object.keys(value).sort()) {
    sorted[key] = sortKeysDeep(value[key]);
  }
  return sorted;
}

/**
 * `json.dumps` defaults to `ensure_ascii=True`, so everything above U+007F
 * leaves as a `\uXXXX` escape where `JSON.stringify` emits it raw. Escaping per
 * UTF-16 code unit reproduces Python's surrogate pairs for astral characters
 * too, since Python escapes those as a pair as well.
 */
function escapeNonAscii(text) {
  return text.replace(
    /[\u0080-\uffff]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

export function dumps(value) {
  return `${escapeNonAscii(JSON.stringify(sortKeysDeep(value)))}\n`;
}

/** Writes `value` as a Flask-shaped JSON response and returns the raw body. */
export function jsonify(res, value, status = 200) {
  const body = dumps(value);
  res.status(status);
  res.setHeader("Content-Type", "application/json");
  // A string body makes `res.send` rewrite Content-Type to add "; charset=utf-8";
  // Flask sends the bare type. Express leaves a Buffer's type alone.
  res.send(Buffer.from(body, "utf-8"));
  return body;
}
