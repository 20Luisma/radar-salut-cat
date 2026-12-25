import { asOptionalString, asTrimmedString, extractPoint } from './parseHelpers.js';
import type { DeaDevice, HealthFacility, HealthFacilityCategory } from './types.js';

const CATEGORY_RULES: ReadonlyArray<readonly [RegExp, HealthFacilityCategory]> = [
  [/1\.\s|atenci[oó]\s+prim[aà]ria/i, 'cap'],
  [/2\.\s|atenci[oó]\s+continuada/i, 'cuap'],
  [/3\.\s|hospitals/i, 'hospital'],
  [/4\.\s|sociosanitaris/i, 'sociosanitari'],
  [/5\.\s|salut\s+mental/i, 'salut_mental'],
  [/6\.\s|drogodepend[eè]ncies/i, 'cas']
];

const DEFAULT_DEA_CENTER_NAME = 'Equipament / Espai públic';

/** Classifies a raw `8gmd-gz7i` health category string into a normalized category. */
export function classifyFacilityCategory(rawCategory: string): HealthFacilityCategory {
  for (const [pattern, category] of CATEGORY_RULES) {
    if (pattern.test(rawCategory)) return category;
  }
  return 'altre';
}

/** Formats the raw `propietats` schedule string from `8gmd-gz7i`. */
export function extractSchedule(propietats: unknown): string | null {
  const raw = asTrimmedString(propietats);
  if (raw.length === 0) return null;
  const cleaned = raw.replace(/^Horari\|/i, '').replace(/\|/g, ' · ').replace(/\s+/g, ' ').trim();
  return cleaned.length > 0 ? cleaned : null;
}

/** Parses a raw Socrata row from `8gmd-gz7i` into a `HealthFacility`. */
export function parseFacilityRow(row: Record<string, unknown>): HealthFacility | null {
  const id = asTrimmedString(row['idequipament']);
  const name = asTrimmedString(row['nom']) || asTrimmedString(row['alies']);
  const location = extractPoint(row['latitud'], row['longitud'], row['localitzacio']);
  if (!id || !name || !location) return null;

  const rawCategory = asTrimmedString(row['categoria']);
  return {
    id,
    name,
    category: classifyFacilityCategory(rawCategory),
    rawCategory,
    address: asTrimmedString(row['via']),
    postalCode: asTrimmedString(row['cpostal']),
    municipality: asTrimmedString(row['poblacio']),
    comarca: asTrimmedString(row['comarca']),
    phone: asOptionalString(row['telefon1']),
    schedule: extractSchedule(row['propietats']),
    location,
    updatedAt: asOptionalString(row['data_modificacio'])
  };
}

/**
 * Parses a raw Socrata row from `wpud-ukyg` into a GDPR-safe `DeaDevice`.
 * IMPORTANT: Never read, copy, or expose the upstream `titular` field.
 */
export function parseDeaRow(row: Record<string, unknown>): DeaDevice | null {
  const registrationId = asTrimmedString(row['numero_inscripcio']);
  const location = extractPoint(row['latitud'], row['longitud'], row['georeferencia']);
  if (!registrationId || !location) return null;

  const street = [asTrimmedString(row['tipus_via']), asTrimmedString(row['nom_via'])]
    .filter(Boolean)
    .join(' ');
  const streetNum = asTrimmedString(row['numero_via']);
  const address = [street, streetNum].filter(Boolean).join(', ');

  return {
    registrationId,
    centerName: asTrimmedString(row['nom_centre']) || DEFAULT_DEA_CENTER_NAME,
    physicalSpace: asOptionalString(row['espai_fisic']),
    address,
    postalCode: asTrimmedString(row['codi_postal']),
    municipality: asTrimmedString(row['municipi']),
    comarca: asTrimmedString(row['comarca']),
    province: asTrimmedString(row['provincia']),
    location
  };
}
