export interface SyncedLyricLine {
  timeMs: number;
  line: string;
}

/**
 * Binary search returning the index of the active synced lyric line
 * for the given playback position in milliseconds.
 */
export function findActiveLyricIndex(lines: SyncedLyricLine[], positionMs: number): number {
  if (!lines.length || positionMs < lines[0].timeMs) return -1;
  let low = 0;
  let high = lines.length - 1;
  let result = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].timeMs <= positionMs) {
      result = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return result;
}
