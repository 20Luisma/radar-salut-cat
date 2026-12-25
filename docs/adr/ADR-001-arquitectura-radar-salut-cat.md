# ADR-001: Arquitectura base de Radar Salut CAT

- **Estado:** Aceptada
- **Fecha:** 2026-12-25

## Contexto
Se requiere una aplicación web pública, gratuita y sin cuentas obligatorias para consultar indicadores territoriales de sanidad pública en Catalunya (rendimiento de CAP/ABS en la Central de Resultats, saturación poblacional, centros sanitarios/urgencias/farmacias y desfibriladores DEA) usando exclusivamente datos abiertos oficiales de la Generalitat de Catalunya (CC BY 4.0).

## Decisión
- **Runtime y lenguaje:** Node.js `>= 22` LTS con TypeScript estricto (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) y servidor HTTP nativo (`node:http`) sin frameworks pesados ni base de datos externa.
- **Arquitectura en capas:** `src/domain/` (lógica pura y geodesia sin red), `src/application/` (orquestación resiliente con `Promise.allSettled`), `src/infrastructure/` (clientes Socrata con caché atómica en disco y `ErrorLogger` fail-safe) y `src/interfaces/` (HTTP + futuro MCP `/mcp`).
- **Frontend:** HTML semántico + CSS modular con tokens + JS nativo + Leaflet vendored local, bilingüe CA/ES, WCAG 2.1 AA y `public/llms.txt` para agentes de IA.
- **Calidad desde el día 1:** arnés ITV 7/7 (`typecheck`, Vitest cobertura `>= 75%`, Playwright E2E, `npm audit`, WCAG y análisis de deuda técnica) + CI en GitHub Actions + hook `.githooks/pre-push`.

## Consecuencias
- Bajo consumo de RAM/CPU en VPS compartido y despliegue reproducible.
- Cero exposición de datos personales ni diagnósticos médicos; toda métrica se atribuye a su organismo oficial con fecha y enlace.
