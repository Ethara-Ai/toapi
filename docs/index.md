# toapi

> Turn any website into a JSON API — declaratively.

`toapi` lets you point at a web page, declare the fields you want with CSS
selectors, and get a clean JSON API back. No crawler to babysit, no database
to maintain — pages are fetched and parsed on demand, with built-in caching.

## A 10-line example

```js
import { Api, Item } from "toapi";
import { Attr, Text } from "toapi/htmlparsing";

const api = new Api();

class Post extends Item {
  static title = new Text(".titleline > a");
  static url = new Attr(".titleline > a", "href");
}

api.route("/posts", "/news")(Post);
api.list(".athing")(Post);
api.site("https://news.ycombinator.com")(Post);

api.run({ host: "127.0.0.1", port: 5000 });
```

Visit `http://127.0.0.1:5000/posts` and you get a JSON list of every story
on the front page.

## How it works

1. **Route** — `api.route("/posts", "/news")` maps your API path to a source
   URL.
2. **Fetch** — pages are fetched with `fetch` (or a headless browser if you
   pass `browser`) and cached in memory.
3. **Parse** — each `Item` extracts fields with CSS selectors via
   `toapi/htmlparsing`.
4. **Serve** — Express returns the result as JSON; subsequent calls hit the
   cache.

## Next steps

- [Quickstart](quickstart.md) — a complete walk-through with two routes and a
  clean method.
- [Api](topics/api.md) — the `Api` class and its decorator functions.
- [Item](topics/item.md) — how to declare data shapes.
- [Selectors](topics/selector.md) — picking values out of HTML.
