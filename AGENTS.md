# AGENTS.md — Radar Salut CAT

## Identidad y stack
- **Proyecto:** Radar Salut CAT (`radar-salut-cat`, público en GitHub bajo `20Luisma/radar-salut-cat`).
- **Ubicación local:** `/Users/admin/Proyectos/radar-salut-cat` (fuera de iCloud Drive).
- **Stack:** Node.js `>= 22` LTS + TypeScript estricto (`strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`) + servidor HTTP nativo (`node:http`) + caché JSON atómica en `storage/.cache/` + Frontend modular (`public/`) con **Leaflet vendored local + OpenStreetMap** + **CA / ES** + `/mcp` + `/llms.txt`.
- **Restricciones de dominio:** 0 API keys pagas, 0 login ni rastreo, 0 consejos o diagnósticos médicos, textos públicos en español neutro estricto (cero voseo) y catalán correcto, atribución oficial CC BY 4.0 Generalitat de Catalunya, archivos `<= 450` líneas y `<= 75` ramas de decisión.

## Calidad y CI (ITV 7/7)
- `npm run typecheck` — `tsc --noEmit`
- `npm run test:coverage` — Vitest + v8 (`>= 75%` lines/statements/functions, `>= 70%` branches)
- `npm run build` — `tsc -p tsconfig.build.json`
- `npm run test:e2e` — Playwright Chromium (`OFFLINE_FIXTURES=true`)
- `npm run audit:deps` — `npm audit --audit-level=moderate` (objetivo 0 CVEs)
- Gate obligatorio pre-push: `.githooks/pre-push` (`itv-calidad`) + `.github/workflows/ci.yml`.

## Ejecución local y despliegue
- Local: `npm run build && npm start` -> `http://127.0.0.1:4190` (`/api/health` HTTP 200, `/llms.txt` HTTP 200).
- Producción VPS: `https://salut.creawebes.com` (PM2 en puerto interno `127.0.0.1:4190`, Nginx + Certbot HTTPS). Actualizaciones exclusivamente con `./bin/deploy.sh` (lee `.env.deploy` local `chmod 600`). Nunca desplegar sin aprobación explícita de Martín.

## Protocolo de Relevo Seguro (Handoff)
1. Leer `MEMORY.md`, `AGENTS.md`, `.agents/AGENTS.md` y correr `git status`, `git log --oneline -5` y `git diff` antes de editar.
2. Prohibido `git checkout <commit/tag> -- <archivo>` o rollbacks destructivos sin auditar el diff y pedir permiso explícito.
3. No hardcodear secretos ni URLs de infraestructura; respetar CSP estricta sin `<script>`/`<style>` inline.
