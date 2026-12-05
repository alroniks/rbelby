# Feature Spec: 0042 - Calendar Search Discovery

## 1. Context & Specification

- **Goal:** Preserve links to named 2026 rides, expose verified season listings in the initial calendar response, and help new riders find the beginner guide.
- **User flow:** An old event link opens the organizer's same-edition archive. The calendar displays available dates and links before client scripts run. The home guide link leads to definitions of brevet and randonneur in the rider's language.
- **Design:** Reuse the home hero and guide layout in Public Site (`iexz1`) and existing calendar month groups and event rows.
- **Evidence:** The December Search Console audit identified recurring searches for named rides and clicks on legacy edition URLs.

## 2. Technical Plan

- Store exact legacy season and slug redirects in the vault data directory. Verify each destination against the [2026 organizer archive](https://docs.google.com/spreadsheets/d/19bf6K2JTgESsKJkQFDxHE1aOREKmcxzutscPSalSx2k/edit?gid=1123814122). Retired dated paths without replacements fall through to the 404 page. Legacy event indexes still redirect to the localized calendar.
- Use the existing [external directory supplement](../../adr/0005-external-directory-supplement-and-rpc-cache.md) for verified rides hosted outside Brevly. Use the [2027 organizer plan](https://docs.google.com/spreadsheets/d/19bf6K2JTgESsKJkQFDxHE1aOREKmcxzutscPSalSx2k/edit?gid=1964479680) for published dates and link to the individual plan rows until organizers publish current edition pages. Keep the official name, edition, distance and a matching organizer destination together.
- Render the external supplement in the existing calendar island fallback with the shared month rows and URL filters. The island continues to load the merged directory. External records retain organizer URLs.
- Use the existing home CTA and Learn Markdown in each locale.

## 3. Execution Tasks

- [x] Verify archive records and cover localized redirect behavior.
- [x] Publish verified schedule data and render it in initial calendar HTML.
- [x] Improve localized beginner copy and validate the build and routes.
