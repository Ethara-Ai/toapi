# Quickstart

Build a small API in front of Hacker News. By the end you'll have two routes,
a list of posts, and a cleaned `next_page` URL that loops back into your own
API.

## 1. Install

```bash
npm install toapi
```

Requires Node 18.17+.

## 2. Write `app.js`

```js
import { Api, Item } from "toapi";
import { Attr, Text } from "toapi/htmlparsing";

const BASE_URL = "http://127.0.0.1:5000";

const api = new Api();

class Post extends Item {
  static title = new Text(".titleline > a");
  static url = new Attr(".titleline > a", "href");
}

api.route("/posts?page={page}", "/news?p={page}")(Post);
api.route("/posts", "/news")(Post);
api.list(".athing")(Post);
api.site("https://news.ycombinator.com")(Post);

class Page extends Item {
  static next_page = new Attr(".morelink", "href");

  clean_next_page(value) {
    return api.convertString(
      `/${value}`,
      "/?p={page}",
      `${BASE_URL}/posts?page={page}`,
    );
  }
}

api.route("/posts?page={page}", "/news?p={page}")(Page);
api.route("/posts", "/news")(Page);
api.site("https://news.ycombinator.com")(Page);

api.run({ host: "127.0.0.1", port: 5000 });
```

## 3. Run

```bash
node app.js
```

Then open <http://127.0.0.1:5000/posts>:

```json
{
  "Post": [
    {"title": "Mathematicians Crack the Cursed Curve", "url": "https://..."},
    {"title": "Stuffing a Tesla Drivetrain into a 1981 Honda Accord", "url": "https://..."}
  ],
  "Page": {
    "next_page": "http://127.0.0.1:5000/posts?page=2"
  }
}
```

## What just happened?

- `api.site(...)` told the item which website to scrape from.
- `api.list(".athing")` said *this item repeats* — each `.athing` element on
  the page becomes one entry.
- `api.route(apiPath, sourcePath)` mapped the path your users hit to the
  path on the source site. `{page}` is a placeholder passed through both
  directions.
- `Text(...)` and `Attr(...)` are CSS selectors that pull a value out of each
  matched element.
- `clean_next_page(value)` runs after parsing and rewrites the source
  pagination link to point back at our own API.

Python applies decorators bottom-up. Since these are plain function calls in
JavaScript, the call order above is the order the decorators would have run
in — see [Api](topics/api.md).

That's the whole framework. See [Topics](topics/api.md) for the details.
