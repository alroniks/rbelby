import { describe, expect, it } from 'vitest';
import { getClubInitials } from './format';

describe('getClubInitials', () => {
  it('extracts first letters of the first two words for multi-word club names', () => {
    expect(getClubInitials('Siabry Randonneurs')).toBe('SR');
    expect(getClubInitials('Minsk Cycling Club')).toBe('MC');
    expect(getClubInitials('Brest Randonneurs')).toBe('BR');
    expect(getClubInitials('Сябры Ранданеры')).toBe('СР');
    expect(getClubInitials('minsk cycling club')).toBe('MC');
  });

  it('uses the first two characters for single-word club names', () => {
    expect(getClubInitials('Siabry')).toBe('SI');
    expect(getClubInitials('Сябры')).toBe('СЯ');
    expect(getClubInitials('A')).toBe('A');
  });

  it('handles punctuation, quotes, hyphens, and whitespace edge cases', () => {
    expect(getClubInitials('  Eight   Cycling   Club  ')).toBe('EC');
    expect(getClubInitials('«Сябры» Рандоннеры')).toBe('СР');
    expect(getClubInitials('"Eight" Cycling Club')).toBe('EC');
    expect(getClubInitials('«Сябры»')).toBe('СЯ');
    expect(getClubInitials('Brest-Litovsk')).toBe('BL');
    expect(getClubInitials('Randonneurs — Belarus')).toBe('RB');
    expect(getClubInitials('Minsk · Cycling')).toBe('MC');
    expect(getClubInitials('')).toBe('RB');
    expect(getClubInitials('   ')).toBe('RB');
    expect(getClubInitials('--- · «»')).toBe('RB');
  });
});
