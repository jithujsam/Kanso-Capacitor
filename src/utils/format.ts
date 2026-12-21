import type { Song } from '../plugins/kanso-audio/definitions';

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0:00';
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function formatRemaining(positionMs: number, durationMs: number): string {
  const remaining = Math.max(0, durationMs - positionMs);
  return `-${formatDuration(remaining)}`;
}

export function formatCodec(mimeType: string | null, path?: string): string {
  const m = (mimeType ?? '').toLowerCase();
  const p = (path ?? '').toLowerCase();
  if (m.includes('flac') || p.endsWith('.flac')) return 'FLAC';
  if (m.includes('alac') || p.endsWith('.alac')) return 'ALAC';
  if (m.includes('wav') || p.endsWith('.wav')) return 'WAV';
  if (m.includes('aiff') || p.endsWith('.aiff') || p.endsWith('.aif')) return 'AIFF';
  if (m.includes('opus') || p.endsWith('.opus')) return 'OPUS';
  if (m.includes('ogg') || m.includes('vorbis') || p.endsWith('.ogg')) return 'OGG';
  if (m.includes('mp4') || m.includes('m4a') || m.includes('aac') || p.endsWith('.m4a') || p.endsWith('.aac')) return 'AAC';
  if (m.includes('mpeg') || m.includes('mp3') || p.endsWith('.mp3')) return 'MP3';
  return 'AUDIO';
}

export function formatQuality(song: Pick<Song, 'mimeType' | 'path' | 'bitDepth' | 'sampleRateHz' | 'bitrateBps'> | null): string | null {
  if (!song) return null;
  const codec = formatCodec(song.mimeType, song.path);
  const parts: string[] = [codec];
  if (song.bitDepth && song.bitDepth > 0) {
    parts.push(`${song.bitDepth}-bit`);
  }
  if (song.sampleRateHz && song.sampleRateHz > 0) {
    const khz = song.sampleRateHz / 1000;
    const formatted = Number.isInteger(khz) ? `${khz}` : khz.toFixed(1).replace(/\.0$/, '');
    parts.push(`${formatted} kHz`);
  } else if (song.bitrateBps && song.bitrateBps > 0 && !song.bitDepth) {
    parts.push(`${Math.round(song.bitrateBps / 1000)} kbps`);
  }
  return parts.join(' · ');
}

export function isHiRes(song: Pick<Song, 'bitDepth' | 'sampleRateHz' | 'mimeType' | 'path'> | null): boolean {
  if (!song) return false;
  if (song.bitDepth && song.bitDepth >= 24) return true;
  if (song.sampleRateHz && song.sampleRateHz >= 88200) return true;
  return false;
}

export function formatFreq(hz: number): string {
  if (hz >= 1000) {
    const khz = hz / 1000;
    return Number.isInteger(khz) ? `${khz}k` : `${khz.toFixed(1)}k`;
  }
  return `${Math.round(hz)}`;
}
