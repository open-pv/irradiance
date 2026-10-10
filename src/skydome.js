import { ang2pix, nside2npix, nside2pixarea, pix2ang } from "./healpix.js"

const PI = Math.PI
const DEG = 180 / PI

// Build per-pixel grid geometry (matches healpy pix2ang RING exactly).
export function buildHealpixGrid(nside) {
  const npix = nside2npix(nside)
  const pixels = []
  for (let i = 0; i < npix; i++) {
    const [theta, phiMath] = pix2ang(nside, i)
    const elevationRad = PI / 2 - theta
    // Navigation azimuth (N=0, E=90).
    const azNav = (PI / 2 - phiMath) % (2 * PI)
    const azNavDeg = (azNav < 0 ? azNav + 2 * PI : azNav) * DEG
    // Direction vector: East, North, Up (as in the notebooks).
    const el = elevationRad
    const vx = Math.cos(el) * Math.cos(phiMath) // East
    const vy = Math.cos(el) * Math.sin(phiMath) // North
    const vz = Math.sin(el) // Up
    pixels.push({
      elevation_rad: elevationRad,
      azimuth_nav_deg: azNavDeg,
      direction: [vx, vy, vz],
    })
  }
  return {
    nside,
    npix,
    pixel_solid_angle: nside2pixarea(nside),
    pixels,
  }
}

// Map a solar (zenith, azimuth_nav) to the RING pixel index (matches healpy).
export function sunPixel(grid, zenithDeg, azimuthNavDeg) {
  const elevationRad = (90 - zenithDeg) * (PI / 180)
  const azMathRad = ((90 - azimuthNavDeg) % 360) * (PI / 180)
  const theta = PI / 2 - elevationRad
  const clipped = Math.min(Math.max(theta, 1e-9), PI - 1e-9)
  return ang2pix(grid.nside, clipped, azMathRad)
}

// Compute the per-timestep radiance map (W/m^2/sr), length npix.
export function timestepRadianceMap({ dhi, dni, zenith, azimuth }, grid) {
  const map = new Float64Array(grid.npix)
  const dhiC = Math.max(0, dhi)
  const dniC = Math.max(0, dni)

  // Isotropic diffuse over all above-horizon pixels.
  if (dhiC > 0) {
    const L = dhiC / PI
    grid.pixels.forEach((p, i) => {
      if (p.elevation_rad > 1e-6) map[i] += L
    })
  }

  // Direct beam on the sun pixel (need NaN-safe daylight test).
  if (dniC > 0 && Number.isFinite(zenith) && zenith < 90) {
    const pix = sunPixel(grid, zenith, azimuth)
    if (grid.pixel_solid_angle > 1e-12) {
      map[pix] += dniC / grid.pixel_solid_angle
    }
  }
  return map
}

// Aggregate an annual dome. rows: { time, ghi, dhi, dni }; solar: precomputed
// per-row { zenith, azimuth }.
export function aggregateSkydome(rows, solarPositions, grid) {
  const npix = grid.npix
  const radianceAccumulator = new Float64Array(npix)

  const daylightIndices = []
  let totalGhi = 0

  for (let t = 0; t < rows.length; t++) {
    const r = rows[t]
    const sp = solarPositions[t]
    const isDaylight = sp.zenith < 90
    if (!isDaylight) continue

    daylightIndices.push(t)
    totalGhi += r.ghi

    const map = timestepRadianceMap(
      { dhi: r.dhi, dni: r.dni, zenith: sp.zenith, azimuth: sp.azimuth },
      grid,
    )
    for (let i = 0; i < npix; i++) radianceAccumulator[i] += map[i]
  }

  const totalTimesteps = rows.length
  const daylight = daylightIndices.length

  // Daylight-hour means (metadata).
  const avgGhiDaylight = daylight ? totalGhi / daylight : 0
  let avgDhiDaylight = 0
  let avgDniDaylight = 0
  for (const t of daylightIndices) {
    avgDhiDaylight += rows[t].dhi
    avgDniDaylight += rows[t].dni
  }
  avgDhiDaylight = daylight ? avgDhiDaylight / daylight : 0
  avgDniDaylight = daylight ? avgDniDaylight / daylight : 0

  // Per-pixel values: average over daylight, then the all-hours quirk
  // (multiply by daylight/total == divide by total_timesteps).
  const values = new Float64Array(npix)
  let maxAverageRadiance = 0
  for (let i = 0; i < npix; i++) {
    const averageRadiance = daylight ? radianceAccumulator[i] / daylight : 0
    if (averageRadiance > maxAverageRadiance)
      maxAverageRadiance = averageRadiance
    values[i] = averageRadiance * (daylight / totalTimesteps)
  }

  return {
    values,
    totalTimesteps,
    validTimesteps: rows.length,
    daylightTimesteps: daylight,
    totalGhiPeriod: totalGhi,
    averageGhiDaylight: avgGhiDaylight,
    averageDhiDaylight: avgDhiDaylight,
    averageDniDaylight: avgDniDaylight,
    maxAverageRadiance,
  }
}
