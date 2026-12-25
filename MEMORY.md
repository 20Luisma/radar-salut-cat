# MEMORY.md — Radar Salut CAT

## Contexto General
- **Proyecto:** Radar Salut CAT (`radar-salut-cat`, repo público `https://github.com/20Luisma/radar-salut-cat`, licencia MIT).
- **Ruta local activa:** `/Users/admin/Proyectos/radar-salut-cat` (fuera de iCloud Drive).
- **Objetivo:** Aplicación web pública, open-source y gratuita (**Català / Español neutro**, 0 API keys pagas, 0 login ni rastreo) que genera la **radiografía sanitaria territorial de Catalunya** cruzando datasets oficiales abiertos de **Transparència Catalunya / Departament de Salut / CatSalut**: rendimiento y accesibilidad de tu CAP/ABS (Central de Resultats), población asignada/saturación, centros sanitarios/urgencias/farmacias geolocalizados, desfibriladores (DEA) y verificación de listas de espera oficiales.
- **Líneas rojas legales y éticas:** 0 consejos o diagnósticos médicos, 0 datos personales de pacientes o profesionales, atribución oficial CC BY 4.0 Generalitat de Catalunya y aviso claro de visor independiente.

## Arquitectura Técnica
- **Stack:** Node.js `>= 22` LTS + TypeScript estricto (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) + servidor HTTP nativo (`node:http`) + caché JSON atómica en `storage/.cache/` + Frontend modular (`public/`) con **Leaflet vendored local + OpenStreetMap** + **CA / ES** + `/mcp` + `/llms.txt`.
- **Datasets oficiales identificados (Socrata `analisi.transparenciacatalunya.cat`, CC BY 4.0, 0 API keys):**
  - `tt92-bngg` — Indicadors de salut de la Central de Resultats: atenció primària (CAP / ABS).
  - `tqzv-uu8e` — Àrees bàsiques de salut (ABS).
  - `ftq4-h9vk` — Població per àrea bàsica de salut (saturación).
  - `8gmd-gz7i` — Equipaments de Catalunya (centros sanitarios, hospitales, CAPs).
  - `wpud-ukyg` — Registre de desfibril·ladors (DEA) instal·lats a Catalunya fora de l'àmbit sanitari.
  - Pendiente de investigar en MVP: fuente oficial automatizable de **Llistes d'espera del CatSalut**.
- **ADRs:**
  - `docs/adr/ADR-001-arquitectura-radar-salut-cat.md`

## Estado Actual y Próximos Pasos
- **Estado actual:** Bootstrap inicial completado (`ITV 7/7 APTO`, CI GitHub Actions configurado, hook `.githooks/pre-push` activo, servidor HTTP base con `/`, `/api/health`, `/llms.txt`, cabeceras de seguridad, `ErrorLogger` fail-safe, Vitest con cobertura y Playwright E2E).
- **Próximos pasos:**
  1. Abrir ventana/conversación dedicada en `/Users/admin/Proyectos/radar-salut-cat` para trabajar el MVP sin mezclar contexto con `radar-vivienda-bcn`.
  2. Investigar descarga oficial de listas de espera CatSalut y construir las capas MVP en ramas `feat/*` con PRs.
  3. Mantener comunicación pública tras el lanzamiento de `v1.2.0` de Radar Vivienda BCN (mediados de enero de 2027).

## Historial de Sesiones
- **2026-12-25 (Sesión 1 — Bootstrap):** Entrevista de alcance completada, verificación en vivo de datasets abiertos de Salut en Socrata (`tt92-bngg`, `tqzv-uu8e`, `ftq4-h9vk`, `8gmd-gz7i`, `wpud-ukyg`), creación de estructura base documental, ADR-001, `LICENSE`, `SECURITY.md`, `public/llms.txt`, arnés ITV 7/7 + CI + hook `pre-push` y publicación del repo público `20Luisma/radar-salut-cat`.
