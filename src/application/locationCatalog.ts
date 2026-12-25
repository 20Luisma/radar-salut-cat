import { findAbsForPoint } from '../domain/geo.js';
import type { AbsArea, GeoPoint, HealthFacility } from '../domain/types.js';
import { normalizeSearchText } from './locationSearch.js';

export interface SelectableLocation {
  id: string;
  label: string;
  municipality: string;
  neighborhood?: string;
  kind: 'abs' | 'municipality';
  region: string;
  absCode?: string;
  location: GeoPoint;
}

export interface AbsLocationMeta {
  municipality: string;
  neighborhood?: string;
  label: string;
}

const LOWERCASE_PARTICLES = new Set(['de', 'del', 'dels', 'i', 'el', 'la', 'els', 'les']);
const CRYPTIC_ABS_SUFFIX = /\s-\s*(?:\d{1,2}[A-Z]?|[A-Z])$/i;
const NUMBERED_ABS_SPLIT = /^(.+?)\s+-\s+\d{1,2}[A-Z]?\s+(.+)$/i;
const EAP_PREFIX_PATTERN = /^eap\s+/i;
const EAP_CODE_SPLIT = /^(.+?)\s+(?:\d{1,2}[A-Z]?|[A-Z])\s*-\s*(.+)$/i;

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

/** Extracts the neighborhood/team suffix from an official EAP label. */
export function extractEapNeighborhood(rawEap: string): string {
  const cleaned = rawEap.trim().replace(EAP_PREFIX_PATTERN, '').replace(/\s+/g, ' ').trim();
  if (cleaned.length === 0) return '';
  const match = cleaned.match(EAP_CODE_SPLIT);
  if (match && match[2]) {
    return match[2].trim();
  }
  const dashIdx = cleaned.indexOf(' - ');
  if (dashIdx > 0) {
    return cleaned.slice(dashIdx + 3).trim();
  }
  return cleaned;
}

/** Converts official EAP labels like `EAP Barcelona 1A - Barceloneta` into `Barcelona — Barceloneta`. */
export function formatEapDisplayName(rawEap: string): string {
  const cleaned = rawEap.trim().replace(EAP_PREFIX_PATTERN, '').replace(/\s+/g, ' ').trim();
  if (cleaned.length === 0) return '';
  const match = cleaned.match(EAP_CODE_SPLIT);
  if (match && match[1] && match[2]) {
    return `${match[1].trim()} — ${match[2].trim()}`;
  }
  return cleaned;
}

/** Detects cryptic municipal ABS suffixes such as `Barcelona - 07D` or `Sabadell - 3B`. */
export function isCrypticAbsName(name: string): boolean {
  return CRYPTIC_ABS_SUFFIX.test(name.trim());
}

function pickCapNeighborhood(capNames: readonly string[]): string {
  if (capNames.length === 0) return '';
  const unique = Array.from(new Set(capNames.map((n) => n.trim()).filter(Boolean)));
  if (unique.length === 0) return '';
  unique.sort((a, b) => {
    const aCap = /^cap\b/i.test(a) ? 0 : 1;
    const bCap = /^cap\b/i.test(b) ? 0 : 1;
    return aCap - bCap || a.localeCompare(b, 'ca');
  });
  return unique.slice(0, 2).join(' / ');
}

/** Resolves canonical municipality, optional neighborhood, and display label for an ABS. */
export function resolveAbsLocationMeta(
  areaName: string,
  capNames: readonly string[],
  eapDisplayName?: string
): AbsLocationMeta {
  const trimmed = areaName.trim();
  if (isCrypticAbsName(trimmed)) {
    const city = trimmed.replace(CRYPTIC_ABS_SUFFIX, '').trim();
    const fromEap = eapDisplayName ? extractEapNeighborhood(eapDisplayName) : '';
    const neighborhood = fromEap || pickCapNeighborhood(capNames);
    if (neighborhood.length > 0) {
      return { municipality: city, neighborhood, label: `${city} — ${neighborhood}` };
    }
    return { municipality: city, label: trimmed };
  }

  const numbered = trimmed.match(NUMBERED_ABS_SPLIT);
  if (numbered && numbered[1] && numbered[2]) {
    const city = numbered[1].trim();
    const neighborhood = numbered[2].trim();
    return { municipality: city, neighborhood, label: `${city} — ${neighborhood}` };
  }

  return { municipality: trimmed, label: trimmed };
}

/** Replaces cryptic ABS suffixes with the official EAP neighborhood name or CAP name(s). */
export function humanizeAbsLabel(
  areaName: string,
  capNames: readonly string[],
  eapDisplayName?: string
): string {
  return resolveAbsLocationMeta(areaName, capNames, eapDisplayName).label;
}

/** Builds a deduplicated, sorted catalog of selectable ABS and municipality entries. */
export function buildSelectableLocations(
  areas: readonly AbsArea[],
  facilities: readonly HealthFacility[],
  absDisplayNames: Readonly<Record<string, string>> = {}
): { items: SelectableLocation[]; regions: string[] } {
  const items: SelectableLocation[] = [];
  const seenNames = new Set<string>();
  const regionSet = new Set<string>();
  const capsByAbs = new Map<string, string[]>();
  const matchedAbsByFacility = new Map<string, AbsArea | null>();

  for (const facility of facilities) {
    const matchedAbs = findAbsForPoint(facility.location, areas);
    matchedAbsByFacility.set(facility.id, matchedAbs);
    if (matchedAbs && facility.category === 'cap') {
      const list = capsByAbs.get(matchedAbs.code) ?? [];
      list.push(facility.name);
      capsByAbs.set(matchedAbs.code, list);
    }
  }

  for (const area of areas) {
    const region = area.healthRegionName.trim() || 'Catalunya';
    regionSet.add(region);
    const eapName = Object.hasOwn(absDisplayNames, area.code)
      ? absDisplayNames[area.code]
      : undefined;
    const meta = resolveAbsLocationMeta(area.name, capsByAbs.get(area.code) ?? [], eapName);
    seenNames.add(normalizeSearchText(area.name));
    seenNames.add(normalizeSearchText(meta.municipality));
    const entry: SelectableLocation = {
      id: `abs:${area.code}`,
      label: meta.label,
      municipality: meta.municipality,
      kind: 'abs',
      region,
      absCode: area.code,
      location: area.centroid
    };
    if (meta.neighborhood) {
      entry.neighborhood = meta.neighborhood;
    }
    items.push(entry);
  }

  for (const facility of facilities) {
    const muniRaw = facility.municipality.trim();
    const muniNorm = normalizeSearchText(muniRaw);
    if (!muniNorm || seenNames.has(muniNorm)) continue;
    seenNames.add(muniNorm);
    const matchedAbs = matchedAbsByFacility.get(facility.id) ?? null;
    const region =
      matchedAbs?.healthRegionName.trim() ||
      formatMunicipalityName(facility.comarca) ||
      'Catalunya';
    regionSet.add(region);
    const label = formatMunicipalityName(muniRaw);
    items.push({
      id: `muni:${muniNorm}`,
      label,
      municipality: label,
      kind: 'municipality',
      region,
      location: facility.location
    });
  }

  items.sort((a, b) => a.label.localeCompare(b.label, 'ca'));
  const regions = Array.from(regionSet).sort((a, b) => a.localeCompare(b, 'ca'));
  return { items, regions };
}
