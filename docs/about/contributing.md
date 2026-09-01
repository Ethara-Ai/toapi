# Contributing

Thanks for your interest in improving `toapi`! Bug reports, feature ideas,
documentation tweaks, and pull requests are all welcome.

## Reporting an issue

Open an issue on [GitHub](https://github.com/elliotgao2/toapi/issues) with:

- What you tried
- What you expected to happen
- What actually happened (including the full error and stack trace)
- Your Node version and `toapi` version

## Setting up a development environment

```bash
git clone https://github.com/elliotgao2/toapi.git
cd toapi
npm install
```

## Running the checks

```bash
npm test                    # tests
```

The suite is Node's built-in test runner; there is no separate runner to
install. CI runs it on Node 18, 20, 22, and 24.

## Submitting a pull request

1. Fork the repo and create a topic branch.
2. Make your change. Keep diffs focused — one concern per PR.
3. Add or update tests when the behavior changes.
4. Make sure `npm test` passes locally.
5. Open the PR with a short description of *what* changed and *why*.

For non-trivial changes, please open an issue first so we can discuss the
approach before you spend time on it.
