[Español](README.md) | [English]

# Radar Salut CAT

[![CI](https://github.com/20Luisma/radar-salut-cat/actions/workflows/ci.yml/badge.svg)](https://github.com/20Luisma/radar-salut-cat/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live-salut.creawebes.com-0d5c63?logo=googlechrome&logoColor=white)](https://salut.creawebes.com)
[![MCP Registry](https://img.shields.io/badge/MCP%20Registry-active%20v0.2.0-0f766e)](https://registry.modelcontextprotocol.io/v0.1/servers?search=radar-salut-cat)
[![Code ITV](https://img.shields.io/badge/Code%20ITV%207%2F7-PASS-16a34a)](https://github.com/20Luisma/radar-salut-cat/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Open Data](https://img.shields.io/badge/Open%20Data-CC%20BY%204.0-0284c7)](https://analisi.transparenciacatalunya.cat)

Public, open-source, zero-cost web application (**no mandatory accounts, no paid API keys**) built exclusively on **live 2026 official open data**: **weekly respiratory infection surveillance (SIVIC), 60+ flu/COVID-19 vaccination coverage, ABS demographics, healthcare facilities, and automated external defibrillators (AED/DEA) across Catalonia**, powered by **Transparència Catalunya / Departament de Salut / CatSalut** (CC BY 4.0).

> **Live production:** [`https://salut.creawebes.com`](https://salut.creawebes.com) — REST API, stateless MCP server (`POST /mcp`), and bilingual web UI with locally served Leaflet (**ITV 7/7 `APTO`**).

### Quick Access

| Resource | Direct Link | Description |
| --- | --- | --- |
| **Web App (HTTPS)** | [salut.creawebes.com](https://salut.creawebes.com) | Bilingual interactive viewer (CA / ES) with local Leaflet map |
| **Remote MCP Server** | [`https://salut.creawebes.com/mcp`](https://salut.creawebes.com/mcp) | `streamable-http` transport, read-only, CORS enabled |
| **Official MCP Registry** | [`io.github.20Luisma/radar-salut-cat@0.2.0`](https://registry.modelcontextprotocol.io/v0.1/servers?search=radar-salut-cat) | `active` listing on `registry.modelcontextprotocol.io` |
| **AI Agents Index** | [salut.creawebes.com/llms.txt](https://salut.creawebes.com/llms.txt) | Machine-readable summary of API routes and MCP tools |

## What the MVP includes

- **Interactive health map (local Leaflet + OpenStreetMap):** click anywhere in Catalonia, official Basic Health Area (ABS) boundary polygon, configurable radius (`1 km`, `2 km`, `5 km`, `10 km`), toggleable layers (`CAP`, `CUAP / Continuing Care`, `Hospitals`, `DEA`), and safe popups.
- **Cascading territorial selector:** closed dropdowns for **Health Region**, **Municipality** (multi-ABS cities appear once), and conditional **Neighborhood / CAP**, alongside quick-access presets, optional browser geolocation, and shareable URLs (`?lat=&lng=&radius=&lang=`).
- **Built-in citizen & open-data guide:** balanced left column focused on residents and open-data/AI analysis (API and MCP), explicitly distinguishing official series (`RCA 2026` vs. `AQuAS 2022`), clarifying ABS territorial scope (not per physical building) and straight-line GPS proximity, non-ranking disclaimer, official quick contacts (`061`, `112`, and *La Meva Salut*), waiting-lists link, and source attribution.
- **Live 2026 official data overview:**
  - Registered ABS population (`ftq4-h9vk`, 2026 series), `% >= 65` years, and socioeconomic quartile (`ISC 1–4`).
  - **SIVIC weekly epidemiological radar (`44sy-txnv`, Dec 2026):** weekly primary-care cases per diagnostic in each ABS (ARI, flu, pharyngitis, pneumonia, COVID-19, bronchiolitis), week-over-week change, and rate per 100k residents benchmarked against Catalonia.
  - **SIVIC 60+ vaccination (`hxw8-ertk`, Dec 2026):** flu (2026 ongoing & 2025) and COVID-19 (2026) coverage per ABS versus Catalonia averages.
  - Nearby healthcare facilities (`8gmd-gz7i`) with category counts, distances, and schedules directly from the official catalogue.
  - Nearby DEA defibrillators (`wpud-ukyg`) with personal holder names excluded.
  - Direct link to the official **CatSalut waiting-lists portal**.
- **Accessible and bilingual:** **Catalan and neutral Spanish** UI, light/dark theme, **WCAG 2.1 AA**, and strict **CSP `'self'`**.

## Quick local run (Mac / Linux)

Requirements: **Node.js >= 22 LTS**.

```bash
# Live mode (queries Transparència Catalunya / Socrata directly)
git clone https://github.com/20Luisma/radar-salut-cat.git && cd radar-salut-cat && npm ci && npm run build && npm start

# Instant offline demo mode (local fixtures)
OFFLINE_FIXTURES=true npm start
```

Open in your browser: `http://127.0.0.1:4190`

## Actual architecture

```mermaid
flowchart LR
  WEB["Web UI (Local Leaflet · CA/ES · WCAG AA)"]
  INT["Interfaces (node:http · REST API · MCP · Rate Limit · CSP)"]
  APP["Application (RadiografiaService · LocationSearchService · Promise.allSettled)"]
  DOM["Pure Domain (Geodesy · Point-in-Polygon · n/d Normalizers)"]
  INF["Infrastructure (JsonDiskCache · SocrataClient · Nominatim · ErrorLogger)"]
  SRC["Official Sources (Transparència Catalunya CC BY 4.0 · OpenStreetMap)"]

  WEB --> INT
  INT --> APP
  APP --> DOM
  APP --> INF
  INF --> SRC
```

**Key engineering decisions and real problems solved:**
- **GDPR privacy at the source:** the `titular` field in the DEA registry (`wpud-ukyg`) can contain individual names; it is excluded upstream in the Socrata `$select` allowlist and never cached or exposed.
- **Exact live SIVIC aggregation:** weekly syndromic (`44sy-txnv`) and vaccination (`hxw8-ertk`) datasets are queried on demand per `codi_abs`, sorting weeks strictly by `data_final DESC` (never by the `setmana_epidemiologica` string) and computing exact rates per 100k and 60+ coverage against Catalonia.
- **100% current datasets (no mixed 2022 series):** web UI, REST, and MCP exclusively serve live 2026 sources (see [`ADR-002`](docs/adr/ADR-002-datos-vivos-sivic-2026.md)).
- **Strict CSP `'self'` without duplicating bundles:** Leaflet is served through an explicit allowlist directly from `node_modules/leaflet/dist` under `/vendor/leaflet/*`, paired with anti-XSS DOM building (`textContent`) and semantic `<progress>` meters with zero inline styles.
- **Resilience to upstream outages:** parallel `Promise.allSettled` orchestration, atomic JSON disk cache (`tmp + rename` with SHA-256 anti-collision digest), and stale-while-error fallback with per-source status reporting.

## Public endpoints and MCP tools

| Path | Method | Description |
| --- | --- | --- |
| `/api/health` | `GET` | Service status and runtime mode (`live` or `fixtures`). |
| `/api/abs?region=<optional>` | `GET` | Lists ABS boundaries with registered population summaries. |
| `/api/search?q=<text>&limit=<1..15>` | `GET` | Searches ABS, municipalities, healthcare facilities, and addresses. |
| `/api/radiografia?lat=<lat>&lng=<lng>&radius=<250..15000>` | `GET` | Full territorial health overview with CC BY 4.0 attribution. |
| `/mcp` | `POST` | Stateless JSON-RPC 2.0 MCP server (`2025-03-26`, 64 KB limit). |
| `/llms.txt` | `GET` | Machine-readable summary for AI agents and search engines. |

**Read-only MCP tools:**
- `search_catalunya_health_location` (`query`, `limit?`)
- `get_health_radiografia` (`lat`, `lng`, `radiusMeters?`)
- `list_catalunya_abs` (`region?`)

**Remote MCP client configuration (`io.github.20Luisma/radar-salut-cat`, manifest in [`server.json`](server.json)):**

```json
{
  "mcpServers": {
    "radar-salut-cat": {
      "url": "https://salut.creawebes.com/mcp"
    }
  }
}
```

## Verified official sources (CC BY 4.0)

- [SIVIC — Weekly primary-care infection surveillance (`44sy-txnv`)](https://analisi.transparenciacatalunya.cat/d/44sy-txnv)
- [SIVIC — Flu & COVID-19 vaccination coverage (`hxw8-ertk`)](https://analisi.transparenciacatalunya.cat/d/hxw8-ertk)
- [Basic Health Areas — ABS (`tqzv-uu8e`)](https://analisi.transparenciacatalunya.cat/d/tqzv-uu8e)
- [Population by Basic Health Area (`ftq4-h9vk`)](https://analisi.transparenciacatalunya.cat/d/ftq4-h9vk)
- [Catalonia Public Facilities (`8gmd-gz7i`)](https://analisi.transparenciacatalunya.cat/d/8gmd-gz7i)
- [Public Defibrillator Registry — DEA (`wpud-ukyg`)](https://analisi.transparenciacatalunya.cat/d/wpud-ukyg)
- [Official CatSalut waiting lists](https://salut.gencat.cat/ca/coneix-catsalut/acces-sistema-salut/llistes-espera/) *(direct official link)*

## Local quality & tests

```bash
npm run typecheck && npm run test:coverage && npm run build && npm run test:e2e && npm run audit:deps
```

Environment variables are documented in [`.env.example`](.env.example).

## Production deployment

This repository includes [`bin/deploy.sh`](bin/deploy.sh) and generic templates under [`deploy/`](deploy/). Private server credentials live exclusively in a local gitignored `.env.deploy` file (`chmod 600`).

```bash
./bin/deploy.sh --dry-run
./bin/deploy.sh
```

## Legal & medical disclaimer

**Radar Salut CAT is an independent, unofficial viewer.** It does not provide medical advice, diagnoses, or clinical recommendations. All records are fetched automatically from official public portals without manual editing; freshness depends exclusively on each issuing authority.

## License

MIT · Open-source project by **CREAWEBES**.
