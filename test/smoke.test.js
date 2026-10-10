// Offline end-to-end against the cached PVGIS fixture: schema + physics checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseTMY } from '../src/pvgis.js';
import { getSolarPosition } from '../src/solar.js';
import { buildHealpixGrid, buildSurfaceGeometry, aggregateSkydome } from '../src/skydome.js';
import { buildSkydomeJSON } from '../src/output.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(readFileSync(join(__dirname, 'fixtures/tmy_50.0_10.0.json'), 'utf8'));
const ref = JSON.parse(readFileSync(join(__dirname, 'data/irradiance_50.0_10.0_2018_yearly.json'), 'utf8'));

const cfg = { lat: 50, lon: 10, tilt: 30, azimuth: 180, albedo: 0.2, nside: 4 };

test('pipeline runs offline from fixture and yields a complete skydome', () => {
  const input = parseTMY(fixture);
  assert.equal(input.rows.length, 8760);
  const solar = input.rows.map((r) => getSolarPosition(r.time, cfg.lat, cfg.lon));
  const grid = buildHealpixGrid(cfg.nside);
  const geom = buildSurfaceGeometry(cfg.tilt, cfg.azimuth, grid);
  const result = aggregateSkydome(input.rows, solar, grid, geom);
  const out = buildSkydomeJSON(input, grid, result, cfg);

  // Schema.
  assert.deepEqual(Object.keys(out), ['data', 'metadata']);
  assert.equal(out.data.length, 88);
  for (const e of out.data) {
    assert.deepEqual(Object.keys(e).sort(), [
      'altitude_deg',
      'average_radiance_W_m2_sr',
      'azimuth_deg',
    ]);
  }

  // Geometry matches the reference exactly (set + ring order).
  const mine = out.data.map((e) => [e.altitude_deg, e.azimuth_deg]);
  assert.deepEqual(mine, ref.data.map((e) => [e.altitude_deg, e.azimuth_deg]));

  // Metadata.
  const m = out.metadata;
  assert.equal(m.total_timesteps_in_period, 8760);
  assert.equal(m.valid_timesteps_for_aggregation, 8760);
  assert.ok(m.daylight_timesteps_processed > 0);
  assert.equal(m.pixel_solid_angle, grid.pixel_solid_angle);
  assert.equal(m.source, 'PVGIS-TMY');

  // Physics self-check: integrating avg radiance over the dome recovers GHI.
  // Integral of L*cos(zenith)*solid across the dome == total_ghi_period/8760.
  let integral = 0;
  for (const e of out.data) {
    integral += e.average_radiance_W_m2_sr * Math.sin((e.altitude_deg * Math.PI) / 180) * m.pixel_solid_angle;
  }
  const target = m.total_ghi_period / m.total_timesteps_in_period;
  const rel = Math.abs(integral - target) / target;
  assert.ok(rel < 0.05, `radiance integral ${integral} vs target ${target} (rel ${rel})`);
});
