/**
 * Rounds a coordinate to 2 decimals (about 1 km) before it leaves the device:
 * weather does not change inside a kilometer, and a house-level point should
 * not be sent (#94). A value that rounds to zero is sent as `0.00`, never
 * `-0.00`.
 */
export function coarseCoordinate(value: number): string {
  // Half away from zero, symmetric for negative longitudes. Float noise (1.005
  // rounds to 1.00) does not matter at 1 km.
  const rounded = (Math.sign(value) * Math.round(Math.abs(value) * 100)) / 100;
  return (Object.is(rounded, -0) ? 0 : rounded).toFixed(2);
}
