# Toapi

> Every web site provides APIs.

A JavaScript port of [toapi](https://github.com/gaojiuli/toapi). Point it at a
web page, declare the fields you want with CSS selectors, and get JSON back
over HTTP.

## Install

```bash
npm install toapi
```

Node 18.17 or newer. Fetching through a headless browser additionally needs
`npm install selenium-webdriver` and a geckodriver binary.

## Quickstart

```js
import { Api, Item } from "toapi";
import { Attr, Text } from "toapi/htmlparsing";

const api = new Api();

class Post extends Item {
  static title = new Text(".titleline > a");
  static url = new Attr(".titleline > a", "href");
}

api.route("/posts", "/news?p=1")(Post);
api.list(".athing")(Post);
api.site("https://news.ycombinator.com")(Post);

api.run({ host: "127.0.0.1", port: 5000 });
```

```bash
curl http://127.0.0.1:5000/posts
```

```json
{"Post": [{"title": "...", "url": "..."}, ...]}
```

## Decorators become function calls

Python stacks decorators on the class; JS has no equivalent for classes, so
each one is a function you apply to the class. These two are the same program:

```python
@api.site("https://news.ycombinator.com")
@api.list(".athing")
@api.route("/posts", "/news?p=1")
class Post(Item):
    title = Text(".titleline > a")
```

```js
class Post extends Item {
  static title = new Text(".titleline > a");
}

api.route("/posts", "/news?p=1")(Post);
api.list(".athing")(Post);
api.site("https://news.ycombinator.com")(Post);
```

Python applies decorators bottom-up, so the call order above matches the
example above it. Order only matters between two `route` calls, which decide
the order Items are tried in.

Each returns the class, so they also compose directly:

```js
api.site("https://news.ycombinator.com")(api.list(".athing")(api.route("/posts", "/news?p=1")(Post)));
```

## Item

Fields are `static` properties holding a selector. Anything that is not a
selector stays an ordinary property or method.

```js
import { Attr, Text } from "toapi/htmlparsing";

class Post extends Item {
  static title = new Text(".titleline > a");
  static url = new Attr(".titleline > a", "href");
}
```

Without `api.list(...)` an Item is a *detail*: one object per page. With it,
one object per element matching the selector.

To transform a value, add a `clean_<field>` method. It receives the parsed
value and returns the replacement, and runs on every entry of a list item:

```js
class Page extends Item {
  static next_page = new Attr(".morelink", "href");

  clean_next_page(value) {
    return `/posts?${value.split("?", 2)[1]}`;
  }
}
```

Several Items can share a route; their results merge into one response, keyed
by class name.

## Selectors

`toapi/htmlparsing` is a port of the `htmlparsing` package and exports
`Text`, `Attr`, `HTML`, `Markdown` and `Parse`. Selectors are plain CSS.

| Selector | Result |
| --- | --- |
| `new Text(css)` | text content of the first match |
| `new Attr(css, name)` | the `name` attribute of the first match |
| `new HTML(css)` | markup of the first match, its own tag included |
| `new Markdown(css)` | first match converted to Markdown |
| `new Parse(css, template, many)` | values read out of the markup with a `parse` template |

A selector that matches nothing throws, which surfaces as a 500 from the
handler — the same failure the Python version produces.

## Api

```js
new Api(site = "", browser = null)
```

- **`site`** — default base URL placed in front of every Item's source path.
- **`browser`** — path to a geckodriver binary. Pages are then fetched through
  headless Firefox instead of plain HTTP, for sites that need JavaScript.

| Method | Purpose |
| --- | --- |
| `api.route(apiPath, sourcePath)` | maps a path on your API to one on the source site; `{name}` placeholders pass through both ways |
| `api.list(selector)` | one result entry per element matching `selector` |
| `api.site(url)` | source website for the Item |
| `api.run(options)` | starts the server, returns it |
| `api.fetch(url)` | fetches and caches a page, returns HTML |
| `api.parseUrl(apiPath)` | resolves an API path to its merged result |
| `api.convertString(str, from, to)` | rewrites a path from one template to another |

`api.app` is a plain Express app, so it can be mounted or wrapped like any
other.

## Caching

Two in-memory caches fill automatically and live for the lifetime of the
process:

- `api._storage` — raw HTML, keyed by source URL.
- `api._cache` — parsed results, keyed by API path.

## CLI

```bash
npx toapi --help
```

## Differences from the Python original

| | Python | JavaScript |
| --- | --- | --- |
| Server | Flask | Express |
| HTML parsing | lxml + cssselect | cheerio |
| Decorators | `@api.route(...)` | `api.route(...)(Item)` |
| Item fields | class attributes | `static` class fields |
| `api.run` | `run(host, port, **options)` | `run({ host, port, ...options })`, returns the server |
| `api.fetch` / `api.parseUrl` | blocking | `async` |
| Failure in `run` | raises `SystemExit` | throws the exported `SystemExit` |
| `Element.xpath` | supported | throws; cheerio has no XPath engine |
| 404 body for `/` | Werkzeug's error page | Express' error page |

Per-module notes on the smaller deviations are at the top of each file in
`src/`.

The last row is the one behavioural difference that could not be removed. The
catch-all route does not match `/` in either implementation, so the response
comes from the framework rather than from `toapi`, and both return 404 with
their own error page. Everything `toapi` itself emits — status, content type,
and body bytes, including how non-ASCII is escaped and how keys are ordered —
was compared against the Python original request by request and agrees exactly.

## License

MIT
