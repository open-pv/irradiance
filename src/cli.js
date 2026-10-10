#!/usr/bin/env node
// Command-line entry point for the sky-dome builder.
// skydome <lat> <lon> [--tilt 30] [--azimuth 180] [--albedo 0.2] [--nside 4] [-o out.json]

import { fetchTMY } from './pvgis.js';
import { getSolarPosition } from './solar.js';
import { buildHealpixGrid, buildSurfaceGeometry, aggregateSkydome } from './skydome.js';
import { buildSkydomeJSON, writeSkydome } from './output.js';

function usage() {
  return `Usage: skydome <lat> <lon> [options]

Options:
  --tilt <deg>     surface tilt from horizontal (default 30)
  --azimuth <deg>  surface azimuth, N=0 E=90 (default 180, facing south)
  --albedo <n>     ground albedo (default 0.2; POA uses sky-only, matches notebooks)
  --nside <n>      HEALPix nside (default 4)
  -o, --output <p> output JSON path (default: irradiance_<lat>_<lon>_yearly.json)
  -h, --help       show this help`;
}

function parseArgs(argv) {
  const args = { tilt: 30, azimuth: 180, albedo: 0.2, nside: 4, output: null, lat: null, lon: null };
  const positionals = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    switch (a) {
      case '--tilt': args.tilt = parseFloat(next()); break;
      case '--azimuth': args.azimuth = parseFloat(next()); break;
      case '--albedo': args.albedo = parseFloat(next()); break;
      case '--nside': args.nside = parseInt(next(), 10); break;
      case '-o': case '--output': args.output = next(); break;
      case '-h': case '--help': args.help = true; break;
      default:
        if (a.startsWith('-')) throw new Error(`Unknown option: ${a}`);
        positionals.push(a);
    }
  }
  if (positionals.length >= 1) args.lat = parseFloat(positionals[0]);
  if (positionals.length >= 2) args.lon = parseFloat(positionals[1]);
  return args;
}

function validate(args) {
  if (!Number.isFinite(args.lat) || args.lat < -90 || args.lat > 90)
    throw new Error('lat must be a number in [-90, 90]');
  if (!Number.isFinite(args.lon) || args.lon < -180 || args.lon > 180)
    throw new Error('lon must be a number in [-180, 180]');
  if (!Number.isInteger(args.nside) || args.nside < 1 || args.nside > 1024 || (args.nside & (args.nside - 1)) !== 0)
    throw new Error('nside must be a power of 2 in [1, 1024]');
  if (!Number.isFinite(args.tilt) || args.tilt < 0 || args.tilt > 90)
    throw new Error('tilt must be in [0, 90]');
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help) {
    console.log(usage());
    return 0;
  }
  validate(args);
  if (args.output == null) args.output = `irradiance_${args.lat}_${args.lon}_yearly.json`;

  console.log(`Fetching PVGIS TMY at (${args.lat}, ${args.lon})...`);
  const input = await fetchTMY(args.lat, args.lon);

  console.log(`Computing solar position for ${input.rows.length} hours...`);
  const solarPositions = input.rows.map((r) => getSolarPosition(r.time, args.lat, args.lon));

  console.log(`Building nside=${args.nside} sky dome...`);
  const grid = buildHealpixGrid(args.nside);
  const surfaceGeom = buildSurfaceGeometry(args.tilt, args.azimuth, grid);
  const result = aggregateSkydome(input.rows, solarPositions, grid, surfaceGeom);

  const json = buildSkydomeJSON(input, grid, result, args);
  writeSkydome(args.output, json);

  console.log(
    `Wrote ${json.data.length} pixels to ${args.output} ` +
      `(${result.daylightTimesteps} daylight hours of ${result.totalTimesteps})`
  );
  return 0;
}
