import { describe, expect, it } from 'vitest';
import { embedUrl, formatDuration, safeRedirect } from '../lib/format';

describe('safeRedirect', () => {
  it('garde un chemin interne', () => {
    expect(safeRedirect('/formations/sql?x=1')).toBe('/formations/sql?x=1');
  });

  it.each([
    null,
    '',
    'https://pirate.example',
    '//pirate.example',
    '/\\pirate.example',
    '/\t/pirate.example',
  ])('refuse %j', (target) => expect(safeRedirect(target)).toBe('/mes-formations'));
});

describe('embedUrl', () => {
  it('convertit les liens YouTube et Vimeo', () => {
    const youtube = 'https://www.youtube-nocookie.com/embed/abc123DEF_-';
    expect(embedUrl('https://www.youtube.com/watch?v=abc123DEF_-')).toBe(youtube);
    expect(embedUrl('https://youtu.be/abc123DEF_-')).toBe(youtube);
    expect(embedUrl('https://vimeo.com/76979871')).toBe('https://player.vimeo.com/video/76979871');
  });

  it('laisse les autres adresses au lecteur vidéo', () => {
    expect(embedUrl('https://exemple.mg/cours.mp4')).toBeNull();
    expect(embedUrl('https://youtube.com.pirate.example/watch?v=abc123DEF')).toBeNull();
  });
});

describe('formatDuration', () => {
  it('affiche des heures lisibles', () => {
    expect([45, 60, 65].map(formatDuration)).toEqual(['45 min', '1 h', '1 h 05']);
  });
});
