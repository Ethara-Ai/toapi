# Item

An `Item` is a data shape. You declare what fields you want and how to find
them in the HTML; `toapi` does the rest.

```js
import { Attr, Text } from "toapi/htmlparsing";
import { Item } from "toapi";

class Post extends Item {
  static title = new Text(".titleline > a");
  static url = new Attr(".titleline > a", "href");
}
```

Each `static` class field that is a *Selector* (`Text`, `Attr`, etc. from
`toapi/htmlparsing`) becomes a field. Everything else stays a regular property
or method.

Python collects those fields in `__init_subclass__`, which runs the moment the
class is created. JavaScript has no equivalent hook, so collection happens the
first time the class reaches `api.route`, `api.list`, `api.site` or
`Item.parse`. It runs once per class, and it moves the selectors off the class
just as the original does.

## List vs detail

By default an Item is a *detail* — it produces a single object from the page.

```json
{"title": "...", "url": "..."}
```

Applying `api.list(".something")` makes it a *list* — it produces one object
per element matched by the selector.

```json
[{"title": "...", "url": "..."}, {"title": "...", "url": "..."}]
```

## Cleaning fields

To transform a field's value before it's returned, define `clean_<fieldname>`
on the Item:

```js
class Page extends Item {
  static next_page = new Attr(".morelink", "href");

  clean_next_page(value) {
    return `/posts?${value.split("?", 2)[1]}`;
  }
}
```

Clean methods receive the parsed value and return the transformed one. They
run after parsing, before caching, on every entry of a list item. `this` is
the class, matching Python's `clean(cls, value)` call.

A `static clean_<fieldname>` works too; the instance method is preferred when
both are present.

## Multiple Items per page

Several Items can share the same route. Their results are merged into one
JSON response, keyed by class name:

```js
api.route("/posts", "/news")(Post);
api.list(".athing")(Post);

api.route("/posts", "/news")(Page);
```

```json
{
  "Post": [...],
  "Page": {"next_page": "..."}
}
```

The page is fetched once and reused across every Item on the route.
