# Api

`Api` is the entry point. It owns the Express app, the cache, and the registry
of routes.

```js
import { Api } from "toapi";

const api = new Api();
```

## Constructor

```js
new Api(site = "", browser = null)
```

- **`site`** — a default base URL prefix appended in front of every Item's
  source path. Most users leave this blank and put the site on the Item with
  `api.site(...)`.
- **`browser`** — path to a headless-browser driver (e.g. `geckodriver`).
  When set, pages are fetched through the browser instead of plain HTTP.
  Useful for JavaScript-heavy sites.

## Decorator functions

In Python these are decorators stacked on an `Item` class. JavaScript has no
class decorators, so each one is a function you apply to the class. They
declare *what* to scrape, *where* it lives, and *which URLs* expose it.

Python applies a decorator stack bottom-up, so a stack reads as a sequence of
calls in the same bottom-to-top order:

```js
// @api.site(...)      -> applied last
// @api.list(...)
// @api.route(...)     -> applied first
api.route("/posts", "/news")(Post);
api.list(".athing")(Post);
api.site("https://news.ycombinator.com")(Post);
```

Each returns the class, so they also compose directly:

```js
api.site("https://news.ycombinator.com")(api.list(".athing")(api.route("/posts", "/news")(Post)));
```

### `api.site(url)`

Sets the source website for an Item.

```js
api.site("https://news.ycombinator.com")(Post);
```

### `api.list(selector)`

Marks the Item as a *list item* — the parser will return one entry per
element matched by `selector` on the source page.

```js
api.list(".athing")(Post);
```

Without `api.list`, the Item is a *detail item* — it parses a single record
from the page.

### `api.route(apiPath, sourcePath)`

Maps a path on your API to a path on the source site. Placeholders like
`{page}` are passed through both directions.

```js
api.route("/posts?page={page}", "/news?p={page}")(Post);
api.route("/posts", "/news")(Post);
```

`api.route` may be applied more than once to the same Item. The order decides
the order the routes are tried in.

## `api.run(options)`

Starts the HTTP server and returns it.

```js
api.run({ host: "0.0.0.0", port: 5000 });
```

Unlike Flask's blocking `run`, this returns as soon as the socket is
listening; Node keeps the process alive. Options other than `host`, `port` and
`callback` are passed through to `server.listen`.

For production, mount `api.app` (a plain Express app) under whatever you
already use.

## Asynchrony

Node has no blocking HTTP call, so `api.fetch(url)` and `api.parseUrl(path)`
return promises. The request handler awaits them, so nothing changes for
callers of the HTTP API.

## Caching

Two in-memory caches are populated automatically:

- **Page cache** (`api._storage`) — keyed by source URL, stores raw HTML.
- **Result cache** (`api._cache`) — keyed by API path, stores parsed JSON.

Both live for the lifetime of the process. Restart to clear.
