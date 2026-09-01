/**
 * Port of `tests/test_toapi.py`, one test per original.
 *
 * `patch("toapi.api.requests.get", ...)` becomes an assignment to `http.get`:
 * `src/http.js` exports a mutable object for exactly this reason.
 *
 * The 500 case is asserted directly instead of through a raised exception.
 * webtest's `TestApp` raises on any non-2xx status, which is what the Python
 * test observes; supertest hands the response back, so the test can check the
 * status and the error body the handler actually produced.
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import request from "supertest";

import { Api, Item, SystemExit } from "../src/index.js";
import { cli } from "../src/cli.js";
import { Attr, Text } from "../src/htmlparsing.js";
import { http } from "../src/http.js";

const SAMPLE_HTML = `
<html><body>
  <table>
    <tr class="athing">
      <td><span class="titleline"><a href="https://example.com/1">First story</a></span></td>
    </tr>
    <tr class="athing">
      <td><span class="titleline"><a href="https://example.com/2">Second story</a></span></td>
    </tr>
  </table>
  <a class="morelink" href="news?p=2">More</a>
</body></html>
`;

describe("toapi", () => {
  const realGet = http.get;

  beforeEach(() => {
    http.get = async () => ({ content: Buffer.from(SAMPLE_HTML, "utf-8") });
  });

  afterEach(() => {
    http.get = realGet;
  });

  it("parses each row of a list item", async () => {
    const api = new Api();

    class Post extends Item {
      static title = new Text(".titleline > a");
      static url = new Attr(".titleline > a", "href");
    }
    api.route("/posts", "/news")(Post);
    api.list(".athing")(Post);
    api.site("https://example.com")(Post);

    const body = (await request(api.app).get("/posts")).body;
    assert.deepEqual(body.Post, [
      { title: "First story", url: "https://example.com/1" },
      { title: "Second story", url: "https://example.com/2" },
    ]);
  });

  it("returns a single dict for a detail item", async () => {
    const api = new Api();

    class Page extends Item {
      static next_page = new Attr(".morelink", "href");
    }
    api.route("/page", "/news")(Page);
    api.site("https://example.com")(Page);

    const body = (await request(api.app).get("/page")).body;
    assert.deepEqual(body.Page, { next_page: "news?p=2" });
  });

  it("transforms a field through its clean method", async () => {
    const api = new Api();

    class Page extends Item {
      static next_page = new Attr(".morelink", "href");

      clean_next_page(value) {
        return `/wrapped/${value}`;
      }
    }
    api.route("/page", "/news")(Page);
    api.site("https://example.com")(Page);

    const body = (await request(api.app).get("/page")).body;
    assert.equal(body.Page.next_page, "/wrapped/news?p=2");
  });

  it("merges multiple items into one response", async () => {
    const api = new Api();

    class Post extends Item {
      static title = new Text(".titleline > a");
    }
    api.route("/feed", "/news")(Post);
    api.list(".athing")(Post);
    api.site("https://example.com")(Post);

    class Pager extends Item {
      static next_page = new Attr(".morelink", "href");
    }
    api.route("/feed", "/news")(Pager);
    api.site("https://example.com")(Pager);

    const body = (await request(api.app).get("/feed")).body;
    assert.equal(body.Post.length, 2);
    assert.deepEqual(body.Pager, { next_page: "news?p=2" });
  });

  it("returns 500 when parsing fails", async () => {
    const api = new Api();

    class Post extends Item {
      static missing = new Attr(".does-not-exist", "href");
    }
    api.route("/posts", "/news")(Post);
    api.list(".athing")(Post);
    api.site("https://example.com")(Post);

    const res = await request(api.app).get("/posts");
    assert.equal(res.status, 500);
    assert.deepEqual(res.body, { msg: "System Error", code: -1 });
  });

  it("exposes a callable cli", () => {
    assert.equal(typeof cli, "function");
  });

  it("exits when run gets an invalid port", () => {
    const api = new Api();
    assert.throws(() => api.run({ port: -1 }), SystemExit);
  });

  // The two below have no counterpart in the Python suite. Each pins a
  // divergence found by comparing the two implementations byte for byte at the
  // HTTP boundary, where the ported cases above - which assert on a decoded
  // body - cannot see it.
  it("sends the bare content type that Flask's jsonify sends", async () => {
    const api = new Api();

    class Page extends Item {
      static next_page = new Attr(".morelink", "href");
    }
    api.route("/page", "/news")(Page);
    api.site("https://example.com")(Page);

    const res = await request(api.app).get("/page");
    assert.equal(res.headers["content-type"], "application/json");
  });

  it("escapes non-ASCII the way json.dumps ensure_ascii does", async () => {
    http.get = async () => ({
      content: Buffer.from(
        '<html><body><a class="morelink" href="古詩—naïve">x</a></body></html>',
        "utf-8",
      ),
    });
    const api = new Api();

    class Page extends Item {
      static next_page = new Attr(".morelink", "href");
    }
    api.route("/page", "/news")(Page);
    api.site("https://example.com")(Page);

    const res = await request(api.app).get("/page");
    assert.equal(res.text, '{"Page":{"next_page":"\\u53e4\\u8a69\\u2014na\\u00efve"}}\n');
  });
});
