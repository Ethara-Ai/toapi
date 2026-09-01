# Selectors

`toapi` doesn't ship its own selectors — `toapi/htmlparsing` is a port of the
[`htmlparsing`](https://pypi.org/project/htmlparsing/) package the Python
version depends on. Import them directly:

```js
import { Attr, Text } from "toapi/htmlparsing";
```

## `new Text(css)`

Extracts the text content of the first element matching `css`.

```js
static title = new Text(".titleline > a");
```

## `new Attr(css, name)`

Extracts the value of the `name` attribute on the first element matching
`css`.

```js
static url = new Attr(".titleline > a", "href");
static image = new Attr("img.thumbnail", "src");
```

## Other selectors

- **`new HTML(css)`** — the markup of the first match, its own tag included.
- **`new Markdown(css)`** — the first match converted to Markdown.
- **`new Parse(css, template, many)`** — values read out of the markup with a
  `parse` template.

## Missing matches raise

A selector that matches nothing throws, and so does `Attr` when the element
exists but the attribute doesn't. The request handler turns that into a 500 —
the same failure the Python version produces from `IndexError` and `KeyError`.
This is deliberate: a typo'd selector fails loudly instead of quietly
returning null.

## Choosing selectors

Selectors are plain CSS, so anything that works in your browser's DevTools
works here. A few tips:

- **Inspect first.** Open the source page in DevTools and right-click → *Copy
  selector* to get a starting point.
- **Be specific.** Class names like `.title` are often reused; combine with
  parent selectors (`.story .title`) for stability.
- **Watch for SSR vs JS.** If the data only appears after JavaScript runs,
  CSS selectors won't see it — pass `browser` to `Api` to render with a real
  browser.

## Cleaning vs selecting

Selectors only *find* values. To transform them (URL rewriting, type casting,
normalizing whitespace), use a `clean_<field>` method on the Item — see
[Item](item.md).
