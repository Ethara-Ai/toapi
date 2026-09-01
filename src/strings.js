/**
 * Python's `str.strip` / `lstrip` / `rstrip` take a *set of characters*, not a
 * prefix, and default to whitespace. JS' `trim` family cannot express that, so
 * the three of them are reimplemented here and shared by the modules that port
 * code relying on the Python behaviour.
 */

const WHITESPACE = " \t\n\r\v\f";

export function lstrip(value, chars = WHITESPACE) {
  const set = new Set(chars);
  let start = 0;
  while (start < value.length && set.has(value[start])) start += 1;
  return value.slice(start);
}

export function rstrip(value, chars = WHITESPACE) {
  const set = new Set(chars);
  let end = value.length;
  while (end > 0 && set.has(value[end - 1])) end -= 1;
  return value.slice(0, end);
}

export function strip(value, chars = WHITESPACE) {
  return rstrip(lstrip(value, chars), chars);
}
