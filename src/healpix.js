// HEALPix RING scheme for the sky dome grid.
// Direct ports of the canonical HEALPix C operators (chealpix.c):
//   pix2ang_ring  -> pixel -> (theta=colatitude, phi), RING scheme
//   ang2pix_ring  -> (theta, phi) -> pixel, RING scheme
// These reproduce healpy's hp.pix2ang / hp.ang2pix (nest=False) exactly, so the
// above-horizon pixel geometry and the sun->pixel mapping match the reference
// sky-dome files (nside=4 => 192 pixels, 88 above horizon).
// Source: HEALPix basic operators, Gorski et al. (2005), GPL licensed ports.

const PI = Math.PI;
const TWOPI = 2 * Math.PI;
const PIOVER2 = 0.5 * Math.PI;

export function nside2npix(nside) {
  return 12 * nside * nside;
}

// Solid angle of a single pixel (steradians) = 4*pi / npix.
export function nside2pixarea(nside) {
  return (4 * PI) / nside2npix(nside);
}

// --- pix2ang_ring ---

export function pix2ang(nside, ipix) {
  const npix = 12 * nside * nside;
  const ipix1 = ipix + 1;
  const nl2 = 2 * nside;
  const nl4 = 4 * nside;
  const ncap = 2 * nside * (nside - 1); // pixels in each polar cap (0 for nside=1)
  const fact1 = 1.5 * nside;
  const fact2 = 3.0 * nside * nside;

  let iring, iphi, theta, phi;

  if (ipix1 <= ncap) {
    // North polar cap.
    const hip = ipix1 / 2;
    const fihip = Math.floor(hip);
    iring = Math.floor(Math.sqrt(hip - Math.sqrt(fihip))) + 1; // counted from North pole
    iphi = ipix1 - 2 * iring * (iring - 1);
    theta = Math.acos(1 - (iring * iring) / fact2);
    phi = (iphi - 0.5) * PI / (2 * iring);
  } else if (ipix1 <= nl2 * (5 * nside + 1)) {
    // Equatorial region.
    const ip = ipix1 - ncap - 1;
    iring = Math.floor(ip / nl4) + nside; // counted from North pole
    iphi = (ip % nl4) + 1;
    const fodd = 0.5 * (1 + ((iring + nside) % 2)); // 1 if iring+nside odd, 1/2 otherwise
    theta = Math.acos((nl2 - iring) / fact1);
    phi = (iphi - fodd) * PI / (2 * nside);
  } else {
    // South polar cap.
    const ip = npix - ipix1 + 1;
    const hip = ip / 2;
    const fihip = Math.floor(hip);
    iring = Math.floor(Math.sqrt(hip - Math.sqrt(fihip))) + 1; // counted from South pole
    iphi = 4 * iring + 1 - (ip - 2 * iring * (iring - 1));
    theta = Math.acos(-1 + (iring * iring) / fact2);
    phi = (iphi - 0.5) * PI / (2 * iring);
  }

  // Normalize phi into [0, 2pi).
  if (phi < 0) phi += TWOPI;
  if (phi >= TWOPI) phi -= TWOPI;
  return [theta, phi];
}

// --- ang2pix_ring ---

export function ang2pix(nside, theta, phi) {
  const nl2 = 2 * nside;
  const nl4 = 4 * nside;
  const ncap = nl2 * (nside - 1); // pixels in the north polar cap
  const npix = 12 * nside * nside;
  const z0 = 2.0 / 3.0;

  const z = Math.cos(theta);
  const za = Math.abs(z);
  if (phi >= TWOPI) phi -= TWOPI;
  if (phi < 0) phi += TWOPI;
  const tt = phi / PIOVER2; // in [0,4)

  let ipix1;
  if (za <= z0) {
    // Equatorial region.
    const jp = Math.floor(nside * (0.5 + tt - z * 0.75)); // ascending edge line index
    const jm = Math.floor(nside * (0.5 + tt + z * 0.75)); // descending edge line index
    const ir = nside + 1 + jp - jm; // in {1,2n+1}
    const kshift = ir % 2 === 0 ? 1 : 0; // 1 if ir even, 0 otherwise
    let ip = Math.floor((jp + jm - nside + kshift + 1) / 2) + 1; // in {1,4n}
    if (ip > nl4) ip -= nl4;
    ipix1 = ncap + nl4 * (ir - 1) + ip;
  } else {
    // Polar cap.
    const tp = tt - Math.floor(tt); // MOD(tt,1)
    const tmp = Math.sqrt(3 * (1 - za));
    const jp = Math.floor(nside * tp * tmp); // increasing edge line index
    const jm = Math.floor(nside * (1 - tp) * tmp); // decreasing edge line index
    const ir = jp + jm + 1; // ring number counted from the closest pole
    let ip = Math.floor(tt * ir) + 1; // in {1,4*ir}
    if (ip > 4 * ir) ip -= 4 * ir;
    ipix1 = 2 * ir * (ir - 1) + ip;
    if (z <= 0) {
      ipix1 = npix - 2 * ir * (ir + 1) + ip;
    }
  }
  return ipix1 - 1; // in {0, npix-1}
}
