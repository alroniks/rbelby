import { describe, expect, it } from 'vitest';
import legacyEventRedirects from '../../rbelby/data/legacy-event-redirects.json';
import { BREVLY_URLS } from '../config';
import {
  CLUB_SLUG_MAP,
  isRetiredLegacyPath,
  resolveCanonicalRedirect,
  resolveLegacyRedirect,
  resolveMiddlewareRedirect,
} from './redirects';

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
      const localizedHome = prefix || '/';
      expect(
        resolveLegacyRedirect(`${prefix}/riders/8100000000001`)
      ).toBeNull();
      expect(
        resolveLegacyRedirect(`${prefix}/riders/8100000000001/`)
      ).toBeNull();
      expect(resolveLegacyRedirect(`${prefix}/riders`)).toBe(localizedHome);
      expect(resolveLegacyRedirect(`${prefix}/riders/`)).toBe(localizedHome);
      expect(resolveLegacyRedirect(`${prefix}/riders/ivan-ivanov`)).toBe(
        localizedHome
      );
    });

    it('redirects /journal and /journal/* to localized home', () => {
      const localizedHome = prefix || '/';
      expect(resolveLegacyRedirect(`${prefix}/journal`)).toBe(localizedHome);
      expect(resolveLegacyRedirect(`${prefix}/journal/`)).toBe(localizedHome);
      expect(
        resolveLegacyRedirect(`${prefix}/journal/2026/season-opening`)
      ).toBe(localizedHome);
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

  it('ignores static assets, Astro/EmDash internal endpoints, and non-root paths', () => {
    expect(resolveLegacyRedirect('/_astro/app.js')).toBeNull();
    expect(resolveLegacyRedirect('/_emdash')).toBeNull();
    expect(resolveLegacyRedirect('/_emdash/')).toBeNull();
    expect(resolveLegacyRedirect('/_emdash/admin')).toBeNull();
    expect(resolveLegacyRedirect('/_emdash/api/mcp')).toBeNull();
    expect(
      resolveLegacyRedirect('/.well-known/oauth-protected-resource')
    ).toBeNull();
    expect(resolveCanonicalRedirect('/_emdash/admin/')).toBeNull();
    expect(resolveLegacyRedirect('/_server-islands/NextStarts')).toBeNull();
    expect(resolveLegacyRedirect('/_image?href=/foo.png')).toBeNull();
    expect(resolveLegacyRedirect('/images/hero.jpg')).toBeNull();
    expect(resolveLegacyRedirect('/favicon.ico')).toBeNull();
    expect(resolveLegacyRedirect('/favicon-32x32.png')).toBeNull();
    expect(resolveLegacyRedirect('/favicon.svg')).toBeNull();
    expect(resolveLegacyRedirect('/rbel-icon.png')).toBeNull();
    expect(resolveLegacyRedirect('/apple-touch-icon.png')).toBeNull();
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

  it('validates all entries in legacy-event-redirects.json and resolves them across locales', () => {
    const entries = Object.entries(legacyEventRedirects);
    expect(entries.length).toBeGreaterThan(0);
    for (const [slug, url] of entries) {
      expect(slug).toMatch(/^\d{4}\/[a-z0-9-]+$/);
      expect(() => new URL(url)).not.toThrow();
      expect(new URL(url).protocol).toBe('https:');
      for (const prefix of ['', '/be', '/en']) {
        expect(resolveLegacyRedirect(`${prefix}/events/${slug}`)).toBe(url);
        expect(resolveLegacyRedirect(`${prefix}/events/${slug}/`)).toBe(url);
      }
    }
  });
});

describe('resolveCanonicalRedirect', () => {
  it('normalizes trailing slashes on known canonical routes while preserving query strings', () => {
    expect(resolveCanonicalRedirect('/be/')).toBe('/be');
    expect(resolveCanonicalRedirect('/en/', '?filter=open')).toBe(
      '/en?filter=open'
    );
    expect(resolveCanonicalRedirect('/calendar/', '?season=2026')).toBe(
      '/calendar?season=2026'
    );
    expect(resolveCanonicalRedirect('/be/clubs/')).toBe('/be/clubs');
    expect(resolveCanonicalRedirect('/en/search/', '?q=200')).toBe(
      '/en/search?q=200'
    );
    expect(resolveCanonicalRedirect('/learn/')).toBe('/learn');
    expect(resolveCanonicalRedirect('/be/learn/about/')).toBe(
      '/be/learn/about'
    );
    expect(resolveCanonicalRedirect('/events/4100000000001/')).toBe(
      '/events/4100000000001'
    );
    expect(
      resolveCanonicalRedirect(
        '/events/4100000000001/results/',
        '?filter=finished'
      )
    ).toBe('/events/4100000000001/results?filter=finished');
    expect(resolveCanonicalRedirect('/clubs/2100000000001/')).toBe(
      '/clubs/2100000000001'
    );
    expect(resolveCanonicalRedirect('/riders/8100000000001/')).toBe(
      '/riders/8100000000001'
    );
    expect(resolveCanonicalRedirect('/results/6100000000001/')).toBe(
      '/results/6100000000001'
    );
  });

  it('prefers legacy 301 targets before trailing-slash normalization', () => {
    expect(resolveCanonicalRedirect('/be/riders/')).toBe('/be');
    expect(resolveCanonicalRedirect('/be/events/2026/zhirovichskij/')).toBe(
      'https://poehali.net/event/1000/'
    );
  });

  it('ignores root, already-canonical URLs, unmapped 404 paths, and protocol-relative inputs', () => {
    expect(resolveCanonicalRedirect('/')).toBeNull();
    expect(resolveCanonicalRedirect('/calendar', '?season=2026')).toBeNull();
    expect(
      resolveCanonicalRedirect('/be/events/2026/retired-slug/')
    ).toBeNull();
    expect(resolveCanonicalRedirect('/nonexistent-page/')).toBeNull();
    expect(resolveCanonicalRedirect('//evil.com/')).toBeNull();
  });
});

describe('resolveMiddlewareRedirect', () => {
  it('skips trailing-slash canonicalization during static prerendering while preserving legacy redirects', () => {
    for (const pathname of [
      '/learn/',
      '/be/learn/',
      '/en/learn/',
      '/be/learn/rules/',
      '/en/learn/what-is-a-brevet/',
    ]) {
      expect(
        resolveMiddlewareRedirect({
          pathname,
          method: 'GET',
          isStaticPrerender: true,
        })
      ).toBeNull();
      expect(
        resolveMiddlewareRedirect({
          pathname,
          method: 'HEAD',
          isStaticPrerender: true,
        })
      ).toBeNull();
    }

    expect(
      resolveMiddlewareRedirect({
        pathname: '/about/',
        method: 'GET',
        isStaticPrerender: true,
      })
    ).toBe('/learn/about');
  });

  it('normalizes trailing slashes for GET/HEAD when not statically prerendering and skips it for POST', () => {
    expect(
      resolveMiddlewareRedirect({
        pathname: '/be/learn/',
        method: 'GET',
        isStaticPrerender: false,
      })
    ).toBe('/be/learn');

    expect(
      resolveMiddlewareRedirect({
        pathname: '/be/learn/',
        search: '?q=1',
        method: 'GET',
        isStaticPrerender: false,
      })
    ).toBe('/be/learn?q=1');

    expect(
      resolveMiddlewareRedirect({
        pathname: '/be/learn/',
        method: 'POST',
        isStaticPrerender: false,
      })
    ).toBeNull();
  });

  it('redirects /sitemap.xml and retired account or info M0 paths', () => {
    expect(resolveLegacyRedirect('/sitemap.xml')).toBe('/sitemap-index.xml');
    expect(resolveLegacyRedirect('/sitemap.xml/')).toBe('/sitemap-index.xml');

    expect(resolveLegacyRedirect('/login')).toBe('/');
    expect(resolveLegacyRedirect('/login/')).toBe('/');
    expect(resolveLegacyRedirect('/be/login')).toBe('/be');
    expect(resolveLegacyRedirect('/en/settings/')).toBe('/en');
    expect(resolveLegacyRedirect('/bookmarks')).toBe('/');

    expect(resolveLegacyRedirect('/stats')).toBe('/clubs');
    expect(resolveLegacyRedirect('/be/stats/')).toBe('/be/clubs');
    expect(resolveLegacyRedirect('/en/stats')).toBe('/en/clubs');

    expect(resolveLegacyRedirect('/volunteer')).toBe('/learn/about');
    expect(resolveLegacyRedirect('/be/volunteer')).toBe('/be/learn/about');
    expect(resolveLegacyRedirect('/en/volunteer/')).toBe('/en/learn/about');
  });

  it('identifies unmapped dated event paths for 410 Gone handling', () => {
    expect(isRetiredLegacyPath('/events/2026/brestskaya-sotka-2026')).toBe(
      true
    );
    expect(isRetiredLegacyPath('/be/events/2025/minsk-200/')).toBe(true);
    expect(isRetiredLegacyPath('/events/123')).toBe(false);
    expect(isRetiredLegacyPath('/events/2026')).toBe(false);
    expect(isRetiredLegacyPath('/calendar')).toBe(false);
    expect(isRetiredLegacyPath('/_astro/main.js')).toBe(false);

    const mappedKey = Object.keys(legacyEventRedirects)[0];
    if (mappedKey) {
      expect(isRetiredLegacyPath(`/events/${mappedKey}`)).toBe(false);
    }
  });

  it('upgrades plain HTTP requests on production hosts in a single hop', () => {
    expect(
      resolveMiddlewareRedirect({
        pathname: '/',
        method: 'GET',
        protocol: 'http:',
        hostname: 'rbel.by',
      })
    ).toBe('https://rbel.by/');

    expect(
      resolveMiddlewareRedirect({
        pathname: '/be/calendar/',
        search: '?year=2027',
        method: 'GET',
        protocol: 'http:',
        hostname: 'www.rbel.by',
      })
    ).toBe('https://www.rbel.by/be/calendar?year=2027');

    expect(
      resolveMiddlewareRedirect({
        pathname: '/about/',
        method: 'HEAD',
        protocol: 'https:',
        forwardedProto: 'http',
        hostname: 'rbel.by',
      })
    ).toBe('https://rbel.by/learn/about');

    expect(
      resolveMiddlewareRedirect({
        pathname: '/calendar',
        method: 'GET',
        protocol: 'http:',
        forwardedProto: 'https',
        hostname: 'rbel.by',
      })
    ).toBeNull();

    expect(
      resolveMiddlewareRedirect({
        pathname: '/privacy',
        method: 'GET',
        protocol: 'http:',
        hostname: 'rbel.by',
      })
    ).toBe(BREVLY_URLS.privacy);

    expect(
      resolveMiddlewareRedirect({
        pathname: '/',
        method: 'GET',
        protocol: 'http:',
        hostname: 'localhost',
      })
    ).toBeNull();

    expect(
      resolveMiddlewareRedirect({
        pathname: '/',
        method: 'GET',
        protocol: 'http:',
        hostname: 'rbel.by',
        isStaticPrerender: true,
      })
    ).toBeNull();
  });
});
