import { describe, test, expect } from 'vitest';
import { PALABRAS, getAvailableCategories, getRandomWord } from '../data/dictionary';

describe('dictionary data integrity', () => {
  test('every category has at least one non-empty, uppercase word', () => {
    Object.entries(PALABRAS).forEach(([, words]) => {
      expect(Array.isArray(words)).toBe(true);
      expect(words.length).toBeGreaterThan(0);
      words.forEach((word) => {
        expect(typeof word).toBe('string');
        expect(word.length).toBeGreaterThan(0);
        expect(word).toBe(word.toUpperCase());
      });
    });
  });
});

describe('purchasable categories', () => {
  test('are only available after buying their unlock', () => {
    expect(getAvailableCategories()).not.toContain('Películas');
    expect(getAvailableCategories()).not.toContain('Videojuegos');
    expect(getAvailableCategories(['cat_movies'])).toContain('Películas');
    expect(getAvailableCategories(['cat_movies'])).not.toContain('Videojuegos');
  });

  test('a locked category is never played, a purchased one is', () => {
    for (let i = 0; i < 50; i++) {
      expect(getAvailableCategories()).toContain(getRandomWord().category);
      expect(getAvailableCategories()).toContain(getRandomWord('Películas').category);
    }
    expect(getRandomWord('Películas', ['cat_movies']).category).toBe('Películas');
  });
});

describe('getRandomWord', () => {
  test('with no category, returns a word that belongs to the returned category', () => {
    for (let i = 0; i < 25; i++) {
      const { category, word } = getRandomWord();
      expect(Object.keys(PALABRAS)).toContain(category);
      expect(PALABRAS[category]).toContain(word);
    }
  });

  test('with an explicit valid category, always honors it', () => {
    for (let i = 0; i < 25; i++) {
      const { category, word } = getRandomWord('Frutas');
      expect(category).toBe('Frutas');
      expect(PALABRAS['Frutas']).toContain(word);
    }
  });
});
