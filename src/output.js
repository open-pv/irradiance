// Assemble the final { data, metadata } object and write it to disk.
// data[] is the above-horizon pixel subset in HEALPix RING order (matches the
// reference file); values rounded to the reference precision (angles 2 dp,
// radiance 3 dp).

import { writeFileSync } from 'node:fs';

export function buildSkydomeJSON(input, grid, result, config) {
  const { rows, meta: pvgis } = input;

  const data = []
  for (let i = 0; i < grid.npix; i++) {
    const p = grid.pixels[i];
    if (p.elevation_rad > 1e-6) {
      data.push({
        altitude_deg: round(p.elevation_rad * (180 / Math.PI), 2),
        azimuth_deg: round(p.azimuth_nav_deg, 2),
        average_radiance_W_m2_sr: round(result.values[i], 3),
      });
    }
  }

  return {
    data,
    metadata: {
      nside: grid.nside,
      latitude: config.lat,
      longitude: config.lon,
      total_timesteps_in_period: result.totalTimesteps,
      valid_timesteps_for_aggregation: result.validTimesteps,
      daylight_timesteps_processed: result.daylightTimesteps,
      total_ghi_period: result.totalGhiPeriod,
      average_ghi_daylight: result.averageGhiDaylight,
      average_dhi_daylight: result.averageDhiDaylight,
      average_dni_daylight: result.averageDniDaylight,
      average_poa_daylight: result.averagePoaDaylight,
      max_average_radiance: result.maxAverageRadiance,
      pixel_solid_angle: grid.pixel_solid_angle,
      surface_tilt_deg: config.tilt,
      surface_azimuth_deg: config.azimuth,
      albedo: config.albedo,
      start_date: pvgis.start_date,
      end_date: pvgis.end_date,
      // PVGIS provenance.
      elevation: pvgis.elevation,
      radiation_db: pvgis.radiation_db,
      meteo_db: pvgis.meteo_db,
      months_selected: pvgis.months_selected,
      source: 'PVGIS-TMY',
    },
  };
}

export function writeSkydome(path, obj) {
  writeFileSync(path, JSON.stringify(obj, null, 2) + '\n', 'utf8');
}

function round(v, dp) {
  const f = 10 ** dp;
  return Math.round(v * f) / f;
}
