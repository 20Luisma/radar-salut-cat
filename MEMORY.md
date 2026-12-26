# MEMORY.md — Radar Salut CAT

## Contexto General
- **Proyecto:** Radar Salut CAT (`radar-salut-cat`, repo público `https://github.com/20Luisma/radar-salut-cat`, licencia MIT).
- **Ruta local activa:** `/Users/admin/Proyectos/radar-salut-cat` (fuera de iCloud Drive).
- **Producción activa (HTTPS):** `https://salut.creawebes.com` · **Servidor MCP remoto:** `https://salut.creawebes.com/mcp` · **Índice IA:** `https://salut.creawebes.com/llms.txt`.
- **Official MCP Registry:** `io.github.20Luisma/radar-salut-cat@0.2.0` (`status: active`, `isLatest: true` en `registry.modelcontextprotocol.io`).
- **Objetivo:** Aplicación web pública, open-source y gratuita (**Català / Español neutro**, 0 API keys pagas, 0 login ni rastreo) que genera la **radiografía sanitaria territorial de Catalunya** cruzando datasets oficiales abiertos de **Transparència Catalunya / Departament de Salut / CatSalut** (CC BY 4.0): rendimiento y accesibilidad de tu CAP/ABS (Central de Resultats), población asignada/envejecimiento 2026, centros sanitarios geolocalizados, desfibriladores (DEA) y enlace directo a listas de espera oficiales.
- **Líneas rojas legales y éticas:** 0 consejos o diagnósticos médicos, 0 datos personales (campo `titular` de DEA excluido en `$select` de origen), atribución oficial CC BY 4.0 Generalitat de Catalunya y aviso claro de visor independiente.

## Arquitectura Técnica
- **Stack:** Node.js `>= 22` LTS (verificado compatible en runtime `v20.20.2` de producción) + TypeScript estricto (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) + servidor HTTP nativo (`node:http`) + caché JSON atómica en `storage/.cache/` + Frontend modular (`public/`) con **Leaflet vendored local + OpenStreetMap** + **CA / ES** + `/mcp` + `/llms.txt`.
- **Datasets oficiales verificados (Socrata `analisi.transparenciacatalunya.cat`, CC BY 4.0, 0 API keys):**
  - `tqzv-uu8e` — Àrees bàsiques de salut (ABS, polígonos GeoJSON `MultiPolygon`).
  - `ftq4-h9vk` — Població per àrea bàsica de salut (serie actualizada a 2026, `% 65+`).
  - `tt92-bngg` — Central de Resultats AP (último año 2022, 16 indicadores con agregación exacta `n/d` y `n/d2` bajo demanda por `codi_abs_c` y cachés `_v2`: gasto anual AP/hab., farmacia y coste real `APEI00101`/`APEI00201`/`APEI00301`, calidad clínica y proyecto ESSENCIAL `APEE00401`/`APAD00201`/`APAD00301`/`APAD00401`, salud digital `APTI00101`/`APTI00201`, benchmarks de Catalunya y nombres oficiales de barrio/EAP vía `distinct codi_abs_c,up_c,abs_c`).
  - `8gmd-gz7i` — Equipaments de Catalunya (1.242 centros sanitarios con horarios y teléfonos).
  - `wpud-ukyg` — Registre de desfibril·ladors DEA (12.954 equipos; `titular` excluido en `$select` por RGPD y paginación completa).
  - **Llistes d'espera del CatSalut:** sin API abierta en Socrata; enlace directo oficial a `https://salut.gencat.cat/ca/coneix-catsalut/acces-sistema-salut/llistes-espera/`.
- **Interfaz y UX clave:**
  - Selector en cascada cerrado **Región sanitaria → Municipio → Barrio / CAP (condicional)** (`src/application/locationCatalog.ts` + `public/js/locationControls.js`): 767 entradas agrupadas en 592 municipios únicos (`Barcelona` aparece 1 sola vez con sus 67 barrios).
  - Columna izquierda equilibrada con guía para ciudadanía y profesionales sanitarios (aclaración explícita de que **no es un ranking entre CAP** y badges descriptivos neutrales), leyenda de percentiles/badges, accesos oficiales (`061`, `112`, *La Meva Salut*), listas de espera y atribución de fuentes.
  - Tarjeta *Central de Resultats* organizada en 4 bloques (*Farmacia y coste farmacéutico*, *Actividad y población*, *Calidad clínica y proyecto ESSENCIAL*, *Salud digital del barrio*) con gasto anual AP explícito (`€/año`, excluye hospitales y farmacia) y subtítulo general aclarando que los 16 indicadores AQuAS se calculan sobre la **población asignada a la zona (ABS)** y no por edificio físico (servicios como pediatría, vacunación, residencias o urgencias pueden prestarse en otro centro de referencia).
  - Tarjeta *Acceso asistencial más cercano* con subtítulo explícito aclarando que las distancias son en línea recta (GPS) y pueden no coincidir con el centro u hospital general asignado (`061` / *La Meva Salut*).
  - Protección total contra traducción automática del navegador (`<meta name="google" content="notranslate" />`, `translate="no"` en selectores y toponimia) y detección inicial de idioma (`es`/`ca`).
  - Enlaces compartibles (`?lat=&lng=&radius=&lang=`), CSP `'self'` estricta y cumplimiento WCAG 2.1 AA.
- **Servidor MCP remoto (`/mcp` + `server.json`):** JSON-RPC 2.0 sin estado (`streamable-http`, protocolo `2025-03-26`, rate limit por IP, tope 64 KB), CORS `OPTIONS` (`204 No Content`), anotaciones oficiales de solo lectura (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) y 3 herramientas (`search_catalunya_health_location`, `get_health_radiografia`, `list_catalunya_abs`).
- **Despliegue oficial:** `./bin/deploy.sh` (lee `.env.deploy` local excluido en Git con `chmod 600`), PM2 en `127.0.0.1:4190` (`TRUST_PROXY=true`, `FETCH_TIMEOUT_MS=25000`), Nginx + Certbot HTTPS (renovación automática) y plantillas genéricas en `deploy/`.
- **ADRs:**
  - `docs/adr/ADR-001-arquitectura-radar-salut-cat.md`

## Estado Actual y Próximos Pasos
- **Estado actual:** MVP completo en producción (`https://salut.creawebes.com`), `main` sincronizado tras PR #27 (`07e31e0`, cierra #26) con CI verde e **ITV 7/7 `APTO`** (50/50 tests unit/integración, 96,36 % stmts · 86,35 % branches · 97,22 % funcs · 97,97 % lines, 5/5 Playwright E2E, 0 CVEs), publicado como `active` en el Official MCP Registry (`io.github.20Luisma/radar-salut-cat@0.2.0`), README bilingüe con badges y tabla de accesos rápidos, checkpoint tag `v-estable-2026-12-25`.
- **Próximos pasos:**
  1. Dar seguimiento a cualquier nuevo apunte clínico de Irene Rivero (primera revisión sobre CAP Sanllehy aplicada en PR #27 y correo de respuesta enviado el 2026-12-26) y evaluar distinguir hospitales monográficos (p. ej. Fundació Puigvert junto a Sant Pau) en el bloque de acceso más cercano.
  2. Evaluar añadir buscador opcional de dirección postal en UI (el backend `/api/search` ya resuelve calles vía Nominatim acotado a Catalunya, p. ej. `Travessera de Dalt 126` → `Barcelona — La Salut`).
  3. Programar lanzamiento público en LinkedIn para mediados de enero de 2027 (12–13 o 19–20 de enero, 08:30–09:30 CET, coordinado una semana después de `v1.2.0` de Radar Vivienda BCN) destacando reutilización responsable de Datos Abiertos CC BY 4.0, minimización RGPD y servidor MCP en el registro oficial.
  4. Verificar indexación automática en Glama, PulseMCP (altas manuales en pausa) y directorios conectados al Official MCP Registry. *(Smithery descontinuó proxy/cuentas el 2026-10-31.)*

## Historial de Sesiones
- **2026-12-25 (Sesión 1 — Bootstrap):** Entrevista de alcance completada, verificación en vivo de datasets abiertos de Salut en Socrata (`tt92-bngg`, `tqzv-uu8e`, `ftq4-h9vk`, `8gmd-gz7i`, `wpud-ukyg`), creación de estructura base documental, ADR-001, `LICENSE`, `SECURITY.md`, `public/llms.txt`, arnés ITV 7/7 + CI + hook `pre-push` y publicación del repo público `20Luisma/radar-salut-cat`.
- **2026-12-25 (Sesión 2 — MVP completo, Producción HTTPS y Official MCP Registry):**
  - MVP completo y pulido UX en `main` (PRs #5–#14): dominio puro, caché atómica SHA-256, clientes Socrata sin `titular`, REST API + MCP `/mcp`, Leaflet local + CA/ES WCAG AA, benchmarks oficiales de Catalunya, tarjeta 2×2 de acceso más cercano, URLs compartibles, humanización oficial EAP (`tt92-bngg`), selector en cascada Municipio → Barrio/CAP, columna izquierda con guía ciudadana/clínica + `061`/`112`/*La Meva Salut*, simetría ABS, tono clínico en `APAD00201` y error explícito `EADDRINUSE`.
  - Tooling y despliegue a producción (Issue #15 → PR #16): `bin/deploy.sh`, plantillas genéricas `deploy/`, `.env.deploy` local `chmod 600`, Nginx + Certbot HTTPS activo en `https://salut.creawebes.com` (PM2 `radar-salut-cat` `online` en `127.0.0.1:4190`, `TRUST_PROXY=true`, `FETCH_TIMEOUT_MS=25000`).
  - Blindaje anti-traducción automática del navegador (Issue #17 → PR #18): `<meta name="google" content="notranslate" />`, `translate="no"` en selectores/toponimia y autodetección inicial de idioma.
  - Publicación en Official MCP Registry (Issue #19 → PR #20): `server.json` validado, CORS `OPTIONS` 204, anotaciones `readOnlyHint`, topics de descubrimiento en GitHub y publicación activa de `io.github.20Luisma/radar-salut-cat@0.2.0`.
  - Portada GitHub (PR #21): badges de estado y tabla de accesos rápidos en `README.md` y `README.en.md`.
  - Claridad clínica y ética (PR #22 y PR #23): gasto anual contratación AP explícito (`€/año` / `€/any`, excluye hospitales y farmacia), badges descriptivos neutrales y aviso explícito de que no es un ranking entre CAP.
  - Ampliación oficial `tt92-bngg` sin scraping (Issue #24 → PR #25, `9310924`): +8 indicadores oficiales (16 en total) con soporte `d2`, ratios no porcentuales (`Receptes`, `€`) y cachés `_v2` agrupados en 4 bloques (*Farmacia y coste farmacéutico*, *Actividad y población*, *Calidad clínica y proyecto ESSENCIAL*, *Salud digital del barrio*), desplegados en vivo en `https://salut.creawebes.com`.
  - Checkpoint: `save_context` + backup en `memory_backups/` + tag anotado `v-estable-2026-12-25`.
- **2026-12-26 (Sesión 3 — Revisión clínica real CAP Sanllehy y aclaraciones territoriales/GPS):**
  - Verificación en vivo en Socrata (`tt92-bngg`, `codi_abs_c='051'`, `APEE00101`, `2022`: `9.369 / 10.450 = 89,7 %`) confirmando que AQuAS imputa todos los indicadores a la población asignada al ABS (no al edificio físico, p. ej. derivación de pediatría a ETAP Maria Claret) y en `health_facilities_v1` (`8gmd-gz7i`) que `Fundació Puigvert/Iuna` comparte etiqueta con hospitales generales.
  - Issue #26 → PR #27 (`07e31e0`): subtítulos aclaratorios en `CA` y `ES` neutro en `#card-primary-care` (regla general ABS/AQuAS) y `#card-quick-access` (proximidad lineal GPS), estilo `.card-subtitle` y aserciones E2E. Verificado con 50/50 tests, 5/5 E2E, 0 CVEs, ITV 7/7 `APTO`, CI verde y CodeRabbit (`Low merge risk`).
  - Desplegado en vivo en `https://salut.creawebes.com` con `./bin/deploy.sh` (HTTP `200` en `/`, `/api/health`, `/llms.txt`; notas confirmadas en `/js/i18n.js`).
  - Correo de seguimiento y agradecimiento enviado a Irene Rivero (`ireneriv_1976@hotmail.com`, ID `1a2b1f3c1292c993`) explicando el criterio oficial ABS/AQuAS y la actualización publicada.
