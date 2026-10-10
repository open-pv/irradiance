// Solar position (apparent zenith + azimuth, N=0 E=90) per timestamp.
// Delegates to suncalc (Meeus-based, validated v. JPL/USNO, ~0.08 deg) rather
// than a hand-rolled NOAA port. Input times are UTC (PVGIS returns UTC).
import { getPosition } from 'suncalc';

export function getSolarPosition(date, lat, lon) {
  const { altitude, azimuth } = getPosition(date, lat, lon);
  // suncalc azimuth is north-based clockwise (N=0 E=90) — same convention;
  // convert apparent altitude to zenith.
  return { zenith: 90 - altitude, azimuth };
}
