import {describe, expect, it} from 'vitest';
import {getBasename, getFileExtension, getFileExtensionWithDot, removeFileExtension} from '@/lib/fileUtils';
import {formatBytes, formatDuration, formatMegabytes} from '@/lib/format';

describe('file utilities', () => {
  it('gets basenames from Unix and Windows paths', () => {
    expect(getBasename('/media/photo.jpg')).toBe('photo.jpg');
    expect(getBasename('C:\\media\\photo.jpg')).toBe('photo.jpg');
  });

  it('gets a lowercase extension from a path', () => {
    expect(getFileExtension('/media/PHOTO.PNG')).toBe('png');
    expect(getFileExtension('/media/photo')).toBe('');
    expect(getFileExtensionWithDot('/media/PHOTO.PNG')).toBe('.PNG');
    expect(removeFileExtension('/media/archive.v1/photo.png')).toBe('/media/archive.v1/photo');
    expect(removeFileExtension('/media/photo')).toBe('/media/photo');
  });

  it('formats byte counts using binary units', () => {
    expect(formatBytes(1023)).toBe('1023 B');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
  });

  it('formats megabytes with a fixed precision', () => {
    expect(formatMegabytes(1024 * 1024)).toBe('1.0 MB');
  });

  it('formats short durations as minutes and seconds and long durations with hours', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(59)).toBe('00:59');
    expect(formatDuration(60)).toBe('01:00');
    expect(formatDuration(3661.9)).toBe('01:01:01');
    expect(formatDuration(-1)).toBe('00:00');
  });
});