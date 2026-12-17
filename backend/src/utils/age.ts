/**
 * Exact UTC age calculation checking whether a date-of-birth meets the 18+ minimum age rule.
 */
export function calculateAgeUtc(dob: Date, referenceDate: Date = new Date()): number {
  let age = referenceDate.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = referenceDate.getUTCMonth() - dob.getUTCMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && referenceDate.getUTCDate() < dob.getUTCDate())
  ) {
    age -= 1;
  }
  return age;
}

export function isAtLeast18(dob: Date, referenceDate: Date = new Date()): boolean {
  if (Number.isNaN(dob.getTime()) || dob.getTime() > referenceDate.getTime()) {
    return false;
  }
  return calculateAgeUtc(dob, referenceDate) >= 18;
}
