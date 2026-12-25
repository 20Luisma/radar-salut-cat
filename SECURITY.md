# Política de Seguridad

## Reporte de vulnerabilidades
Si detectas una vulnerabilidad de seguridad en **Radar Salut CAT**, por favor no abras una issue pública con detalles explotables. Reporta el hallazgo de forma responsable abriendo un aviso privado de seguridad en GitHub (*Security Advisories*) o contactando directamente al mantenedor.

## Principios de seguridad del proyecto
- **Cero datos personales:** esta aplicación no requiere registro, no utiliza cookies de rastreo y consume únicamente conjuntos de datos públicos agregados y anonimizados.
- **Cero secretos en el código:** toda configuración sensible se gestiona exclusivamente mediante variables de entorno (`.env` excluido en `.gitignore`).
- **Cabeceras HTTP defensivas:** CSP estricta sin scripts/estilos inline, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin` y rate limiting por IP.
- **Dependencias auditadas:** CI verifica `npm audit --audit-level=moderate` con objetivo de 0 vulnerabilidades.
