// Skydome physics tests: isotropic diffuse, direct beam, and the all-hours quirk.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHealpixGrid, buildSurfaceGeometry, timestepRadianceMap, aggregateSkydome, sunPixel } from '../src/skydome.js';
import { getSolarPosition } from '../src/solar.js';

const grid = buildHealpixGrid(4);
const above = [];
for (let i = 0; i < grid.npix; i++) if (grid.pixels[i].elevation_rad > 1e-6) above.push(i);

test('isotropic diffuse sets every above-horizon pixel to DHI/pi', () => {
  const map = timestepRadianceMap({ ghi: 100, dhi: 100, dni: 0, zenith: 45, azimuth: 180 }, grid);
  const expected = 100 / Math.PI;
  for (const i of above) assert.ok(Math.abs(map[i] - expected) < 1e-9);
  // Below-horizon pixels stay zero.
  for (let i = 0; i < grid.npix; i++) {
    if (grid.pixels[i].elevation_rad <= 1e-6) assert.equal(map[i], 0);
  }
});

test('direct beam lands on exactly one above-horizon pixel as DNI/solid_angle', () => {
  const map = timestepRadianceMap({ ghi: 80, dhi: 0, dni: 80, zenith: 60, azimuth: 180 }, grid);
  const nonzero = [];
  for (let i = 0; i < grid.npix; i++) if (map[i] > 0) nonzero.push(i);
  assert.equal(nonzero.length, 1, 'only the sun pixel is lit');
  assert.ok(Math.abs(map[nonzero[0]] - 80 / grid.pixel_solid_angle) < 1e-9);
  // The sun pixel found via ang2pix is above the horizon.
  assert.ok(above.includes(nonzero[0]));
});

test('single daylight hour produces values of DHI/pi (all-hours quirk = 1/1)', () => {
  const rows = [{ time: new Date('2018-07-15T12:00:00Z'), ghi: 100, dhi: 100, dni: 0 }];
  const solar = [getSolarPosition(rows[0].time, 50, 10)];
  const geom = buildSurfaceGeometry(30, 180, grid);
  const r = aggregateSkydome(rows, solar, grid, geom);
  assert.equal(r.totalTimesteps, 1);
  assert.equal(r.daylightTimesteps, 1);
  for (const i of above) assert.ok(Math.abs(r.values[i] - 100 / Math.PI) < 1e-9);
});

test('isotropic dome integrates to DHI (GHI without beam)', () => {
  // Integral of (DHI/pi)*cos(zenith) over the dome ≈ DHI. Coarse grid ~ few %.
  const rows = [{ time: new Date('2018-07-15T12:00:00Z'), ghi: 100, dhi: 100, dni: 0 }];
  const solar = [getSolarPosition(rows[0].time, 50, 10)];
  const geom = buildSurfaceGeometry(30, 180, grid);
  const r = aggregateSkydome(rows, solar, grid, geom);
  let integral = 0;
  for (let i = 0; i < grid.npix; i++) {
    if (r.values[i] > 0) {
      integral += r.values[i] * Math.sin(grid.pixels[i].elevation_rad) * grid.pixel_solid_angle;
    }
  }
  assert.ok(Math.abs(integral - 100) / 100 < 0.05, `integral ${integral} vs 100`);
});

test('sunPixel is stable and above horizon for a daytime sun', () => {
  const sp = getSolarPosition(new Date('2018-07-15T12:00:00Z'), 50, 10);
  const pix = sunPixel(grid, sp.zenith, sp.azimuth);
  assert.ok(above.includes(pix), 'daytime sun pixel must be above horizon');
});
