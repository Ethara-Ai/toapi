# Release Notes

## Upgrading

```bash
npm install toapi@latest
```

Or with pnpm:

```bash
pnpm add toapi@latest
```

## Changelog

### 2.2.4 — JavaScript

- Ported the library from Python to JavaScript (Node.js). Same routes, same
  selectors, same JSON.
- Flask became Express, `requests` became `fetch`, and lxml became cheerio.
- The three PyPI packages the Python version depended on and did not ship —
  `htmlparsing`, `parse` and `htmlfetcher` — are ported in-tree as
  `src/htmlparsing.js`, `src/parse.js` and `src/htmlfetcher.js`.
- Decorators became functions applied to the class; `Item` fields became
  `static` class fields. See [Item](../topics/item.md).
- `api.fetch` and `api.parseUrl` are now async.
- See the README for the full list of behavioural differences.

### 2.2.0 (2026-05-22)

- Switched packaging from Poetry to [uv](https://github.com/astral-sh/uv)
  (PEP 621 + hatchling).
- Raised the minimum Python version to 3.10.
- Replaced the abandoned `cchardet` dependency with `charset-normalizer`.
- Bumped Flask 2 → 3, plus `requests`, `click`, `colorama`, and `cssselect`
  to current majors.
- Replaced black + isort + flake8 + `pytest-pep8` with a single
  [ruff](https://github.com/astral-sh/ruff) toolchain.
- Replaced Travis CI with GitHub Actions on a 3.10 / 3.11 / 3.12 matrix.
- Replaced the `ItemType` metaclass with `__init_subclass__` — same
  behavior, half the code.
- `__version__` is now sourced from package metadata, fixing an import
  error in `toapi.cli`.

### 2.1.x

- Maintenance releases on the old Poetry / Python 3.8 stack.

### 1.0.0 (2017-12-26)

- Initial release.
