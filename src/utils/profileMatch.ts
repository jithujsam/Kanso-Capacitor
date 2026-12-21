import type { ListeningOutputKind, ListeningProfile } from '../plugins/kanso-audio/definitions';

/**
 * Deterministic Listening Profile auto-switch matching rule:
 * 1. Filter to profiles where autoSwitch === true.
 * 2. Exact match (case-insensitive): linkedDeviceName equals connected device name.
 * 3. Fallback match: linkedDeviceName is null/blank and linkedOutputKind equals active output kind.
 */
export function findBestListeningProfile(
  profiles: ListeningProfile[],
  deviceName: string | null,
  outputKind: ListeningOutputKind,
): ListeningProfile | null {
  const candidates = profiles.filter((p) => p.autoSwitch);
  const normalizedDevice = deviceName?.trim().toLowerCase() ?? '';

  if (normalizedDevice) {
    const exact = candidates.find(
      (p) => (p.linkedDeviceName?.trim().toLowerCase() ?? '') === normalizedDevice,
    );
    if (exact) return exact;
  }

  return (
    candidates.find(
      (p) => !(p.linkedDeviceName?.trim()) && p.linkedOutputKind === outputKind,
    ) ?? null
  );
}
