import { describe, expect, it } from 'vitest';
import { formatCodec, formatDuration, formatQuality, formatRemaining, isHiRes } from '../utils/format';
import { findActiveLyricIndex } from '../utils/lrc';
import { findBestListeningProfile } from '../utils/profileMatch';
import type { ListeningProfile } from '../plugins/kanso-audio/definitions';

describe('formatDuration & formatRemaining', () => {
  it('formats standard track durations', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(-5000)).toBe('0:00');
    expect(formatDuration(45000)).toBe('0:45');
    expect(formatDuration(268000)).toBe('4:28');
    expect(formatDuration(3661000)).toBe('1:01:01');
  });

  it('formats remaining playback time with leading minus', () => {
    expect(formatRemaining(60000, 240000)).toBe('-3:00');
    expect(formatRemaining(300000, 240000)).toBe('-0:00');
  });
});

describe('formatCodec, formatQuality & isHiRes', () => {
  it('formats FLAC/ALAC/WAV/MP3/OPUS quality badges accurately', () => {
    expect(
      formatQuality({ mimeType: 'audio/flac', path: '/a.flac', bitDepth: 24, sampleRateHz: 96000, bitrateBps: 2800000 }),
    ).toBe('FLAC · 24-bit · 96 kHz');
    expect(
      formatQuality({ mimeType: 'audio/alac', path: '/a.m4a', bitDepth: 24, sampleRateHz: 48000, bitrateBps: 2300000 }),
    ).toBe('ALAC · 24-bit · 48 kHz');
    expect(
      formatQuality({ mimeType: 'audio/wav', path: '/a.wav', bitDepth: 16, sampleRateHz: 44100, bitrateBps: 1411000 }),
    ).toBe('WAV · 16-bit · 44.1 kHz');
    expect(
      formatQuality({ mimeType: 'audio/mpeg', path: '/a.mp3', bitDepth: null, sampleRateHz: null, bitrateBps: 320000 }),
    ).toBe('MP3 · 320 kbps');
    expect(formatCodec('audio/opus', '/voice.opus')).toBe('OPUS');
  });

  it('detects Hi-Res audio thresholds', () => {
    expect(isHiRes({ bitDepth: 24, sampleRateHz: 48000, mimeType: 'audio/flac', path: 'a.flac' })).toBe(true);
    expect(isHiRes({ bitDepth: 16, sampleRateHz: 96000, mimeType: 'audio/flac', path: 'a.flac' })).toBe(true);
    expect(isHiRes({ bitDepth: 16, sampleRateHz: 44100, mimeType: 'audio/flac', path: 'a.flac' })).toBe(false);
  });
});

describe('findActiveLyricIndex', () => {
  const lines = [
    { timeMs: 1000, line: 'First' },
    { timeMs: 5000, line: 'Second' },
    { timeMs: 12000, line: 'Third' },
    { timeMs: 20000, line: 'Fourth' },
  ];

  it('returns -1 before the first lyric line', () => {
    expect(findActiveLyricIndex(lines, 500)).toBe(-1);
    expect(findActiveLyricIndex([], 5000)).toBe(-1);
  });

  it('binary-searches exact and intermediate positions', () => {
    expect(findActiveLyricIndex(lines, 1000)).toBe(0);
    expect(findActiveLyricIndex(lines, 4999)).toBe(0);
    expect(findActiveLyricIndex(lines, 5000)).toBe(1);
    expect(findActiveLyricIndex(lines, 19999)).toBe(2);
    expect(findActiveLyricIndex(lines, 25000)).toBe(3);
  });
});

describe('findBestListeningProfile', () => {
  const base: Omit<ListeningProfile, 'id' | 'name' | 'gearType' | 'linkedDeviceName' | 'linkedOutputKind' | 'autoSwitch'> = {
    equalizerEnabled: true,
    bandLevelsDb: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    bassBoostEnabled: false,
    bassBoostStrength: 0,
    virtualizerEnabled: false,
    virtualizerStrength: 0,
    loudnessEnabled: false,
    loudnessGainMb: 0,
  };

  const profiles: ListeningProfile[] = [
    { ...base, id: '1', name: 'Generic BT', gearType: 'TWS', linkedDeviceName: null, linkedOutputKind: 'BLUETOOTH', autoSwitch: true },
    { ...base, id: '2', name: 'XM5', gearType: 'TWS', linkedDeviceName: 'Sony WF-1000XM5', linkedOutputKind: 'BLUETOOTH', autoSwitch: true },
    { ...base, id: '3', name: 'Disabled', gearType: 'USB_DAC', linkedDeviceName: 'FiiO KA15', linkedOutputKind: 'USB', autoSwitch: false },
  ];

  it('prefers exact case-insensitive device match over kind fallback', () => {
    expect(findBestListeningProfile(profiles, 'sony wf-1000xm5', 'BLUETOOTH')?.id).toBe('2');
  });

  it('falls back to output kind when device name does not match', () => {
    expect(findBestListeningProfile(profiles, 'AirPods Pro', 'BLUETOOTH')?.id).toBe('1');
  });

  it('ignores profiles with autoSwitch disabled', () => {
    expect(findBestListeningProfile(profiles, 'FiiO KA15', 'USB')).toBeNull();
  });
});
