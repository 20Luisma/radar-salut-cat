import { describe, expect, it } from 'vitest';
import {
  aggregatePrimaryCareIndicators,
  buildAbsPopulationMap,
  classifyFacilityCategory,
  extractSchedule,
  normalizeAbsCode,
  parseAbsRow,
  parseDeaRow,
  parseFacilityRow
} from '../../src/domain/normalizers.js';

describe('domain normalizers', () => {
  it('normalizes ABS codes consistently', () => {
    expect(normalizeAbsCode('1')).toBe('001');
    expect(normalizeAbsCode('054')).toBe('054');
    expect(normalizeAbsCode('ABS-X')).toBe('ABS-X');
    expect(normalizeAbsCode('   ')).toBeNull();
    expect(normalizeAbsCode(undefined)).toBeNull();
  });

  it('parses ABS rows for MultiPolygon and Polygon geometries and rejects invalid rows', () => {
    const polyRow = {
      codi: '1',
      nom: 'Agramunt',
      codi_sector_sanitari: '6112',
      nom_sector_sanitari: 'Lleida Est',
      codi_regio_sanitaria: '61',
      nom_regio_sanitaria: 'Lleida',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [1.0, 41.7],
            [1.1, 41.7],
            [1.1, 41.8],
            [1.0, 41.8],
            [1.0, 41.7]
          ]
        ]
      }
    };
    const parsed = parseAbsRow(polyRow);
    expect(parsed?.code).toBe('001');
    expect(parsed?.geometry.type).toBe('MultiPolygon');
    expect(parsed?.centroid).toEqual({ lat: 41.75, lng: 1.05 });

    const multiRow = {
      ...polyRow,
      geometry: { type: 'MultiPolygon', coordinates: [polyRow.geometry.coordinates] }
    };
    expect(parseAbsRow(multiRow)?.code).toBe('001');
    expect(parseAbsRow({ codi: '', nom: 'Broken' })).toBeNull();
    expect(parseAbsRow({ codi: '2', nom: 'BadGeom', geometry: { type: 'Point', coordinates: [1, 2] } })).toBeNull();
    expect(
      parseAbsRow({
        ...polyRow,
        geometry: {
          type: 'Polygon',
          coordinates: [polyRow.geometry.coordinates[0], [[1.0, 41.7]]]
        }
      })
    ).toBeNull();
    expect(
      parseAbsRow({
        ...polyRow,
        geometry: {
          type: 'Polygon',
          coordinates: [[[200, 41.7], [1.1, 41.7], [1.1, 41.8], [1.0, 41.8]]]
        }
      })
    ).toBeNull();
    expect(
      parseAbsRow({
        ...polyRow,
        geometry: {
          type: 'MultiPolygon',
          coordinates: [polyRow.geometry.coordinates, [[[1, 2]]]]
        }
      })
    ).toBeNull();
  });

  it('builds ABS population maps and computes pct65Plus safely', () => {
    const map = buildAbsPopulationMap(
      [
        { abs_codi: '1', abs_nom: 'AGRAMUNT', rs_nom: 'LLEIDA', poblacio_total: '1000' },
        { abs_codi: '2', abs_nom: 'EMPTY', rs_nom: 'LLEIDA', sum_poblacio_oficial: '0' },
        { abs_codi: '', abs_nom: 'SKIP' }
      ],
      [{ abs_codi: '001', poblacio_65_mes: '250' }],
      2026
    );
    expect(map['001']?.pct65Plus).toBe(25);
    expect(map['002']?.pct65Plus).toBe(0);
    expect(Object.keys(map)).toEqual(['001', '002']);
  });

  it('aggregates Central de Resultats using exact n/d ratios for the latest year', () => {
    const summary = aggregatePrimaryCareIndicators('001', [
      { any: '2021', codi_indicador: 'APDG00601', indicador: 'Visites', nom_variable: 'n', sum_valor: '10' },
      { any: '2021', codi_indicador: 'APDG00601', indicador: 'Visites', nom_variable: 'd', sum_valor: '100' },
      { any: '2022', codi_indicador: 'APDG00601', indicador: 'Visites presencials', nom_variable: 'n', sum_valor: '75' },
      { any: '2022', codi_indicador: 'APDG00601', indicador: 'Visites presencials', nom_variable: 'd', sum_valor: '120' },
      { any: '2022', codi_indicador: 'APDG00101', indicador: 'Població assignada', nom_variable: 'ind_0', sum_valor: '5000' },
      { any: '2022', codi_indicador: 'APDG00401', indicador: 'Despesa contractació', nom_variable: 'ind_0', sum_valor: '1000000' },
      { any: '2022', codi_indicador: 'APDG00701', indicador: 'Missing numerator', nom_variable: 'd', sum_valor: '5000' },
      { any: '2022', codi_indicador: 'IGNORED', indicador: 'Ignore', nom_variable: 'ind_0', sum_valor: '99' }
    ]);
    expect(summary?.year).toBe(2022);
    expect(summary?.spendingPerCapitaEur).toBe(200);
    const presencials = summary?.indicators.find((item) => item.code === 'APDG00601');
    expect(presencials).toMatchObject({ unit: '%', value: 62.5, numerator: 75, denominator: 120 });
    expect(summary?.indicators.find((item) => item.code === 'APDG00701')).toBeUndefined();
    expect(aggregatePrimaryCareIndicators('001', [])).toBeNull();
  });

  it('aggregates pharmacy ratios using d2/d without multiplying by 100 and parses ESSENCIAL/digital KPIs', () => {
    const summary = aggregatePrimaryCareIndicators('001', [
      { any: '2022', codi_indicador: 'APEI00101', indicador: 'Despesa farmacèutica', nom_variable: 'n', sum_valor: '1836582.91' },
      { any: '2022', codi_indicador: 'APEI00101', indicador: 'Despesa farmacèutica', nom_variable: 'd2', sum_valor: '6499' },
      { any: '2022', codi_indicador: 'APEI00201', indicador: 'Receptes per persona', nom_variable: 'n', sum_valor: '133522' },
      { any: '2022', codi_indicador: 'APEI00201', indicador: 'Receptes per persona', nom_variable: 'd2', sum_valor: '6499' },
      { any: '2022', codi_indicador: 'APEI00301', indicador: 'Cost per pacient', nom_variable: 'n', sum_valor: '469310.84' },
      { any: '2022', codi_indicador: 'APEI00301', indicador: 'Cost per pacient', nom_variable: 'd', sum_valor: '2349' },
      { any: '2022', codi_indicador: 'APAD00301', indicador: 'Benzodiazepines', nom_variable: 'n', sum_valor: '299' },
      { any: '2022', codi_indicador: 'APAD00301', indicador: 'Benzodiazepines', nom_variable: 'd', sum_valor: '24346' },
      { any: '2022', codi_indicador: 'APAD00401', indicador: 'Antibiòtics', nom_variable: 'n', sum_valor: '1266' },
      { any: '2022', codi_indicador: 'APAD00401', indicador: 'Antibiòtics', nom_variable: 'd', sum_valor: '2327' },
      { any: '2022', codi_indicador: 'APEE00401', indicador: 'Tensió arterial', nom_variable: 'n', sum_valor: '4327' },
      { any: '2022', codi_indicador: 'APEE00401', indicador: 'Tensió arterial', nom_variable: 'd', sum_valor: '7308' },
      { any: '2022', codi_indicador: 'APTI00101', indicador: 'eConsulta', nom_variable: 'n', sum_valor: '13608' },
      { any: '2022', codi_indicador: 'APTI00101', indicador: 'eConsulta', nom_variable: 'd', sum_valor: '60982' },
      { any: '2022', codi_indicador: 'APTI00201', indicador: 'La Meva Salut', nom_variable: 'n', sum_valor: '3109' },
      { any: '2022', codi_indicador: 'APTI00201', indicador: 'La Meva Salut', nom_variable: 'd', sum_valor: '6499' }
    ]);
    const byCode = new Map(summary?.indicators.map((item) => [item.code, item]) ?? []);
    expect(byCode.get('APEI00101')).toMatchObject({ unit: '€', value: 282.59 });
    expect(byCode.get('APEI00201')).toMatchObject({ unit: 'Receptes', value: 20.55 });
    expect(byCode.get('APEI00301')).toMatchObject({ unit: '€', value: 199.79 });
    expect(byCode.get('APAD00301')).toMatchObject({ unit: '%', value: 1.23 });
    expect(byCode.get('APAD00401')).toMatchObject({ unit: '%', value: 54.4 });
    expect(byCode.get('APEE00401')).toMatchObject({ unit: '%', value: 59.21 });
    expect(byCode.get('APTI00101')).toMatchObject({ unit: '%', value: 22.31 });
    expect(byCode.get('APTI00201')).toMatchObject({ unit: '%', value: 47.84 });
  });

  it('classifies facility categories, extracts schedules, and parses facilities', () => {
    expect(classifyFacilityCategory("Salut|Centres sanitaris|1. Centres d'atenció primària (CAP)|")).toBe('cap');
    expect(classifyFacilityCategory('Salut|Centres sanitaris|2. Centres amb atenció continuada|')).toBe('cuap');
    expect(classifyFacilityCategory('Salut|Centres sanitaris|3. Hospitals|')).toBe('hospital');
    expect(classifyFacilityCategory('Salut|Centres sanitaris|4. Centres sociosanitaris|')).toBe('sociosanitari');
    expect(classifyFacilityCategory('Salut|Centres sanitaris|5. Centres de salut mental|')).toBe('salut_mental');
    expect(classifyFacilityCategory('Salut|Centres sanitaris|6. CAS|')).toBe('cas');
    expect(classifyFacilityCategory('Salut|Altre')).toBe('altre');

    expect(extractSchedule('Horari|dl. a dv. 8-20h|ds. 8-15h')).toBe('dl. a dv. 8-20h · ds. 8-15h');
    expect(extractSchedule('   ')).toBeNull();

    const facility = parseFacilityRow({
      idequipament: '101',
      alies: 'CAP Fallback',
      categoria: 'Salut|Centres sanitaris|1. CAP|',
      via: 'CR TEST, 1',
      cpostal: '08001',
      poblacio: 'BARCELONA',
      comarca: 'BARCELONES',
      telefon1: '930000000',
      propietats: 'Horari|8-20h',
      localitzacio: { type: 'Point', coordinates: [2.17, 41.39] }
    });
    expect(facility?.name).toBe('CAP Fallback');
    expect(facility?.location).toEqual({ lat: 41.39, lng: 2.17 });
    expect(parseFacilityRow({ idequipament: '102', nom: 'NoGeo' })).toBeNull();
  });

  it('parses DEA rows strictly excluding the personal titular field (GDPR)', () => {
    const rawRow = {
      numero_inscripcio: '8637',
      nom_centre: '',
      tipus_via: 'Avinguda',
      nom_via: 'Telecabina',
      numero_via: 's/n',
      codi_postal: '17538',
      municipi: 'Alp',
      comarca: 'Cerdanya',
      provincia: 'Girona',
      latitud: '42.37255728',
      longitud: '1.886549072',
      titular: 'PERSONA PARTICULAR SECRETA'
    };

    const device = parseDeaRow(rawRow);
    expect(device).not.toBeNull();
    expect(device?.centerName).toBe('Equipament / Espai públic');
    expect(device?.address).toBe('Avinguda Telecabina, s/n');
    expect(Object.prototype.hasOwnProperty.call(device, 'titular')).toBe(false);
    expect(JSON.stringify(device)).not.toContain('PERSONA PARTICULAR SECRETA');
    expect(parseDeaRow({ numero_inscripcio: '1' })).toBeNull();
  });
});
