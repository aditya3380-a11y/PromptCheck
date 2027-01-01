<div align="center">

# PromptCheck

**Catch prompt regressions before your users do.**

[![CI](https://github.com/aditya3380-a11y/PromptCheck/actions/workflows/ci.yml/badge.svg)](https://github.com/aditya3380-a11y/PromptCheck/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![React 19](https://img.shields.io/badge/React-19-149eca)
![Node 22](https://img.shields.io/badge/Node-22-339933)

[**Live app**](https://promptcheckk.netlify.app/) · [Setup guide](docs/SETUP.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

![PromptCheck landing page](docs/landing.png)

</div>

## Contents

- [Why PromptCheck](#why-promptcheck)
- [Features](#features)
- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [API](#api)
- [Project structure](#project-structure)
- [Testing](#testing)
- [Security](#security)
- [Known limitations](#known-limitations)

## Why PromptCheck

Editing a prompt can fix one answer and quietly break another. PromptCheck runs the old and new versions against the same test cases, applies the same rule to both replies, and lists the cases that passed before and fail now.

## Features

| Area | What you get |
| --- | --- |
| Comparison | Baseline and candidate prompts side by side, with pass rates and improved, regressed and unchanged counts |
| Rules | **Contains** text, **Max words** and **Valid JSON** |
| Regression report | A "What broke?" list with the reason for each failure |
| Test cases | Search, filter, enable or disable, duplicate, and CSV import and export |
| Templates | Customer support, refunds, order tracking, technical support, response formatting and JSON output |
| History | Saved runs with search and source filter |
| Accounts | Google or email sign-in, with workspace sync through Supabase |
| Modes | **Demo** (illustrative responses, no account) and **Live** (Google Gemini) |

![Comparison results in demo mode](docs/results.png)

*Demo mode shows illustrative responses and does not call a model.*

## How it works

1. Paste your current prompt and your new one.
2. Add test cases, each with an input and a rule.
3. Run the comparison. Both prompts receive the same inputs.
4. Read **What broke?** before you ship the change.

A case is a **regression** when the baseline passes and the candidate fails, and an **improvement** when the reverse happens.

## Architecture

```mermaid
sequenceDiagram
    participant U as Browser (React)
    participant F as Netlify function
    participant S as Supabase
    participant G as Gemini API
    U->>S: Sign in, sync workspace (row-level security)
    U->>F: POST prompts and cases with bearer token
    F->>S: Verify session
    F->>S: Count per-account and site-wide quota
    F->>G: Run both prompts on each case
    G-->>F: Replies
    F-->>U: Results
    U->>U: Apply rules and find regressions
```

**Stack:** React 19, TypeScript, Vite, plain CSS, Netlify Functions, Supabase (Auth and Postgres), Google Gemini.

## Getting started

You need Node.js 22.

```sh
git clone https://github.com/aditya3380-a11y/PromptCheck.git
cd PromptCheck
npm ci
npm run dev
```

Open the address Vite prints. Demo mode works without any keys. For sign-in and live runs, follow the [setup guide](docs/SETUP.md).

## Configuration

Copy the names from [`.env.example`](.env.example). Never commit real values.

| Variable | Used by | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Browser | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Browser | Supabase publishable key (public) |
| `SUPABASE_URL` | Server | Supabase project URL |
| `SUPABASE_SECRET_KEY` | Server | Secret key for the quota function |
| `GEMINI_API_KEY` | Server | Gemini API key |
| `GEMINI_MODEL` | Server | Gemini model ID |
| `RATE_LIMIT_SALT` | Server | Random string used to hash user IDs |
| `GLOBAL_DAILY_LIMIT` | Server | Optional site-wide daily runs (default 200) |

## API

### `POST /.netlify/functions/run-tests`

Requires `Authorization: Bearer <Supabase access token>`.

```json
{
  "current": "You are a support assistant.",
  "next": "You are a friendly support assistant.",
  "tests": [{ "message": "Can I get a refund?", "rule": "contains", "value": "14 days" }]
}
```

The response holds `results`, with an `old` and `next` reply for each case.

| Status | Meaning |
| --- | --- |
| 400 | Invalid input, or blocked by Gemini |
| 401 | Missing or invalid session |
| 405 | Method other than POST |
| 429 | Daily or provider limit reached |
| 502 / 504 | Gemini failed or timed out |
| 503 | Server not configured or a check is unavailable |

### `GET /.netlify/functions/status`

Returns `{ "configured": true }` when live-run settings are present.

## Project structure

```text
src/                 React app (screens, components, rules, cloud sync)
netlify/functions/   Live runner and status endpoints
netlify/quota.js     Per-account and site-wide limits
supabase/schema.sql  Tables, row-level security, quota function
public/              Static assets
tests/               Node test runner suites
docs/                Setup guide and screenshots
```

## Testing

```sh
npm test        # unit and handler tests
npm run build   # production build
npm audit       # dependency advisories
```

GitHub Actions runs the tests and build on every push to `main` and on pull requests.

## Security

- Gemini and Supabase secret keys stay in server functions.
- Live runs require a verified session before any model call.
- Row-level security limits each user to their own workspace.
- Daily limits apply per account and across the site.

Read [SECURITY.md](SECURITY.md) for the full model. Live runs send your prompts and inputs to Google Gemini, so do not enter private data.

## Known limitations

- Rules check text, length and JSON validity. They do not judge meaning or tone.
- A live run takes up to 10 cases, with 2,000 characters per prompt or input.
- Each account gets 20 live runs per day.
- The build does not yet type-check the TypeScript.
- The full Content Security Policy is in report-only mode.

## Author

**Aditya Pandey** · [GitHub](https://github.com/aditya3380-a11y) · [LinkedIn](https://www.linkedin.com/in/aditya-pandey-a80619426)

## License

[MIT](LICENSE)
