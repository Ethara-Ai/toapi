/**
 * Port of `toapi.api`.
 *
 * Deviations from the Python original, all deliberate:
 *   - `fetch` and `parseUrl` are async because Node has no blocking HTTP call.
 *     The handler awaits them, so the observable behaviour is unchanged.
 *   - `run` takes an options object instead of `(host, port, **options)`;
 *     every call in the docs and examples already used keyword arguments.
 *   - Python's `exit()` raises `SystemExit`. There is no such thing in Node, so
 *     `run` throws the `SystemExit` exported below. Left uncaught it ends the
 *     process, same as the original, but a test can still assert on it.
 *   - Flask's `app.logger.setLevel(ERROR)` has no Express equivalent; Express
 *     has no logger of its own, so there is nothing to quieten.
 */

import chardet from "chardet";
import express from "express";
import iconv from "iconv-lite";

import { Fore } from "./colors.js";
import { HTMLFetcher } from "./htmlfetcher.js";
import { http } from "./http.js";
import { collectFields } from "./item.js";
import { jsonify } from "./jsonify.js";
import { logger } from "./log.js";
import { formatString, parse } from "./parse.js";
import { lstrip, strip } from "./strings.js";

/** Stand-in for Python's `SystemExit`, raised by `exit()`. */
export class SystemExit extends Error {
  constructor(code = 0) {
    super(`SystemExit: ${code}`);
    this.name = "SystemExit";
    this.code = code;
  }
}

/** Werkzeug hands `request.path` over already percent-decoded. */
function decodePath(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** `charset_normalizer.detect` + `bytes.decode`. */
function decodeBody(content) {
  const encoding = chardet.detect(content) || "utf-8";
  if (!iconv.encodingExists(encoding)) return content.toString("utf-8");
  return iconv.decode(content, encoding);
}

export class Api {
  /**
   * @param {string} site default base URL put in front of every Item's path.
   * @param {string|null} browser path to a geckodriver binary; when set, pages
   *   are fetched through a headless browser instead of plain HTTP.
   */
  constructor(site = "", browser = null) {
    this.app = express();
    this.browser = browser && new HTMLFetcher(browser);
    this._site = strip(site, "/");
    /** @type {Array<[string, string, typeof import('./item.js').Item]>} */
    this._routes = [];
    this._cache = new Map();
    this._storage = new Map();
    this.#initServer();
  }

  #initServer() {
    // `@self.app.route("/<path:path>")`: one or more segments, never bare "/".
    this.app.get("/*path", async (req, res) => {
      try {
        const startTime = performance.now();
        // `request.full_path` is always path + "?" + query, so the original
        // strips the "?" back off when there was no query string.
        const [rawPath, ...rest] = req.originalUrl.split("?");
        const fullPath = strip(`${decodePath(rawPath)}?${rest.join("?")}`, "?");
        const results = await this.parseUrl(fullPath);
        const endTime = performance.now();
        const timeUsage = endTime - startTime;
        // Flask keeps the body as a list of chunks on `Response.response`, and
        // the original logs `len(res.response)` - the chunk count, not the size.
        const response = [jsonify(res, results)];
        const url = `${req.protocol}://${req.get("host")}${req.originalUrl}`;
        logger.info(
          Fore.GREEN,
          "Received",
          `${url} ${response.length} 200 ${timeUsage.toFixed(2)}ms`,
        );
        return response;
      } catch (e) {
        logger.error("Serving", `${e}`);
        logger.error("Serving", e?.stack ?? `${e}`);
        return jsonify(res, { msg: "System Error", code: -1 }, 500);
      }
    });
  }

  /**
   * Starts the HTTP server and returns it. Unlike Flask's blocking `run`, this
   * returns as soon as the socket is listening; Node keeps the process alive.
   */
  run({ host = "127.0.0.1", port = 5000, callback, ...options } = {}) {
    try {
      logger.info(Fore.GREEN, "Serving", `http://${host}:${port}`);
      const server = this.app.listen({ host, port, ...options }, callback);
      // Binding failures (port in use, bad host) surface as an event here,
      // where the blocking Python call would have raised.
      server.on("error", (error) => {
        logger.error("Serving", `${error}`);
        logger.error("Serving", error?.stack ?? `${error}`);
        throw new SystemExit();
      });
      return server;
    } catch (e) {
      logger.error("Serving", `${e}`);
      logger.error("Serving", e?.stack ?? `${e}`);
      throw new SystemExit();
    }
  }

  absoluteUrl(baseUrl, url) {
    return `${baseUrl}/${lstrip(url, "/")}`;
  }

  /** Reads `sourceString` with `sourceFormat`, rewrites it as `targetFormat`. */
  convertString(sourceString, sourceFormat, targetFormat) {
    const parsedWords = parse(sourceFormat, sourceString);
    if (parsedWords !== null) {
      return formatString(targetFormat, parsedWords.named);
    }
    return null;
  }

  /** Resolves an API path to the merged JSON of every Item registered on it. */
  async parseUrl(fullPath) {
    const cached = this._cache.get(fullPath);
    if (cached !== undefined) {
      logger.info(Fore.YELLOW, "Cache", `Get<${fullPath}>`);
      return cached;
    }

    const results = {};
    for (const [sourceFormat, targetFormat, item] of this._routes) {
      const parsedPath = this.convertString(fullPath, sourceFormat, targetFormat);
      if (parsedPath !== null) {
        const fullUrl = this.absoluteUrl(item._site, parsedPath);
        const html = await this.fetch(fullUrl);
        const result = item.parse(html);
        const size = Array.isArray(result) ? result.length : Object.keys(result).length;
        logger.info(Fore.CYAN, "Parsed", `Item<${item.name}[${size}]>`);
        results[item.name] = result;
      }
    }

    this._cache.set(fullPath, results);
    logger.info(Fore.YELLOW, "Cache", `Set<${fullPath}>`);

    return results;
  }

  /** Downloads `url` once and memoises the HTML for the life of the process. */
  async fetch(url) {
    const stored = this._storage.get(url);
    if (stored !== undefined) {
      logger.info(Fore.BLUE, "Storage", `Get<${url}>`);
      return stored;
    }
    let html;
    if (this.browser !== null && this.browser !== undefined) {
      html = await this.browser.get(url);
    } else {
      const r = await http.get(url);
      html = decodeBody(r.content);
    }
    logger.info(Fore.GREEN, "Sent", `${url} ${html.length}`);
    this._storage.set(url, html);
    logger.info(Fore.BLUE, "Storage", `Set<${url}>`);
    return html;
  }

  /**
   * Maps an API path onto a source path. Stacks: call it once per route.
   * @returns {(item: typeof import('./item.js').Item) => typeof import('./item.js').Item}
   */
  route(sourceFormat, targetFormat) {
    return (item) => {
      collectFields(item);
      this._routes.push([sourceFormat, targetFormat, item]);
      logger.info(Fore.GREEN, "Register", `<${item.name}: ${sourceFormat} ${targetFormat}>`);

      return item;
    };
  }

  /** Marks the Item as a list: one entry per element matching `selector`. */
  list(selector) {
    return (item) => {
      collectFields(item);
      item._list = true;
      item._selector = selector;
      return item;
    };
  }

  /** Sets the source website for an Item, falling back to the Api's own. */
  site(site) {
    return (item) => {
      collectFields(item);
      item._site = site || this._site;
      item._site = strip(item._site, "/");
      return item;
    };
  }
}
