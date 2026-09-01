/**
 * Port of `examples/hackernews_page.py`.
 *
 * Two things differ from the Python file, both because the original could not
 * run as-is anywhere but its author's machine:
 *   - No `browser` argument. It pointed at a hardcoded geckodriver path, and
 *     Hacker News is server-rendered, so plain HTTP is enough.
 *   - `.storylink` is now `.titleline > a`, and the "More" link points at
 *     `?p=2` rather than `news?p=2`. HN changed both after the example was
 *     written, so the selectors and the source format follow the live markup.
 *
 * Flask's `request.host_url` has no Express equivalent - there is no ambient
 * request object - so the public base URL is a constant here.
 */

import { Api, Item } from "../src/index.js";
import { Attr, Text } from "../src/htmlparsing.js";

const HOST = process.env.HOST ?? "127.0.0.1";
const PORT = Number(process.env.PORT ?? 5000);
const BASE_URL = process.env.BASE_URL ?? `http://${HOST}:${PORT}`;

const api = new Api();

class Post extends Item {
  static url = new Attr(".titleline > a", "href");
  static title = new Text(".titleline > a");
}

// Decorators apply bottom-up in Python; the call order below is the same.
api.route("/posts", "/news?p=1")(Post);
api.route("/posts?page={page}", "/news?p={page}")(Post);
api.list(".athing")(Post);
api.site("https://news.ycombinator.com")(Post);

class Page extends Item {
  static next_page = new Attr(".morelink", "href");

  clean_next_page(value) {
    return api.convertString(`/${value}`, "/?p={page}", `${BASE_URL}/posts?page={page}`);
  }
}

api.route("/posts", "/news?p=1")(Page);
api.route("/posts?page={page}", "/news?p={page}")(Page);
api.site("https://news.ycombinator.com")(Page);

api.run({ host: HOST, port: PORT });
