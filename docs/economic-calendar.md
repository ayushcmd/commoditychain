# Economic calendar

A curated, source-linked frontend schedule snapshot, reviewed 2026-12-02. No new data-provider requests, key, package or backend. Accessible via Calendar in desktop/mobile navigation. Countdown updates from the browser clock every 15 seconds and is not a background notification.

## Sources and distinctions

- EIA petroleum: [weekly schedule](https://www.eia.gov/petroleum/supply/weekly/schedule.php), regular Wednesday 10:30 US Eastern summary release. EIA natural gas: [weekly schedule](https://ir.eia.gov/ngs/schedule.html), regular Thursday 10:30 US Eastern. Include only Dec 2/9/16 and Dec 3/10/17 respectively, labeled **regular schedule / expected**, not individually confirmed releases. December is EST (UTC-05:00), so 10:30 becomes 21:00 IST. Do not extrapolate Christmas/New Year holiday weeks. Verify actual updates before adding dates.
- [Federal Reserve FOMC schedule](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm): Dec 8–9; [RBI MPC schedule](https://www.rbi.org.in/Scripts/FS_PressRelease.aspx?prid=62422): Dec 2–4. Meeting windows, no verified announcement hour.
- [MoSPI November CPI schedule via October release](https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2335416&lang=1&reg=3): Dec 14 or next working day if a holiday. This later notice supersedes the older advance calendar's Dec 12 date.
- [Office of Economic Adviser WPI release](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2336762&lang=1&reg=3): Dec 14. [MoSPI IIP release](https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2343772&lang=1&reg=1): Dec 28.
- [MoSPI advance calendar page 3](https://www.mospi.gov.in/uploads/documents/releaseCalender/1770293210621-ADVANCE%20RELEASE%20CALENDAR%202026-27%20FINAL%2005.02.2026.pdf#page=3): first GDP advance estimates Jan 7, 2027; Q3 GDP Feb 26, 2027. Reviewed the page image. All dates subject to revisions.

Initial entries are manually curated from official indexed announcements and schedule pages; some direct RBI/PIB page fetches were unavailable in the research environment. Sources are provided so maintainers can confirm any revisions. This is not a comprehensive calendar or actual publication/result feed. Event tags are qualitative relevance only, not price predictions. The calendar has no forecast consensus, actual results, publication confirmation or automated source scraping.

## Maintenance

Edit frontend/src/data/economic-calendar.json, keeping IDs unique, dates valid, source URLs HTTPS from allowed agency hosts, source timezone matching region, checkedOn and reviewAfter explicit. Recheck scheduled releases weekly, particularly holiday exceptions, and set a new reviewAfter only after checking the source. Review due (IST date) pauses that event's exact countdown; upcoming dates remain visible with a review warning. Date-only events retain the agency's local date window, not a fabricated midnight release. Exact times must include a verified numeric offset and agree with the source zone (DST validated). Elapsed schedules are not labeled released; use the source to confirm publication. Hide past by default; no automatically invented future events. Do not add an indefinite recurrence without verified exception data.

## Tests and release

Seven tests validate initial data, rejected URLs/dates, source timezone and IST conversion, meeting windows, review expiry, filters and countdown rounding. Navigation test now expects 14 routes. CI typecheck/build and preview checks required. Browser test desktop and mobile, select topic/region, show past, check official links, verify countdown/timezone and review warnings. No browser verification yet. Frontend only; no Render redeploy. Existing India official-data review workflow and issues #6/#7 are separate. No auto-merge.
