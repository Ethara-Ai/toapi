# Installation

## Requirements

- Node 18.17 or newer
- npm (or pnpm, yarn, bun — any modern installer)

Check your Node version:

```bash
node --version
```

## Install from npm

```bash
npm install toapi
```

Or with pnpm:

```bash
pnpm add toapi
```

## Verify

```bash
node -e "import('toapi').then(m => console.log(m.__version__))"
```

## Upgrade

```bash
npm install toapi@latest
```

## Optional: headless browser fetching

Passing `browser` to `Api` fetches pages through headless Firefox instead of
plain HTTP, for sites that only render their content with JavaScript. It needs
an optional peer dependency and a geckodriver binary:

```bash
npm install selenium-webdriver
```

## Install from source

```bash
git clone https://github.com/elliotgao2/toapi.git
cd toapi
npm install
```

This drops you in a working development environment with all dependencies
and dev tools.
