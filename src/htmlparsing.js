/**
 * Port of the `htmlparsing` package, backed by cheerio instead of lxml.
 *
 * Deviations from the Python original, all deliberate:
 *   - `Element.css` keeps the matched nodes in their original tree rather than
 *     re-serialising and re-parsing each one. lxml round-trips fine, but the
 *     HTML5 parsers used in JS drop context-sensitive fragments such as a bare
 *     `<tr>`, which would silently break every list Item on a table-based page.
 *   - `Element.xpath` throws: cheerio has no XPath engine, and nothing in
 *     toapi calls it.
 *   - `Element.attrs` is a plain object, so `attrs.href` works like the
 *     original `AttributeDict`. `Attr` still raises for a missing attribute.
 */

import * as cheerio from "cheerio";
import { findall, search as parseSearch } from "./parse.js";
import { strip } from "./strings.js";

export const __all__ = ["Element", "HTMLParsing", "HTML", "Text", "Attr", "Markdown", "Parse"];

/** Raised where Python would raise `IndexError` on `css(...)[0]`. */
export class IndexError extends Error {}

/** Raised where Python would raise `KeyError` on `attrs[name]`. */
export class KeyError extends Error {}

let turndown = null;
async function toMarkdown(html) {
  if (turndown === null) {
    const { default: TurndownService } = await import("turndown");
    turndown = new TurndownService();
  }
  return turndown.turndown(html);
}

/**
 * The original indexes the parse result with `[0]`, which on a `Result` means
 * the first *positional* field - `{}`, not `{name}` - and raises `IndexError`
 * when the template declared none. Reading `result.fixed[0]` in JS would hand
 * back `undefined` instead, so the bound is checked here.
 */
function firstFixed(result) {
  if (result === null) {
    throw new TypeError("the parse template did not match");
  }
  if (result.fixed.length === 0) {
    throw new IndexError("the parse template has no positional fields");
  }
  return result.fixed[0];
}

/**
 * `lxml.html.fromstring` returns the single wrapping element when the markup
 * has exactly one; otherwise it returns the container. Match that so `.attrs`
 * on a one-element fragment behaves like the original.
 */
function pickRoot($) {
  const children = $.root().children().toArray();
  return children.length === 1 ? children[0] : $.root()[0];
}

export class Element {
  /**
   * @param {string|import('cheerio').CheerioAPI} source markup, or a loaded
   *   cheerio instance when `node` is supplied.
   * @param {object|null} node the DOM node this Element wraps.
   */
  constructor(source, node = null) {
    if (typeof source === "string") {
      this.$ = cheerio.load(source, null, false);
      this.node = node ?? pickRoot(this.$);
      this._html = null;
    } else {
      this.$ = source;
      this.node = node;
      this._html = null;
    }
  }

  get tag() {
    return this.node?.name ?? "document";
  }

  toString() {
    return `<Element ${this.tag}>`;
  }

  get html() {
    if (this._html === null) {
      this._html = (this.node === this.$.root()[0] ? this.$.html() : this.$.html(this.node)) ?? "";
    }
    return this._html;
  }

  get markdown() {
    return toMarkdown(this.html);
  }

  get text() {
    return this.$(this.node).text();
  }

  get attrs() {
    return this.node?.attribs ?? {};
  }

  get links() {
    const out = new Set();
    for (const element of this.css("a")) {
      const href = element.attrs.href;
      if (href !== undefined && href !== null) out.add(href);
    }
    return out;
  }

  absoluteLinks(baseUrl) {
    const out = new Set();
    for (const link of this.links) {
      if (link.includes(":")) continue;
      out.add(`${strip(baseUrl, "/")}/${link.replace(/^\/+/, "")}`);
    }
    return out;
  }

  parse(template) {
    return firstFixed(parseSearch(template, this.html));
  }

  parseAll(template) {
    return Array.from(findall(template, this.html), firstFixed);
  }

  css(selector) {
    const scope = this.$(this.node);
    const matches = scope.find(selector).toArray();
    // lxml translates CSS to `descendant-or-self`, so the context node itself
    // can match; cheerio's `find` only walks descendants.
    if (this.node?.type === "tag" && scope.is(selector)) matches.unshift(this.node);
    return matches.map((node) => new Element(this.$, node));
  }

  xpath() {
    throw new Error(
      "Element.xpath is not available in the JS port: cheerio has no XPath engine. Use Element.css instead.",
    );
  }
}

export class Selector {
  constructor(selector) {
    this.selector = selector;
  }

  /** Returns the first match, raising like Python's `css(...)[0]` would. */
  first(element) {
    const [match] = element.css(this.selector);
    if (match === undefined) {
      throw new IndexError(`no element matched ${JSON.stringify(this.selector)}`);
    }
    return match;
  }

  parse() {
    throw new Error("Selector.parse must be implemented by a subclass");
  }
}

export class Text extends Selector {
  parse(element) {
    return this.first(element).text;
  }
}

export class Attr extends Selector {
  constructor(selector, attr) {
    super(selector);
    this.attr = attr;
  }

  parse(element) {
    const attrs = this.first(element).attrs;
    if (!Object.hasOwn(attrs, this.attr)) {
      throw new KeyError(
        `${JSON.stringify(this.selector)} has no attribute ${JSON.stringify(this.attr)}`,
      );
    }
    return attrs[this.attr];
  }
}

export class HTML extends Selector {
  parse(element) {
    return this.first(element).html;
  }
}

export class Markdown extends Selector {
  parse(element) {
    return this.first(element).markdown;
  }
}

export class Parse extends Selector {
  constructor(selector, template, many = false) {
    super(selector);
    this.template = template;
    this.many = many;
  }

  parse(element) {
    const match = this.first(element);
    return this.many ? match.parseAll(this.template) : match.parse(this.template);
  }
}

export class HTMLParsing {
  /** @param {string|Element} source */
  constructor(source) {
    this.element = source instanceof Element ? source : new Element(source);
    this._html = typeof source === "string" ? source : null;
  }

  get html() {
    return this._html ?? this.element.html;
  }

  detail(fields) {
    const result = {};
    for (const [field, selector] of Object.entries(fields)) {
      result[field] = selector.parse(this.element);
    }
    return result;
  }

  list(selector, fields) {
    return this.element.css(selector).map((element) => new HTMLParsing(element).detail(fields));
  }
}
