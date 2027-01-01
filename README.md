# PromptCheck

**Catch prompt regressions before your users do.**

[![CI](https://github.com/aditya3380-a11y/PromptCheck/actions/workflows/ci.yml/badge.svg)](https://github.com/aditya3380-a11y/PromptCheck/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

PromptCheck runs two versions of a prompt against the same test cases and shows exactly which cases passed before and fail now.

**[Live app](https://promptcheckk.netlify.app/)** · demo mode needs no account

![PromptCheck landing page](docs/landing.png)

## Features

- Side-by-side comparison of a baseline and a candidate prompt
- Three checks: contains text, maximum words and valid JSON
- A "What broke?" list giving the reason for each regression
- Test suites with CSV import and export
- Sign-in and cloud sync through Supabase
- Live runs with Google Gemini (up to 10 cases per run)

![Comparison results in demo mode](docs/results.png)

## Architecture

```mermaid
flowchart LR
  B[React app] -->|auth and sync| S[(Supabase)]
  B -->|bearer token| F[Netlify function]
  F -->|verify session, count quota| S
  F -->|prompt and test cases| G[Gemini API]
```

Stack: React 19, TypeScript, Vite, Netlify Functions, Supabase (Auth, Postgres, row-level security).

## Quick start

Needs Node.js 22.

```sh
git clone https://github.com/aditya3380-a11y/PromptCheck.git
cd PromptCheck
npm ci
npm run dev
```

Demo mode works without any keys. For sign-in and live runs, see [setup and deployment](docs/SETUP.md).

## Tests

```sh
npm test
npm run build
```

## Security

Gemini and Supabase secret keys stay on the server. Live runs require a verified session and are limited per account and site-wide. See [SECURITY.md](SECURITY.md) for the model and its known limits.

Live runs send your prompts and test inputs to Google Gemini, so don't enter private data.

## License

[MIT](LICENSE) © 2027 Aditya Pandey
