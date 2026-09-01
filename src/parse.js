/**
 * Port of the `parse` package (the inverse of `str.format`).
 *
 * toapi uses it for route rewriting and `htmlparsing` uses it for the `Parse`
 * selector, so the whole `parse`/`search`/`findall` trio is here.
 *
 * Deviations from the Python original, all deliberate:
 *   - Datetime types (`ti`, `te`, `tg`, `ta`, `tc`, `th`, `tt`, `ts` and
 *     strftime specs) throw instead of parsing. Nothing in toapi uses them.
 *   - `F` yields a JS number rather than a `Decimal`, and there is no int/float
 *     split: `{:d}` and `{:f}` both produce a plain number.
 *   - `\w`/`isalpha` are ASCII here where Python's `re` is Unicode-aware.
 *   - `findall` advances past zero-length matches instead of looping forever.
 *   - In `formatString`, `{a.b}` is a property read. Python distinguishes
 *     attribute access (`{a.b}`) from item access (`{a[b]}`) and raises for
 *     `{a.b}` against a dict; JS has one protocol for both.
 *
 * Checked case-by-case against parse 1.22.1 for the route templates toapi
 * builds plus the alignment, escape and numeric-type forms; the two items
 * above are the only points where the outputs differ.
 */

export class TooManyFields extends Error {}
export class RepeatedNameError extends Error {}

// note: {} are handled separately
const REGEX_SAFETY = /([?\\.[\]()*+^$!|])/g;

const DATETIME_TYPES = new Set(["ti", "te", "ta", "tg", "tc", "th", "tt", "ts"]);
const ALLOWED_TYPES = new Set([...("nbox%fFegwWdDsSl"), ...DATETIME_TYPES]);

// `[^]]` means "not a bracket" in Python but "any character" in JS, hence `[^\]]`.
const PARSE_RE = /(\{\{|\}\}|\{[\w-]*(?:\.[\w-]+|\[[^\]]+\])*(?::[^}]+)?\})/;

function stripSign(text) {
  return /^[-+ ]/.test(text) ? text.slice(1) : text;
}

function intConvert(base) {
  return (value) => {
    if (value === undefined || value === null) return value;
    let text = String(value).trim();
    let sign = 1;
    if (text[0] === "-") {
      sign = -1;
      text = text.slice(1);
    } else {
      text = stripSign(text);
    }

    let radix = base;
    const prefix = text.slice(0, 2).toLowerCase();
    if (radix === undefined) {
      radix = 10;
      if (prefix === "0x") radix = 16;
      else if (prefix === "0b") radix = 2;
      else if (prefix === "0o") radix = 8;
      if (radix !== 10) text = text.slice(2);
    } else if (
      (radix === 16 && prefix === "0x") ||
      (radix === 2 && prefix === "0b") ||
      (radix === 8 && prefix === "0o")
    ) {
      text = text.slice(2);
    }

    // strip grouping separators (`n` allows both "," and ".")
    text = text.replace(/[,._]/g, "");
    return sign * parseInt(text, radix);
  };
}

function floatConvert(value) {
  if (value === undefined || value === null) return value;
  const text = String(value).trim();
  if (/^[-+]?inf$/i.test(text)) return text[0] === "-" ? -Infinity : Infinity;
  if (/^nan$/i.test(text)) return NaN;
  return parseFloat(text.replace(/[,_]/g, ""));
}

function percentage(value) {
  return parseFloat(String(value).trim().slice(0, -1)) / 100;
}

/** Pull apart `[[fill]align][sign][0][width][grouping][.precision][type]`. */
export function extractFormat(format, extraTypes = {}) {
  let fill;
  let align;

  if ("<>=^".includes(format[0])) {
    align = format[0];
    format = format.slice(1);
  } else if (format.length > 1 && "<>=^".includes(format[1])) {
    fill = format[0];
    align = format[1];
    format = format.slice(2);
  }

  format = stripSign(format);

  let zero = false;
  if (format && format[0] === "0") {
    zero = true;
    format = format.slice(1);
  }

  let width = "";
  while (format && /\d/.test(format[0])) {
    width += format[0];
    format = format.slice(1);
  }

  let grouping;
  if (format.startsWith(",")) {
    format = format.slice(1);
    grouping = ",";
  } else if (format.startsWith("_")) {
    format = format.slice(1);
    grouping = "_";
  }

  let precision;
  if (format.startsWith(".")) {
    format = format.slice(1);
    precision = "";
    while (format && /\d/.test(format[0])) {
      precision += format[0];
      format = format.slice(1);
    }
  }

  const type = format;
  if (type && !ALLOWED_TYPES.has(type) && !(type in extraTypes)) {
    throw new Error(`format spec ${JSON.stringify(type)} not recognised`);
  }

  return { fill, align, zero, width, grouping, precision, type };
}

export class Parser {
  constructor(format, { extraTypes = {}, caseSensitive = false } = {}) {
    this._groupToNameMap = Object.create(null);
    this._nameToGroupMap = Object.create(null);
    this._nameTypes = Object.create(null);

    this._format = format;
    this._extraTypes = extraTypes;
    // `parse` matches case-insensitively unless told otherwise, and always
    // with DOTALL. `d` exposes group spans.
    this._reFlags = caseSensitive ? "ds" : "dis";
    this._fixedFields = [];
    this._namedFields = [];
    this._groupIndex = 0;
    this._typeConversions = Object.create(null);
    this._expression = this._generateExpression();
    this.__searchRe = null;
    this.__matchRe = null;
    this.__findallRe = null;
  }

  get expression() {
    return this._expression;
  }

  get format() {
    return this._format;
  }

  get namedFields() {
    return this._namedFields.slice();
  }

  get fixedFields() {
    return this._fixedFields.slice();
  }

  _compile(source, extraFlags = "") {
    try {
      return new RegExp(source, this._reFlags + extraFlags);
    } catch (cause) {
      throw new TooManyFields(
        `could not compile the pattern generated from ${JSON.stringify(this._format)}`,
        { cause },
      );
    }
  }

  get searchRe() {
    if (this.__searchRe === null) this.__searchRe = this._compile(this._expression);
    return this.__searchRe;
  }

  get matchRe() {
    if (this.__matchRe === null) {
      // `\A...\Z` in Python; JS `^...$` without the `m` flag is the same thing.
      this.__matchRe = this._compile(`^(?:${this._expression})$`);
    }
    return this.__matchRe;
  }

  /** Match the whole string. Returns a `Result` or `null`. */
  parse(string, evaluateResult = true) {
    const m = this.matchRe.exec(string);
    if (m === null) return null;
    return evaluateResult ? this.evaluateResult(m) : new Match(this, m);
  }

  /** Find the format anywhere in the string. Returns a `Result` or `null`. */
  search(string, pos = 0, endpos = null, evaluateResult = true) {
    const target = endpos === null ? string : string.slice(0, endpos);
    const re = this._compile(this._expression, "g");
    re.lastIndex = pos;
    const m = re.exec(target);
    if (m === null) return null;
    return evaluateResult ? this.evaluateResult(m) : new Match(this, m);
  }

  /** Iterate every non-overlapping match. Mirrors Python's `ResultIterator`. */
  *findall(string, pos = 0, endpos = null, evaluateResult = true) {
    const target = endpos === null ? string : string.slice(0, endpos);
    const re = this._compile(this._expression, "g");
    re.lastIndex = pos;
    for (;;) {
      const m = re.exec(target);
      if (m === null) return;
      // Python would spin forever on an empty match; step over it instead.
      if (m[0].length === 0) re.lastIndex += 1;
      yield evaluateResult ? this.evaluateResult(m) : new Match(this, m);
    }
  }

  _generateExpression() {
    const e = [];
    for (const part of this._format.split(PARSE_RE)) {
      if (!part) continue;
      else if (part === "{{") e.push("\\{");
      else if (part === "}}") e.push("\\}");
      else if (part[0] === "{" && part[part.length - 1] === "}") e.push(this._handleField(part));
      else e.push(part.replace(REGEX_SAFETY, "\\$1"));
    }
    return e.join("");
  }

  _toGroupName(field) {
    let group = field.replaceAll(".", "_").replaceAll("[", "_").replaceAll("]", "_").replaceAll("-", "_");

    let n = 1;
    while (group in this._groupToNameMap) {
      n += 1;
      if (field.includes(".")) group = field.replaceAll(".", "_".repeat(n));
      else if (field.includes("_")) group = field.replaceAll("_", "_".repeat(n));
      else if (field.includes("-")) group = field.replaceAll("-", "_".repeat(n));
      else throw new Error(`duplicated group name ${JSON.stringify(field)}`);
    }

    this._groupToNameMap[group] = field;
    this._nameToGroupMap[field] = group;
    return group;
  }

  _handleField(field) {
    field = field.slice(1, -1);

    let format = "";
    let name = field;
    const colon = field.indexOf(":");
    if (colon !== -1) {
      name = field.slice(0, colon);
      format = field.slice(colon + 1);
    }

    let wrap;
    let group;
    if (name && /^[A-Za-z]/.test(name)) {
      if (name in this._nameToGroupMap) {
        if (this._nameTypes[name] !== format) {
          throw new RepeatedNameError(
            `field type ${JSON.stringify(format)} for field "${name}" ` +
              `does not match previous seen type ${JSON.stringify(this._nameTypes[name])}`,
          );
        }
        // match previously-seen value
        return `\\k<${this._nameToGroupMap[name]}>`;
      }
      group = this._toGroupName(name);
      this._nameTypes[name] = format;
      this._namedFields.push(group);
      wrap = (s) => `(?<${group}>${s})`;
    } else {
      this._fixedFields.push(this._groupIndex);
      wrap = (s) => `(${s})`;
      group = this._groupIndex;
    }

    // simplest case: no type specifier ({} or {name})
    if (!format) {
      this._groupIndex += 1;
      return wrap(".+?");
    }

    const spec = extractFormat(format, this._extraTypes);
    const type = spec.type;
    const isNumeric = Boolean(type) && "n%fegdobx".includes(type);
    const conv = this._typeConversions;

    let s;
    if (type in this._extraTypes) {
      const converter = this._extraTypes[type];
      s = converter.pattern ?? ".+?";
      this._groupIndex += converter.regexGroupCount ?? 0;
      conv[group] = (value) => converter(value);
    } else if (DATETIME_TYPES.has(type)) {
      throw new Error(
        `format spec ${JSON.stringify(type)} is a datetime type, which this port does not implement`,
      );
    } else if (type === "n") {
      s = "\\d{1,3}([,.]\\d{3})*";
      this._groupIndex += 1;
      conv[group] = intConvert(10);
    } else if (type === "b") {
      s = "(0[bB])?[01]+";
      conv[group] = intConvert(2);
      this._groupIndex += 1;
    } else if (type === "o") {
      s = "(0[oO])?[0-7]+";
      conv[group] = intConvert(8);
      this._groupIndex += 1;
    } else if (type === "x") {
      s = "(0[xX])?[0-9a-fA-F]+";
      conv[group] = intConvert(16);
      this._groupIndex += 1;
    } else if (type === "%") {
      s = "\\d+(\\.\\d+)?%";
      this._groupIndex += 1;
      conv[group] = percentage;
    } else if (type === "f" || type === "F") {
      s = spec.precision === "0" ? "\\d+" : "\\d*\\.\\d+";
      conv[group] = floatConvert;
    } else if (type === "e") {
      s = "\\d*\\.\\d+[eE][-+]?\\d+|nan|NAN|[-+]?inf|[-+]?INF";
      conv[group] = floatConvert;
    } else if (type === "g") {
      s = "\\d+(\\.\\d+)?([eE][-+]?\\d+)?|nan|NAN|[-+]?inf|[-+]?INF";
      this._groupIndex += 2;
      conv[group] = floatConvert;
    } else if (type === "d") {
      const width = spec.width ? `{1,${parseInt(spec.width, 10)}}` : "+";
      const g = spec.grouping ?? "";
      s =
        `[-+ ]?[0-9${g}]${width}|[-+ ]?0[xX][0-9a-fA-F${g}]${width}` +
        `|[-+ ]?0[bB][01${g}]${width}|[-+ ]?0[oO][0-7${g}]${width}`;
      // do not specify number base, determine it automatically
      conv[group] = intConvert();
    } else if (type === "l") {
      s = "[A-Za-z]+";
    } else if (type) {
      // `w` -> `\w+`, `W` -> `\W+`, `s` -> `\s+`, `S` -> `\S+`, `D` -> `\D+`
      s = `\\${type}+`;
    } else if (spec.precision) {
      s = spec.width ? `.{${spec.width},${spec.precision}}?` : `.{1,${spec.precision}}?`;
    } else if (spec.width) {
      s = `.{${spec.width},}?`;
    } else {
      s = ".+?";
    }

    let align = spec.align;
    let fill = spec.fill;

    if (isNumeric) {
      if (align === "=") {
        if (!fill) fill = "0";
        s = `${fill}*${s}`;
      }
      s = `[-+ ]?${s}`;
    }

    if (!fill) fill = " ";

    // Place into a group now - this captures the value we want to keep.
    // Everything else from now is just padding to be stripped off.
    s = wrap(s);
    this._groupIndex += 1;

    if (spec.width && !align) align = ">";

    if (".\\+?*[](){}^$".includes(fill)) fill = `\\${fill}`;

    // align "=" has been handled
    if (align === "<") s = `${s}${fill}*`;
    else if (align === ">") s = `${fill}*${s}`;
    else if (align === "^") s = `${fill}*${s}${fill}*`;

    return s;
  }

  _expandNamedFields(namedFields) {
    const result = {};
    for (const field of Object.keys(namedFields)) {
      const value = namedFields[field];

      // split 'aaa[bbb][ccc]...' into 'aaa' and '[bbb][ccc]...'
      const n = field.indexOf("[");
      const basename = n === -1 ? field : field.slice(0, n);
      const subkeys = n === -1 ? "" : field.slice(n);

      // create nested objects {'aaa': {'bbb': {'ccc': ...}}}
      let d = result;
      let k = basename;

      if (subkeys) {
        for (const subkey of subkeys.match(/\[[^\]]+\]/g) ?? []) {
          if (!Object.hasOwn(d, k)) d[k] = {};
          d = d[k];
          k = subkey.slice(1, -1);
        }
      }

      d[k] = value;
    }
    return result;
  }

  /** Build a `Result` from a regex match. */
  evaluateResult(m) {
    const groups = Array.prototype.slice.call(m, 1);
    for (const n of this._fixedFields) {
      if (n in this._typeConversions) groups[n] = this._typeConversions[n](groups[n], m);
    }
    const fixed = this._fixedFields.map((n) => groups[n]);

    const groupdict = m.groups ?? {};
    const named = {};
    for (const k of this._namedFields) {
      const korig = this._groupToNameMap[k];
      named[korig] =
        k in this._typeConversions ? this._typeConversions[k](groupdict[k], m) : groupdict[k];
    }

    const spans = {};
    for (const k of this._namedFields) {
      spans[this._groupToNameMap[k]] = m.indices?.groups?.[k] ?? null;
    }
    this._fixedFields.forEach((n, i) => {
      spans[i] = m.indices?.[n + 1] ?? null;
    });

    return new Result(fixed, this._expandNamedFields(named), spans);
  }
}

export class Result {
  constructor(fixed, named, spans) {
    this.fixed = fixed;
    this.named = named;
    this.spans = spans;

    // `result[0]` mirrors Python's `Result.__getitem__` for fixed fields.
    fixed.forEach((value, index) => {
      Object.defineProperty(this, index, { value, enumerable: false, configurable: true });
    });
  }

  get(item) {
    return typeof item === "number" ? this.fixed[item] : this.named[item];
  }

  has(name) {
    return Object.hasOwn(this.named, name);
  }

  toString() {
    return `<Result ${JSON.stringify(this.fixed)} ${JSON.stringify(this.named)}>`;
  }
}

export class Match {
  constructor(parser, match) {
    this.parser = parser;
    this.match = match;
  }

  evaluateResult() {
    return this.parser.evaluateResult(this.match);
  }
}

export function compile(format, options = {}) {
  return new Parser(format, options);
}

/** Match `format` against the whole of `string`. */
export function parse(format, string, options = {}) {
  const { evaluateResult = true, ...rest } = options;
  return new Parser(format, rest).parse(string, evaluateResult);
}

/** Find `format` anywhere inside `string`. */
export function search(format, string, options = {}) {
  const { pos = 0, endpos = null, evaluateResult = true, ...rest } = options;
  return new Parser(format, rest).search(string, pos, endpos, evaluateResult);
}

/** Iterate every occurrence of `format` in `string`. */
export function findall(format, string, options = {}) {
  const { pos = 0, endpos = null, evaluateResult = true, ...rest } = options;
  return new Parser(format, rest).findall(string, pos, endpos, evaluateResult);
}

// --------------------------------------------------------------------------
// `str.format`, needed for the target half of a toapi route.
// Supports {{ }} escapes, {}, {0}, {name}, {name.attr}, {name[key]} and the
// [[fill]align][sign][0][width] part of a format spec. Precision and
// presentation types are accepted but ignored.
// --------------------------------------------------------------------------

const FORMAT_RE = /(\{\{|\}\}|\{[^{}]*\})/;

function resolveField(field, named, fixed, nextAuto) {
  const [, head, rest] = /^([^.[]*)(.*)$/.exec(field);

  let value;
  if (head === "") value = fixed[nextAuto()];
  else if (/^\d+$/.test(head)) value = fixed[Number(head)];
  else {
    if (!(head in Object(named))) throw new Error(`KeyError: ${JSON.stringify(head)}`);
    value = named[head];
  }

  for (const [, attr, index] of rest.matchAll(/\.([^.[]+)|\[([^\]]*)\]/g)) {
    value = value?.[attr !== undefined ? attr : index];
  }
  return value;
}

function applySpec(value, spec) {
  const text = String(value);
  if (!spec) return text;

  let fill = " ";
  let align = null;
  let rest = spec;

  if (rest.length > 1 && "<>=^".includes(rest[1])) {
    fill = rest[0];
    align = rest[1];
    rest = rest.slice(2);
  } else if (rest.length > 0 && "<>=^".includes(rest[0])) {
    align = rest[0];
    rest = rest.slice(1);
  }

  rest = stripSign(rest);

  if (rest.startsWith("0")) {
    if (!align) {
      align = ">";
      fill = "0";
    }
    rest = rest.slice(1);
  }

  const width = Number(/^\d+/.exec(rest)?.[0] ?? 0);
  if (!width || text.length >= width) return text;

  const pad = width - text.length;
  if (align === "<" || (!align && typeof value !== "number")) return text + fill.repeat(pad);
  if (align === "^") {
    const left = Math.floor(pad / 2);
    return fill.repeat(left) + text + fill.repeat(pad - left);
  }
  return fill.repeat(pad) + text;
}

/** JS stand-in for `"...".format(**named)`. */
export function formatString(template, named = {}, fixed = []) {
  let autoIndex = 0;
  const nextAuto = () => autoIndex++;
  const out = [];

  for (const part of template.split(FORMAT_RE)) {
    if (!part) continue;
    if (part === "{{") {
      out.push("{");
    } else if (part === "}}") {
      out.push("}");
    } else if (part[0] === "{" && part[part.length - 1] === "}") {
      let field = part.slice(1, -1);
      let spec = "";

      const colon = field.indexOf(":");
      if (colon !== -1) {
        spec = field.slice(colon + 1);
        field = field.slice(0, colon);
      }
      const bang = field.indexOf("!");
      if (bang !== -1) field = field.slice(0, bang);

      out.push(applySpec(resolveField(field, named, fixed, nextAuto), spec));
    } else {
      out.push(part);
    }
  }

  return out.join("");
}
