[Español] | [English](README.en.md)

# Radar Salut CAT

[![CI](https://github.com/20Luisma/radar-salut-cat/actions/workflows/ci.yml/badge.svg)](https://github.com/20Luisma/radar-salut-cat/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Aplicación web pública, open-source y gratuita (**0 cuentas obligatorias, 0 claves de API de pago**) para consultar de forma objetiva los **indicadores públicos de atención primaria (CAP/ABS), recursos sanitarios y desfibriladores (DEA) en Catalunya**, cruzando datos oficiales de **Transparència Catalunya / Departament de Salut / CatSalut** (CC BY 4.0).

> **Estado actual:** Bootstrap base con arnés de calidad ITV 7/7 y CI en verde. Próxima fase: integración de capas oficiales del MVP.

## Ejecución rápida en local (Mac / Linux)

Requisitos: **Node.js >= 22 LTS**.

```bash
git clone https://github.com/20Luisma/radar-salut-cat.git && cd radar-salut-cat && npm ci && npm run build && npm start
```

Abrir en el navegador: `http://127.0.0.1:4190`

## Arquitectura base

```mermaid
flowchart LR
  WEB["Web UI (Leaflet · CA/ES · WCAG AA)"]
  INT["Interfaces (node:http · CSP · Rate Limit)"]
  APP["Aplicación (Orquestación resiliente)"]
  DOM["Dominio Puro (Geodesia e indicadores)"]
  INF["Infraestructura (Caché Disco · ErrorLogger)"]
  SRC["Datos Abiertos (Generalitat / CatSalut CC BY 4.0)"]

  WEB --> INT
  INT --> APP
  APP --> DOM
  APP --> INF
  INF --> SRC
```

**Decisiones técnicas clave:**
- **Cero dependencias pesadas:** servidor `node:http` nativo, TypeScript estricto y caché JSON atómica en disco.
- **Seguridad y privacidad desde el día 1:** cabeceras HTTP defensivas (`CSP`, `nosniff`, `SAMEORIGIN`, `Referrer-Policy`), rate limiting por IP, cero rastreo y cero datos personales.
- **Calidad automatizada (ITV 7/7 + CI):** `typecheck`, Vitest con cobertura `>= 75 %`, Playwright E2E, `npm audit` en 0 CVEs y hook `.githooks/pre-push`.

## Fuentes oficiales previstas (CC BY 4.0)

- [Central de Resultats — Atenció Primària (`tt92-bngg`)](https://analisi.transparenciacatalunya.cat/d/tt92-bngg)
- [Àrees Bàsiques de Salut (`tqzv-uu8e`)](https://analisi.transparenciacatalunya.cat/d/tqzv-uu8e)
- [Població per Àrea Bàsica de Salut (`ftq4-h9vk`)](https://analisi.transparenciacatalunya.cat/d/ftq4-h9vk)
- [Equipaments de Catalunya (`8gmd-gz7i`)](https://analisi.transparenciacatalunya.cat/d/8gmd-gz7i)
- [Registre de desfibril·ladors DEA (`wpud-ukyg`)](https://analisi.transparenciacatalunya.cat/d/wpud-ukyg)

## Aviso legal y sanitario

**Radar Salut CAT es un visor independiente y no oficial.** No ofrece asesoramiento médico, diagnósticos ni recomendaciones clínicas. Toda la información procede de portales públicos oficiales sin edición manual; su vigencia depende exclusivamente del organismo emisor.

## Licencia

MIT · Proyecto abierto impulsado por **CREAWEBES**.
