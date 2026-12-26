# ADR-002: Migración a 100 % datos públicos vivos de 2026 (SIVIC)

- **Estado:** Aceptado
- **Fecha:** 2026-12-26

## Contexto
Durante la validación real de **Radar Salut CAT** con personal médico de atención primaria (CAP Sanllehy, ABS `051`), se comprobó que la fuente abierta de la *Central de Resultats — Atenció Primària* (`tt92-bngg`, AQuAS) lleva sin actualizarse desde enero de 2024 y su última serie pública corresponde a **2022**. Mezclar en la misma pantalla un censo oficial de **2026** (`ftq4-h9vk`), equipamientos actualizados diariamente (`8gmd-gz7i`) e indicadores clínicos de **2022** generaba discrepancias reales en población asignada y coberturas vacunales.

Simultáneamente, la auditoría del catálogo de *Transparència Catalunya* confirmó dos fuentes abiertas **SIVIC** actualizadas semanalmente a **diciembre de 2026** con granularidad por `codi_abs` y licencia CC BY 4.0:
- `44sy-txnv`: *Vigilància sindròmica d'infeccions a Atenció Primària* (semanal, con índice socioeconómico `1–4`).
- `hxw8-ertk`: *Persones vacunades enfront la grip i la COVID-19* (campañas `2026` en curso y `2025` cerrada).

## Decisión
1. **Sustituir en la vista web, API `/api/radiografia` y servidor MCP** los indicadores históricos de `tt92-bngg` (`2022`) por los dos bloques vivos de **SIVIC 2026**: vigilancia epidemiológica semanal (`44sy-txnv`) y vacunación 60+ (`hxw8-ertk`), junto al cuartil socioeconómico oficial (`ISC 1–4`).
2. **Conservar `getAbsDisplayNames()` (`tt92-bngg`)** exclusivamente como diccionario estático de nombres legibles de barrio/EAP en el selector de municipios (`Barcelona — Sanllehy`), sin mostrar métricas numéricas de `2022`.
3. **Ordenar semanas epidemiológicas siempre por `data_final DESC`** (nunca por el string `setmana_epidemiologica`) y mantener caché JSON atómica con *stale-while-error* en módulos aislados (`sivicTypes.ts`, `sivicNormalizers.ts`, `sivicRepository.ts`, `sivicRenderers.js`) para respetar los límites de tamaño y complejidad.

## Consecuencias
- **Positivas:** 100 % de las métricas visibles corresponden a 2026, comparables de forma directa con la realidad actual de cada barrio y con el benchmark de Catalunya; mayor valor cívico, periodístico y para agentes de IA (MCP).
- **Trade-off aceptado:** Se dejan de mostrar métricas estructurales de AQuAS no disponibles en abierto después de 2022 (p. ej. gasto anual AP, polimedicación, control de diabetes o proyecto ESSENCIAL) hasta que la Generalitat publique nuevas series abiertas.
