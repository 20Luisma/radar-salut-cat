import { findAbsForPoint } from '../domain/geo.js';
import type { AbsArea, GeoPoint, HealthFacility } from '../domain/types.js';
import { normalizeSearchText } from './locationSearch.js';

export interface SelectableLocation {
  id: string;
  label: string;
  kind: 'abs' | 'municipality';
  region: string;
  absCode?: string;
  location: GeoPoint;
}

const LOWERCASE_PARTICLES = new Set(['de', 'del', 'dels', 'i', 'el', 'la', 'els', 'les']);

function capitalizeWord(word: string, isFirst: boolean): string {
  const lower = word.toLowerCase();
  const apos = lower.match(/^([dl]')(.+)$/);
  if (apos && apos[1] && apos[2]) {
    const prefix = isFirst ? apos[1].toUpperCase() : apos[1];
    return `${prefix}${apos[2].charAt(0).toUpperCase()}${apos[2].slice(1)}`;
  }
  if (!isFirst && LOWERCASE_PARTICLES.has(lower)) {
    return lower;
  }
  return `${lower.charAt(0).toUpperCase()}${lower.slice(1)}`;
}

/** Formats uppercase Socrata municipality names into clean Catalan title case. */
export function formatMunicipalityName(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return '';
  return trimmed
    .split(/\s+/)
    .map((word, index) => capitalizeWord(word, index === 0))
    .join(' ');
}

/** Builds a deduplicated, sorted catalog of selectable ABS and municipality entries. */
export function buildSelectableLocations(
  areas: readonly AbsArea[],
  facilities: readonly HealthFacility[]
): { items: SelectableLocation[]; regions: string[] } {
  const items: SelectableLocation[] = [];
  const seenNames = new Set<string>();
  const regionSet = new Set<string>();

  for (const area of areas) {
    const region = area.healthRegionName.trim() || 'Catalunya';
    regionSet.add(region);
    seenNames.add(normalizeSearchText(area.name));
    items.push({
      id: `abs:${area.code}`,
      label: area.name,
      kind: 'abs',
      region,
      absCode: area.code,
      location: area.centroid
    });
  }

  for (const facility of facilities) {
    const muniRaw = facility.municipality.trim();
    const muniNorm = normalizeSearchText(muniRaw);
    if (!muniNorm || seenNames.has(muniNorm)) continue;
    seenNames.add(muniNorm);
    const matchedAbs = findAbsForPoint(facility.location, areas);
    const region =
      matchedAbs?.healthRegionName.trim() ||
      formatMunicipalityName(facility.comarca) ||
      'Catalunya';
    regionSet.add(region);
    items.push({
      id: `muni:${muniNorm}`,
      label: formatMunicipalityName(muniRaw),
      kind: 'municipality',
      region,
      location: facility.location
    });
  }

  items.sort((a, b) => a.label.localeCompare(b.label, 'ca'));
  const regions = Array.from(regionSet).sort((a, b) => a.localeCompare(b, 'ca'));
  return { items, regions };
}
