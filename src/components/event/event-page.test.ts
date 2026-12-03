import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';
import { PublicEventSchema } from '../../lib/brevly';
import {
  buildSportsEventJsonLd,
  resolveRegistrationWindowState,
} from './event-page';

describe('resolveRegistrationWindowState', () => {
  const opensAt = '2027-04-01T09:00:00Z';
  const closesAt = '2027-04-16T20:59:00Z';

  it('returns before_open when nowMs is before registrationOpensAt', () => {
    const nowMs = Date.parse('2027-03-31T23:59:59Z');
    expect(
      resolveRegistrationWindowState(
        { registrationOpensAt: opensAt, registrationClosesAt: closesAt },
        nowMs
      )
    ).toBe('before_open');
  });

  it('returns open when nowMs is within [registrationOpensAt, registrationClosesAt)', () => {
    expect(
      resolveRegistrationWindowState(
        { registrationOpensAt: opensAt, registrationClosesAt: closesAt },
        Date.parse(opensAt)
      )
    ).toBe('open');

    expect(
      resolveRegistrationWindowState(
        { registrationOpensAt: opensAt, registrationClosesAt: closesAt },
        Date.parse('2027-04-10T12:00:00Z')
      )
    ).toBe('open');
  });

  it('returns closed when nowMs is at or after registrationClosesAt', () => {
    expect(
      resolveRegistrationWindowState(
        { registrationOpensAt: opensAt, registrationClosesAt: closesAt },
        Date.parse(closesAt)
      )
    ).toBe('closed');

    expect(
      resolveRegistrationWindowState(
        { registrationOpensAt: opensAt, registrationClosesAt: closesAt },
        Date.parse('2027-04-17T00:00:00Z')
      )
    ).toBe('closed');
  });

  it('returns open when both timestamps are missing', () => {
    expect(
      resolveRegistrationWindowState({}, Date.parse('2027-04-10T12:00:00Z'))
    ).toBe('open');
  });

  it('gives closed precedence when both registrationOpensAt and registrationClosesAt are in the past', () => {
    const nowMs = Date.parse('2027-05-01T00:00:00Z');
    expect(
      resolveRegistrationWindowState(
        { registrationOpensAt: opensAt, registrationClosesAt: closesAt },
        nowMs
      )
    ).toBe('closed');
  });
});

describe('buildSportsEventJsonLd', () => {
  it('emits inLanguage and localized OG image fallback when coverImageUrl is absent', () => {
    const baseEvent = create(PublicEventSchema, {
      id: '4100000000001',
      name: 'Minsk 200',
      type: 'brevet',
      status: 'scheduled',
      regionCode: 'by',
      publicUrl: 'https://brevly.app/by/events/4100000000001',
      registerUrl: 'https://brevly.app/events/4100000000001/register',
    });

    const jsonLdBe = buildSportsEventJsonLd({
      event: baseEvent,
      canonicalUrl: 'https://rbel.by/be/events/4100000000001',
      locale: 'be',
      origin: 'https://rbel.by',
    });

    expect(jsonLdBe.inLanguage).toBe('be');
    expect(jsonLdBe.image).toEqual(['https://rbel.by/og-be.png']);

    const withCover = create(PublicEventSchema, {
      ...baseEvent,
      coverImageUrl: 'https://cdn.brevly.app/covers/4100000000001.jpg',
    });
    const jsonLdWithCover = buildSportsEventJsonLd({
      event: withCover,
      canonicalUrl: 'https://rbel.by/en/events/4100000000001',
      locale: 'en',
    });

    expect(jsonLdWithCover.inLanguage).toBe('en');
    expect(jsonLdWithCover.image).toEqual([
      'https://cdn.brevly.app/covers/4100000000001.jpg',
    ]);
  });
});
