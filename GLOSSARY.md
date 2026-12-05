# Randonneurs Belarus (rbel.by)

The public regional home for randonneuring in Belarus, pairing official event, club, and rider records from Brevly with regional guides, community stories, and curated announcements.

## Language

### Randonneuring & Events

**Brevet**:
A self-supported, timed long-distance cycling event (typically 200 to 1200+ km) homologated by Audax Club Parisien or the national organization, with generous time limits and no competitive ranking.
_Avoid_: Race, gran fondo, competition

**Fest**:
An event with a multi-day window during which each rider chooses their own start day.
_Avoid_: Stage race, open route

**Flèche**:
A 24-hour team event in which teams of 3 to 5 riders cover at least 360 km on their own route toward a shared finish, requiring at least 3 finishers for the team to count.
_Avoid_: Team time trial, relay

**OTL**:
Over Time Limit — the result status of a rider who completed every control and the finish after their official time limit expired.
_Avoid_: Disqualified, late finish

**DNF**:
Did Not Finish — the result status of a rider who started an event but stopped before completing all controls and the finish.
_Avoid_: Abandoned, dropped out

### Regional Portal & Notices

**Site Config**:
The regional editorial copy and community links curated by the region's editors, such as announcements, homepage narrative, flagship highlights, community channels, and the donation link.
_Avoid_: App settings, environment config

**Slot**:
A shared page block whose copy and links are curated per region rather than supplied by live event data or fixed platform chrome.
_Avoid_: Widget, island

**Notice Bar**:
A dismissable site-wide editorial announcement banner published by the region's editors and hidden by default.
_Avoid_: Alert banner, toast, system banner

**Preview Notice**:
A persistent site-wide banner indicating the site is connected to non-production test data rather than official regional data.
_Avoid_: Staging banner, dev warning

**Data Notice**:
An inline warning shown inside a live section when Brevly's public data is temporarily unavailable.
_Avoid_: Error page, skeleton, stale-cache banner

**External Club**:
An active Belarusian ACP club that does not manage its rides on Brevly yet, managed in EmDash (`external_clubs`) for neutral `/clubs` and Home visibility without an internal `rbel.by/clubs/{id}` page. Internal data-pipeline term only: in the UI, only Brevly-managed clubs carry the `ON BREVLY` label, while External Clubs carry no platform badge.
_Avoid_: `"External"` UI badge, inactive club, partner club, shadow club

**External Event**:
A brevet, flèche, fest, or cycling event managed outside Brevly (`external_events` in EmDash) so `rbel.by` shows the complete national calendar and links out to announcement or protocol pages without creating an internal `rbel.by/events/{id}` stub page. Club-held rides below 200 km (`acpSanctioned: false`) remain `brevet` events in the calendar marked `Non-ACP`, while third-party `cycling` events (such as `ARF` marathons) appear only in the Year Overview clash grid with no `"External"` platform badge.
_Avoid_: `"External"` UI badge, unofficial ride, imported draft, placeholder event
