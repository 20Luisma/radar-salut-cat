[Español] | [English](README.en.md)

# Radar Salut CAT

[![CI](https://github.com/20Luisma/radar-salut-cat/actions/workflows/ci.yml/badge.svg)](https://github.com/20Luisma/radar-salut-cat/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live-salut.creawebes.com-0d5c63?logo=googlechrome&logoColor=white)](https://salut.creawebes.com)
[![MCP Registry](https://img.shields.io/badge/MCP%20Registry-active%20v0.2.0-0f766e)](https://registry.modelcontextprotocol.io/v0.1/servers?search=radar-salut-cat)
[![ITV de Código](https://img.shields.io/badge/ITV%207%2F7-APTO-16a34a)](https://github.com/20Luisma/radar-salut-cat/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Open Data](https://img.shields.io/badge/Datos%20Oficiales-CC%20BY%204.0-0284c7)](https://analisi.transparenciacatalunya.cat)

Aplicación web pública, open-source y gratuita (**0 cuentas obligatorias, 0 claves de API de pago**) para consultar con **datos públicos vivos de 2026** la **vigilancia epidemiológica semanal (SIVIC), la vacunación 60+, la demografía ABS, los centros sanitarios y los desfibriladores (DEA) en Catalunya**, cruzando fuentes oficiales de **Transparència Catalunya / Departament de Salut / CatSalut** (CC BY 4.0).

> **Producción activa:** [`https://salut.creawebes.com`](https://salut.creawebes.com) — API REST, servidor MCP sin estado (`POST /mcp`) e interfaz web bilingüe con Leaflet local (**ITV 7/7 `APTO`**).

### Accesos rápidos

| Recurso | Enlace directo | Descripción |
| --- | --- | --- |
| **Aplicación Web (HTTPS)** | [salut.creawebes.com](https://salut.creawebes.com) | Visor interactivo bilingüe (CA / ES) con mapa Leaflet local |
| **Servidor MCP Remoto** | [`https://salut.creawebes.com/mcp`](https://salut.creawebes.com/mcp) | Transporte `streamable-http`, solo lectura, CORS habilitado |
| **Registro Oficial MCP** | [`io.github.20Luisma/radar-salut-cat@0.2.0`](https://registry.modelcontextprotocol.io/v0.1/servers?search=radar-salut-cat) | Estado `active` en `registry.modelcontextprotocol.io` |
| **Índice para agentes IA** | [salut.creawebes.com/llms.txt](https://salut.creawebes.com/llms.txt) | Resumen legible por máquinas de API y herramientas MCP |

## Qué ofrece el MVP

- **Mapa sanitario interactivo (Leaflet local + OpenStreetMap):** clic en cualquier punto de Catalunya, contorno oficial del Área Básica de Salud (ABS), radio configurable (`1 km`, `2 km`, `5 km`, `10 km`), capas filtrables (`CAP`, `CUAP / Continuada`, `Hospitals`, `DEA`) y popups seguros.
- **Selector territorial en cascada:** desplegables cerrados de **Región sanitaria**, **Municipio** (cada ciudad con varias ABS aparece una sola vez) y **Barrio / CAP** condicional, junto con zonas rápidas, geolocalización opcional y enlaces compartibles (`?lat=&lng=&radius=&lang=`).
- **Guía ciudadana y de datos abiertos:** columna izquierda equilibrada orientada a ciudadanía y análisis/IA (API y MCP), con distinción explícita entre series oficiales (`RCA 2026` vs. `AQuAS 2022`), aclaración de alcance territorial ABS (no por edificio físico) y de proximidad lineal GPS, aviso de que no es un ranking entre CAP, accesos oficiales (`061`, `112` y *La Meva Salut*), listas de espera y atribución de fuentes.
- **Radiografía con datos oficiales vivos (2026):**
  - Población registrada del ABS (`ftq4-h9vk`, serie 2026), `% >= 65` años e índice socioeconómico (`ISC 1–4`).
  - **Radar epidemiológico semanal SIVIC (`44sy-txnv`, dic 2026):** casos semanales por diagnóstico en el ABS (IRA, gripe, faringoamigdalitis, neumonía, COVID-19, bronquiolitis), variación frente a la semana anterior y tasa por 100.000 hab. comparada con la media de Catalunya.
  - **Vacunación 60+ SIVIC (`hxw8-ertk`, dic 2026):** cobertura de gripe (campaña 2026 en curso y 2025) y COVID-19 (2026) por ABS frente a la media catalana.
  - Centros sanitarios cercanos (`8gmd-gz7i`) con conteo por categoría, distancia y horarios literales del catálogo oficial.
  - Desfibriladores DEA cercanos (`wpud-ukyg`) sin datos personales.
  - Enlace directo al portal oficial de **Llistes d'espera del CatSalut**.
- **Accesible y bilingüe:** interfaz en **catalán y español neutro**, tema claro/oscuro, cumplimiento **WCAG 2.1 AA** y política **CSP `'self'`**.

## Ejecución rápida en local (Mac / Linux)

Requisitos: **Node.js >= 22 LTS**.

```bash
# Modo en vivo (consulta Transparència Catalunya / Socrata real)
git clone https://github.com/20Luisma/radar-salut-cat.git && cd radar-salut-cat && npm ci && npm run build && npm start

# Modo demo instantáneo sin conexión (fixtures locales)
OFFLINE_FIXTURES=true npm start
```

Abrir en el navegador: `http://127.0.0.1:4190`

## Arquitectura real

```mermaid
flowchart LR
  WEB["Web UI (Leaflet local · CA/ES · WCAG AA)"]
  INT["Interfaces (node:http · API REST · MCP · Rate Limit · CSP)"]
  APP["Aplicación (RadiografiaService · LocationSearchService · Promise.allSettled)"]
  DOM["Dominio Puro (Geodesia · Point-in-Polygon · Normalizadores n/d)"]
  INF["Infraestructura (JsonDiskCache · SocrataClient · Nominatim · ErrorLogger)"]
  SRC["Fuentes Oficiales (Transparència Catalunya CC BY 4.0 · OpenStreetMap)"]

  WEB --> INT
  INT --> APP
  APP --> DOM
  APP --> INF
  INF --> SRC
```

**Decisiones técnicas y problemas reales resueltos:**
- **Privacidad RGPD desde origen:** el campo `titular` del registro DEA (`wpud-ukyg`) puede contener nombres de personas físicas; se excluye directamente en la cláusula `$select` de Socrata y nunca se almacena en caché ni se expone en API o UI.
- **Agregación exacta de series vivas SIVIC:** los datasets semanales (`44sy-txnv`) y de vacunación (`hxw8-ertk`) se consultan bajo demanda por `codi_abs` ordenando las semanas por `data_final DESC` (nunca por el texto `setmana_epidemiologica`) y calculando tasas por 100.000 hab. y coberturas 60+ exactas frente a Catalunya.
- **Datos 100 % vigentes (sin mezclar series de 2022):** la vista web, REST y MCP priorizan exclusivamente fuentes oficiales actualizadas en 2026 (véase [`ADR-002`](docs/adr/ADR-002-datos-vivos-sivic-2026.md)).
- **CSP `'self'` estricta sin duplicar bundles:** Leaflet se sirve mediante *allowlist* directamente desde `node_modules/leaflet/dist` bajo `/vendor/leaflet/*`, con DOM anti-XSS (`textContent`) y medidores `<progress>` semánticos sin estilos inline.
- **Resiliencia ante caídas externas:** orquestación en paralelo con `Promise.allSettled`, caché JSON atómica (`tmp + rename` con digest SHA-256 anti-colisión) y respaldo *stale-while-error* con estado por fuente.

## Endpoints públicos y herramientas MCP

| Ruta | Método | Descripción |
| --- | --- | --- |
| `/api/health` | `GET` | Estado del servicio y modo (`live` o `fixtures`). |
| `/api/abs?region=<opcional>` | `GET` | Listado de ABS con población oficial registrada. |
| `/api/search?q=<texto>&limit=<1..15>` | `GET` | Búsqueda de ABS, municipios, centros sanitarios y direcciones. |
| `/api/radiografia?lat=<lat>&lng=<lng>&radius=<250..15000>` | `GET` | Radiografía territorial completa y atribución CC BY 4.0. |
| `/mcp` | `POST` | Servidor MCP JSON-RPC 2.0 sin estado (`2025-03-26`, tope 64 KB). |
| `/llms.txt` | `GET` | Resumen legible por máquinas para agentes de IA y buscadores. |

**Herramientas MCP (solo lectura):**
- `search_catalunya_health_location` (`query`, `limit?`)
- `get_health_radiografia` (`lat`, `lng`, `radiusMeters?`)
- `list_catalunya_abs` (`region?`)

**Conexión remota MCP (`io.github.20Luisma/radar-salut-cat`, manifiesto en [`server.json`](server.json)):**

```json
{
  "mcpServers": {
    "radar-salut-cat": {
      "url": "https://salut.creawebes.com/mcp"
    }
  }
}
```

## Fuentes oficiales verificadas (CC BY 4.0)

- [SIVIC — Vigilància sindròmica d'infeccions a Atenció Primària (`44sy-txnv`)](https://analisi.transparenciacatalunya.cat/d/44sy-txnv)
- [SIVIC — Persones vacunades enfront la grip i la COVID-19 (`hxw8-ertk`)](https://analisi.transparenciacatalunya.cat/d/hxw8-ertk)
- [Àrees Bàsiques de Salut (`tqzv-uu8e`)](https://analisi.transparenciacatalunya.cat/d/tqzv-uu8e)
- [Població per Àrea Bàsica de Salut (`ftq4-h9vk`)](https://analisi.transparenciacatalunya.cat/d/ftq4-h9vk)
- [Equipaments de Catalunya (`8gmd-gz7i`)](https://analisi.transparenciacatalunya.cat/d/8gmd-gz7i)
- [Registre de desfibril·ladors DEA (`wpud-ukyg`)](https://analisi.transparenciacatalunya.cat/d/wpud-ukyg)
- [Llistes d'espera oficials del CatSalut](https://salut.gencat.cat/ca/coneix-catsalut/acces-sistema-salut/llistes-espera/) *(enlace directo oficial)*

## Calidad y pruebas locales

```bash
npm run typecheck && npm run test:coverage && npm run build && npm run test:e2e && npm run audit:deps
```

Variables de entorno documentadas en [`.env.example`](.env.example).

## Despliegue en producción

El repositorio incluye [`bin/deploy.sh`](bin/deploy.sh) y plantillas genéricas en [`deploy/`](deploy/). La configuración privada del servidor reside únicamente en `.env.deploy` local (excluido en `.gitignore`, permisos `600`).

```bash
./bin/deploy.sh --dry-run
./bin/deploy.sh
```

## Aviso legal y sanitario

**Radar Salut CAT es un visor independiente y no oficial.** No ofrece asesoramiento médico, diagnósticos ni recomendaciones clínicas. Toda la información procede de portales públicos oficiales sin edición manual; su vigencia depende exclusivamente del organismo emisor.

## Licencia

MIT · Proyecto abierto impulsado por **CREAWEBES**.
