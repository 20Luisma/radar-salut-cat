[Español](README.md) | [English]

# Radar Salut CAT

[![CI](https://github.com/20Luisma/radar-salut-cat/actions/workflows/ci.yml/badge.svg)](https://github.com/20Luisma/radar-salut-cat/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Public, open-source, zero-cost web application (**no mandatory accounts, no paid API keys**) providing an objective overview of **public primary-care indicators (CAP/ABS), healthcare facilities, and automated external defibrillators (AED/DEA) across Catalonia**, powered by official open data from **Transparència Catalunya / Departament de Salut / CatSalut** (CC BY 4.0).

> **Current status:** Initial bootstrap with ITV 7/7 quality harness and CI pipeline. Next phase: live official MVP data layers.

## Quick local run (Mac / Linux)

Requirements: **Node.js >= 22 LTS**.

```bash
git clone https://github.com/20Luisma/radar-salut-cat.git && cd radar-salut-cat && npm ci && npm run build && npm start
```

Open in your browser: `http://127.0.0.1:4190`

## Base architecture

```mermaid
flowchart LR
  WEB["Web UI (Leaflet · CA/ES · WCAG AA)"]
  INT["Interfaces (node:http · CSP · Rate Limit)"]
  APP["Application (Resilient Orchestration)"]
  DOM["Pure Domain (Geodesy & Indicators)"]
  INF["Infrastructure (Disk Cache · ErrorLogger)"]
  SRC["Open Data (Generalitat / CatSalut CC BY 4.0)"]

  WEB --> INT
  INT --> APP
  APP --> DOM
  APP --> INF
  INF --> SRC
```

**Key engineering decisions:**
- **Zero heavy dependencies:** native `node:http` server, strict TypeScript, and atomic JSON disk caching.
- **Security & privacy from day 1:** defensive HTTP headers (`CSP`, `nosniff`, `SAMEORIGIN`, `Referrer-Policy`), IP rate limiting, zero tracking, and zero personal data.
- **Automated quality gate (ITV 7/7 + CI):** `typecheck`, Vitest with `>= 75%` coverage, Playwright E2E, `npm audit` at 0 CVEs, and `.githooks/pre-push`.

## Planned official sources (CC BY 4.0)

- [Central de Resultats — Primary Care (`tt92-bngg`)](https://analisi.transparenciacatalunya.cat/d/tt92-bngg)
- [Basic Health Areas — ABS (`tqzv-uu8e`)](https://analisi.transparenciacatalunya.cat/d/tqzv-uu8e)
- [Population by Basic Health Area (`ftq4-h9vk`)](https://analisi.transparenciacatalunya.cat/d/ftq4-h9vk)
- [Catalonia Public Facilities (`8gmd-gz7i`)](https://analisi.transparenciacatalunya.cat/d/8gmd-gz7i)
- [Public Defibrillator Registry — DEA (`wpud-ukyg`)](https://analisi.transparenciacatalunya.cat/d/wpud-ukyg)

## Legal & medical disclaimer

**Radar Salut CAT is an independent, unofficial viewer.** It does not provide medical advice, diagnoses, or clinical recommendations. All records are fetched automatically from official public portals without manual editing; freshness depends exclusively on each issuing authority.

## License

MIT · Open-source project by **CREAWEBES**.
