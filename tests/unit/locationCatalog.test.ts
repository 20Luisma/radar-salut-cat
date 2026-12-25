import { describe, expect, it } from 'vitest';
import {
  buildSelectableLocations,
  extractEapNeighborhood,
  formatEapDisplayName,
  humanizeAbsLabel,
  resolveAbsLocationMeta
} from '../../src/application/locationCatalog.js';
import { computeBboxCentroid, computeMultiPolygonBbox } from '../../src/domain/geo.js';
import type { AbsArea, GeoJsonMultiPolygon, HealthFacility } from '../../src/domain/types.js';

function makeArea(code: string, name: string, region: string, lat: number, lng: number): AbsArea {
  const geometry: GeoJsonMultiPolygon = {
    type: 'MultiPolygon',
    coordinates: [
      [
        [
          [lng - 0.01, lat - 0.01],
          [lng + 0.01, lat - 0.01],
          [lng + 0.01, lat + 0.01],
          [lng - 0.01, lat + 0.01],
          [lng - 0.01, lat - 0.01]
        ]
      ]
    ]
  };
  const bbox = computeMultiPolygonBbox(geometry);
  return {
    code,
    name,
    healthSectorCode: '100',
    healthSectorName: region,
    healthRegionCode: '78',
    healthRegionName: region,
    geometry,
    centroid: computeBboxCentroid(bbox),
    bbox
  };
}

function makeFacility(id: string, municipality: string, lat: number, lng: number): HealthFacility {
  return {
    id,
    name: `CAP ${municipality}`,
    category: 'cap',
    rawCategory: 'Salut|Atenció primària|CAP',
    address: 'Carrer Test 1',
    municipality,
    comarca: 'Barcelonès',
    postalCode: '08001',
    phone: '930000000',
    schedule: '08:00-20:00',
    location: { lat, lng },
    updatedAt: null
  };
}

describe('locationCatalog grouping and humanization', () => {
  it('parses EAP display names including single-letter codes and abbreviations', () => {
    expect(formatEapDisplayName('EAP Barcelona 1A - Barceloneta')).toBe('Barcelona — Barceloneta');
    expect(formatEapDisplayName('EAP Terrassa A - Sant Llàtzer')).toBe('Terrassa — Sant Llàtzer');
    expect(formatEapDisplayName('EAP Sta. Coloma Gramenet 1 - Can Mariner')).toBe(
      'Sta. Coloma Gramenet — Can Mariner'
    );
    expect(extractEapNeighborhood('EAP Terrassa A - Sant Llàtzer')).toBe('Sant Llàtzer');
    expect(extractEapNeighborhood('EAP Barcelona - Sardenya')).toBe('Sardenya');
    expect(extractEapNeighborhood('   ')).toBe('');
  });

  it('preserves official municipality names when humanizing cryptic ABS labels', () => {
    expect(
      humanizeAbsLabel('Santa Coloma de Gramenet - 1', [], 'EAP Sta. Coloma Gramenet 1 - Can Mariner')
    ).toBe('Santa Coloma de Gramenet — Can Mariner');
    expect(humanizeAbsLabel('Terrassa - A', [], 'EAP Terrassa A - Sant Llàtzer')).toBe(
      'Terrassa — Sant Llàtzer'
    );
    expect(resolveAbsLocationMeta("L'Hospitalet de Llobregat - 01 Centre", [])).toEqual({
      municipality: "L'Hospitalet de Llobregat",
      neighborhood: 'Centre',
      label: "L'Hospitalet de Llobregat — Centre"
    });
    expect(resolveAbsLocationMeta('Alfarràs - Almenar', [])).toEqual({
      municipality: 'Alfarràs - Almenar',
      label: 'Alfarràs - Almenar'
    });
  });

  it('groups multi-ABS municipalities without duplicate muni entries and keeps rural multi-town ABS intact', () => {
    const areas = [
      makeArea('016', 'Barcelona - 01A', 'Barcelona Ciutat', 41.379, 2.189),
      makeArea('051', 'Barcelona - 07A', 'Barcelona Ciutat', 41.417, 2.164),
      makeArea('150', "L'Hospitalet de Llobregat - 01 Centre", 'Barcelona Metropolitana Sud', 41.36, 2.1),
      makeArea('151', "L'Hospitalet de Llobregat - 02 Sant Josep", 'Barcelona Metropolitana Sud', 41.365, 2.11),
      makeArea('003', 'Alfarràs - Almenar', 'Lleida', 41.82, 0.57)
    ];
    const facilities = [
      makeFacility('f1', 'BARCELONA', 41.379, 2.189),
      makeFacility('f2', "L'HOSPITALET DE LLOBREGAT", 41.36, 2.1)
    ];
    const names = {
      '016': 'EAP Barcelona 1A - Barceloneta',
      '051': 'EAP Barcelona 7A - Sanllehy'
    };

    const result = buildSelectableLocations(areas, facilities, names);
    expect(result.items.some((i) => i.id === 'muni:barcelona')).toBe(false);
    expect(result.items.some((i) => i.id === "muni:l'hospitalet de llobregat")).toBe(false);

    const bcnEntries = result.items.filter((i) => i.municipality === 'Barcelona');
    expect(bcnEntries).toHaveLength(2);
    expect(bcnEntries.map((i) => i.neighborhood)).toEqual(['Barceloneta', 'Sanllehy']);

    const lhEntries = result.items.filter((i) => i.municipality === "L'Hospitalet de Llobregat");
    expect(lhEntries).toHaveLength(2);
    expect(lhEntries.map((i) => i.neighborhood)).toEqual(['Centre', 'Sant Josep']);

    const rural = result.items.find((i) => i.id === 'abs:003');
    expect(rural?.municipality).toBe('Alfarràs - Almenar');
    expect(rural?.neighborhood).toBeUndefined();
  });
});
