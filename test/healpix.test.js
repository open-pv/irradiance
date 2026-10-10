// Unit tests for the HEALPix grid (RING scheme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { nside2npix, nside2pixarea, pix2ang, ang2pix } from '../src/healpix.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ref = JSON.parse(readFileSync(join(__dirname, 'data/irradiance_50.0_10.0_2018_yearly.json'), 'utf8'));

test('nside=4 has 192 pixels with the reference solid angle', () => {
  assert.equal(nside2npix(4), 192);
  assert.ok(Math.abs(nside2pixarea(4) - 0.06544984694978735) < 1e-15);
});

test('pix2ang round-trips through ang2pix for every pixel center', () => {
  const nside = 4;
  for (let i = 0; i < nside2npix(nside); i++) {
    const [theta, phi] = pix2ang(nside, i);
    assert.equal(ang2pix(nside, theta, phi), i, `pixel ${i} round-trip`);
  }
});

test('above-horizon pixel geometry matches the reference file exactly (set and order)', () => {
  const nside = 4;
  const above = [];
  for (let i = 0; i < nside2npix(nside); i++) {
    const [theta, phi] = pix2ang(nside, i);
    const elevation = 90 - (theta * 180) / Math.PI;
    if (elevation > 1e-6) {
      const azNav = (90 - (phi * 180) / Math.PI + 360) % 360;
      above.push([Math.round(elevation * 100) / 100, Math.round(azNav * 100) / 100]);
    }
  }
  const refPix = ref.data.map((e) => [e.altitude_deg, e.azimuth_deg]);
  assert.equal(above.length, 88);
  assert.deepEqual(above, refPix, 'geometry set + HEALPix ring order must match reference');
});
