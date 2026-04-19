/**
 * Normalizes Nigerian mobile input to E.164 for Blue Personal auth (+234…).
 * Examples: 07037413090 → +2347037413090, 7037413090 → +2347037413090
 */
export function normalizeNigerianPhoneForApi(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    return '';
  }

  const digits = trimmed.replace(/\D/g, '');
  if (!digits) {
    return trimmed;
  }

  if (digits.startsWith('234') && digits.length === 13) {
    return `+${digits}`;
  }

  if (digits.length === 11 && digits.startsWith('0')) {
    return `+234${digits.slice(1)}`;
  }

  if (digits.length === 10) {
    return `+234${digits}`;
  }

  if (digits.startsWith('234')) {
    return `+${digits}`;
  }

  return `+234${digits}`;
}
