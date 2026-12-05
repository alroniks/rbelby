import { describe, expect, it } from 'vitest';
import { BREVLY_URLS } from '../config';
import { CLUB_SLUG_MAP, resolveLegacyRedirect } from './redirects';

describe('resolveLegacyRedirect', () => {
  it('exports an empty default CLUB_SLUG_MAP until clubs are mapped', () => {
    expect(CLUB_SLUG_MAP).toEqual({});
  });

  describe.each([
    { locale: 'ru', prefix: '' },
    { locale: 'be', prefix: '/be' },
    { locale: 'en', prefix: '/en' },
  ])('locale "$locale" (prefix "$prefix")', ({ prefix }) => {
    it('passes through localized home, calendar, clubs index, and learn pages', () => {
      expect(resolveLegacyRedirect(prefix || '/')).toBeNull();
      expect(resolveLegacyRedirect(`${prefix}/`)).toBeNull();
      expect(resolveLegacyRedirect(`${prefix}/calendar`)).toBeNull();
      expect(resolveLegacyRedirect(`${prefix}/calendar/`)).toBeNull();
      expect(resolveLegacyRedirect(`${prefix}/clubs`)).toBeNull();
      expect(resolveLegacyRedirect(`${prefix}/clubs/`)).toBeNull();
      expect(resolveLegacyRedirect(`${prefix}/learn`)).toBeNull();
      expect(resolveLegacyRedirect(`${prefix}/learn/about`)).toBeNull();
    });

    it('redirects legacy event indexes and undated slugs to calendar', () => {
      expect(resolveLegacyRedirect(`${prefix}/events`)).toBe(
        `${prefix}/calendar`
      );
      expect(resolveLegacyRedirect(`${prefix}/events/`)).toBe(
        `${prefix}/calendar`
      );
      expect(
        resolveLegacyRedirect(`${prefix}/events/minskaya-krugosvetka-2026`)
      ).toBe(`${prefix}/calendar`);
    });

    it('redirects a matched edition to its archive and leaves retired editions to 404', () => {
      expect(
        resolveLegacyRedirect(`${prefix}/events/2026/zhirovichskij/`)
      ).toBe('https://poehali.net/event/1000/');
      expect(
        resolveLegacyRedirect(`${prefix}/events/2025/zhirovichskij`)
      ).toBeNull();
      expect(
        resolveLegacyRedirect(`${prefix}/events/2026/toString`)
      ).toBeNull();
    });

    it('passes through numeric /events/<id> and /events/<id>/results', () => {
      expect(resolveLegacyRedirect(`${prefix}/events/42`)).toBeNull();
      expect(
        resolveLegacyRedirect(`${prefix}/events/4395835274412/`)
      ).toBeNull();
      expect(resolveLegacyRedirect(`${prefix}/events/42/results`)).toBeNull();
      expect(
        resolveLegacyRedirect(`${prefix}/events/4395835274412/results/`)
      ).toBeNull();
      expect(
        resolveLegacyRedirect(
          `${prefix}/events/minskaya-krugosvetka-2026/results`
        )
      ).toBe(`${prefix}/calendar`);
    });

    it('redirects /routes and /routes/* to calendar', () => {
      expect(resolveLegacyRedirect(`${prefix}/routes`)).toBe(
        `${prefix}/calendar`
      );
      expect(resolveLegacyRedirect(`${prefix}/routes/`)).toBe(
        `${prefix}/calendar`
      );
      expect(resolveLegacyRedirect(`${prefix}/routes/minsk-200`)).toBe(
        `${prefix}/calendar`
      );
      expect(resolveLegacyRedirect(`${prefix}/routes/2026/loop/gpx`)).toBe(
        `${prefix}/calendar`
      );
    });

    it('passes through numeric /clubs/<id> and redirects legacy club slugs', () => {
      expect(resolveLegacyRedirect(`${prefix}/clubs/7`)).toBeNull();
      expect(resolveLegacyRedirect(`${prefix}/clubs/12345/`)).toBeNull();

      expect(resolveLegacyRedirect(`${prefix}/clubs/siabry`)).toBe(
        `${prefix}/clubs`
      );
      expect(resolveLegacyRedirect(`${prefix}/clubs/siabry/`)).toBe(
        `${prefix}/clubs`
      );

      const mapped = { siabry: '9001' };
      expect(resolveLegacyRedirect(`${prefix}/clubs/siabry`, mapped)).toBe(
        `${prefix}/clubs/9001`
      );
      expect(resolveLegacyRedirect(`${prefix}/clubs/siabry/`, mapped)).toBe(
        `${prefix}/clubs/9001`
      );
    });

    it('passes through numeric /riders/<id> and redirects /riders and legacy rider slugs to localized home', () => {
      expect(
        resolveLegacyRedirect(`${prefix}/riders/8100000000001`)
      ).toBeNull();
      expect(
        resolveLegacyRedirect(`${prefix}/riders/8100000000001/`)
      ).toBeNull();
      expect(resolveLegacyRedirect(`${prefix}/riders`)).toBe(`${prefix}/`);
      expect(resolveLegacyRedirect(`${prefix}/riders/`)).toBe(`${prefix}/`);
      expect(resolveLegacyRedirect(`${prefix}/riders/ivan-ivanov`)).toBe(
        `${prefix}/`
      );
    });

    it('redirects /journal and /journal/* to localized home', () => {
      expect(resolveLegacyRedirect(`${prefix}/journal`)).toBe(`${prefix}/`);
      expect(resolveLegacyRedirect(`${prefix}/journal/`)).toBe(`${prefix}/`);
      expect(
        resolveLegacyRedirect(`${prefix}/journal/2026/season-opening`)
      ).toBe(`${prefix}/`);
    });

    it('redirects /about, /rules, and /faq to /learn/*', () => {
      expect(resolveLegacyRedirect(`${prefix}/about`)).toBe(
        `${prefix}/learn/about`
      );
      expect(resolveLegacyRedirect(`${prefix}/about/`)).toBe(
        `${prefix}/learn/about`
      );
      expect(resolveLegacyRedirect(`${prefix}/rules`)).toBe(
        `${prefix}/learn/rules`
      );
      expect(resolveLegacyRedirect(`${prefix}/rules/`)).toBe(
        `${prefix}/learn/rules`
      );
      expect(resolveLegacyRedirect(`${prefix}/faq`)).toBe(
        `${prefix}/learn/faq`
      );
      expect(resolveLegacyRedirect(`${prefix}/faq/`)).toBe(
        `${prefix}/learn/faq`
      );
    });

    it('redirects /privacy and /terms to Brevly external URLs', () => {
      expect(resolveLegacyRedirect(`${prefix}/privacy`)).toBe(
        BREVLY_URLS.privacy
      );
      expect(resolveLegacyRedirect(`${prefix}/privacy/`)).toBe(
        BREVLY_URLS.privacy
      );
      expect(resolveLegacyRedirect(`${prefix}/terms`)).toBe(BREVLY_URLS.terms);
      expect(resolveLegacyRedirect(`${prefix}/terms/`)).toBe(BREVLY_URLS.terms);
    });
  });

  it('ignores static assets, Astro internal endpoints, and non-root paths', () => {
    expect(resolveLegacyRedirect('/_astro/app.js')).toBeNull();
    expect(resolveLegacyRedirect('/_server-islands/NextStarts')).toBeNull();
    expect(resolveLegacyRedirect('/_image?href=/foo.png')).toBeNull();
    expect(resolveLegacyRedirect('/images/hero.jpg')).toBeNull();
    expect(resolveLegacyRedirect('/favicon.ico')).toBeNull();
    expect(resolveLegacyRedirect('/favicon-32x32.png')).toBeNull();
    expect(resolveLegacyRedirect('/favicon.svg')).toBeNull();
    expect(resolveLegacyRedirect('/rbel-icon.png')).toBeNull();
    expect(resolveLegacyRedirect('/og-ru.png')).toBeNull();
    expect(resolveLegacyRedirect('/og-be.png')).toBeNull();
    expect(resolveLegacyRedirect('/og-en.png')).toBeNull();
    expect(resolveLegacyRedirect('/robots.txt')).toBeNull();
    expect(resolveLegacyRedirect('/sitemap-index.xml')).toBeNull();
    expect(resolveLegacyRedirect('/sitemap-0.xml')).toBeNull();
    expect(resolveLegacyRedirect('/sitemap-live.xml')).toBeNull();
    expect(resolveLegacyRedirect('events')).toBeNull();
  });

  it('guards against prototype keys in CLUB_SLUG_MAP', () => {
    expect(resolveLegacyRedirect('/clubs/toString', {})).toBe('/clubs');
    expect(resolveLegacyRedirect('/clubs/constructor', {})).toBe('/clubs');
  });

  it('does not treat locale-prefixed words like /belarus as /be locale', () => {
    expect(resolveLegacyRedirect('/belarus')).toBeNull();
    expect(resolveLegacyRedirect('/english/events')).toBeNull();
  });
});
