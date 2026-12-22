# Changelog

All notable changes to LeetCode Assist. The stored data format (`version: 1`) is unchanged: all new
fields are optional, so data saved by earlier versions keeps working.

## 0.22.1

- Repair data moved by the 0.21.0 pause: start date back to 16 October 2026, 16 to 21 December recorded as a break.

## 0.22.0

- Breaks replace the 0.21.0 pause. Break days do not count: the calendar shows them as "Break", program days go on where they stopped and past days keep their number. Start one from Settings > Break (today or an earlier date, with an optional first day back) and end it from Today. Reviews keep their spacing and an idle break does not reset the streak.

## 0.21.0

- Pause the bootcamp (Settings > Pause the bootcamp): pick the first day back. Nothing is planned until then and the program moves forward by the paused days, so Day N restarts on the return date and you do not fall behind. Started attempts restart on that day. "Resume today" ends the pause early.
- While paused, Today shows a pause card with the LeetCode daily, so the streak can go on.

## 0.20.0

- Continue the same calendar in 30-day blocks after Day 60, with optional weekly interview appointments and no reset.
- Finish the original queue before adding free NeetCode pool problems by weakness and similarity. Preserve open optional offers.
- Add at most one budgeted long-term blind check per day for mastered problems at +45, +90 or +180 days.
- Add Readiness, category and related-problem evidence, weekly recommendations and optional mistake tags with Logs filtering and CSV export.
- Correct side-panel checklist types and add continuous integration checks.

## 0.19.2

### Fixed
- **The LeetCode daily no longer counts in Today's activities.** Its attempt and its redo are marked `daily` and the planner ignores them: no effect on the plan, cap, pace or the checklist.
- **The redo lives in the daily card.** Solved alone, the daily is finished. With a hint, the solution or stuck, it comes back once as a rebuild 3 days later, shown in the daily card (Start or Skip), with no retry and no further review.
- **A daily saved by 0.19.0 / 0.19.1 is repaired automatically.** Its attempts and its redo move into the daily card the next time Today opens.
- **The daily card sits above Optional bonus.**
- **The orange time warning on the bonus offers is gone.** It took room for nothing.
- **"Loading today's daily…" now shows why it is stuck.** If the background worker does not answer (an older build still loaded: reload the extension) or reports an error, the card says so and offers *Try again*.

## 0.19.1

### Fixed
- **The side panel now recognizes the LeetCode daily.** On the daily's problem page it used to say "Not in the NeetCode 150". It now shows a small panel: the title, difficulty and LeetCode topic tags, then *Start the daily*, and once started the timer and Finish form (a detected Accepted still opens Finish). No hints, notes, metadata or history. Any problem you started from the daily is recognized the same way later, and the panel asks for the cached daily when the daily is turned on.

## 0.19.0

### Added
- **LeetCode daily.** Today has an optional *LeetCode daily* card: turn it on with one click and the extension reads today's problem of the day (name, difficulty, topic tags) from leetcode.com, anonymously, once a day. *Start the daily* gives it a timer and the usual Finish form, as optional extra practice: it never counts toward pace, the daily cap or the 100 program problems.
- **Outside the NeetCode 150.** The daily is usually not in the list, so it is stored with its own title, difficulty and LeetCode topic tags (`state.extraProblems`) instead of a roadmap category. It shows in Logs, the Calendar and the side panel; it never enters the Roadmap, the queue or the bonus pool. A daily that is a NeetCode 150 problem just starts that problem.
- **Light review.** Solved alone, a daily is finished. With a hint, the solution or when stuck, it comes back once as a rebuild 3 days later (and a Solo rebuild closes it).

## 0.18.0

### Added
- **Roadmap: planned by day 60.** Next to what you have worked, the Roadmap now shows what your plan will have covered by the last program day if every day is done as planned: *NeetCode 150 42/150 → 95 by day 60 · Blind 75 26/75 → 53 by day 60*. The same count is on the Easy/Medium/Hard tiles, every tree node and category card, and the progress bars show it as a lighter band behind the worked part. An unworked problem the plan reaches shows *Planned · Day n* in its row. It uses the same forecast as the Calendar, so it follows your daily cap and budgets (on the author's export: 95 by day 60 at a 180-minute cap, about 108 at 210).

## 0.17.0

### Changed (UI/UX)
- **Side panel rework.** The full-width *Focus mode* button is gone: Focus mode, a *Dashboard ↗* link and *Shortcuts* sit in one compact toolbar, with the training day and core progress on problem pages.
- **Problem header** is shorter: the LeetCode link sits next to the title, and program position, next review ("Blind today") and attempts share one line. *Attempt history* is folded with its count.
- **No Blind spoiler:** while a Blind review of the problem is open, the header shows *Category hidden* instead of the category.
- **Checklist** (any non-problem page): a progress bar, then what is left, then the optional bonus offers under their own heading, then the finished items folded under *Done today (n)*. Each row puts the title first with type, difficulty and minutes below it. The intro card became a one-line hint.

## 0.16.0

### Changed
- **Bonus problems have a light review plan.** A finished bonus now comes back **twice as a rebuild**, 2 and 6 days later, and that is all: no recall, resolve or blind. The last rebuild done solo marks the problem as reviewed; a failed rebuild still plans a retry. A bonus finished earlier is migrated once: its planned recall, resolve and blind are retired (shown as *Replaced* in Logs and not as carried work in the Calendar) and the rebuilds are topped up to two.

### Changed (UI/UX)
- **Logs:** the summary and all filters are one toolbar card, and the table follows right away. *Activity minutes* and *Pace by month* moved below the table into collapsible sections. The table is denser: date with program day ("Nov 7 · D23"), time against budget with the delta in one cell, category under the problem, hints next to the outcome. The "Saved at ..." text is gone from the date (the timestamp is a tooltip), which only some old rows had. New **Month** filter with previous/next.
- **Replaced reviews are no longer "Skipped".** When a review is done late or early or a result is corrected, the app retires the old scheduled review. Those rows (22 on the author's export) now read *Replaced* and are hidden unless *Show replaced* is ticked; only reviews you really skipped stay *Skipped*.
- **Weekly review** has charts: KPI tiles with the change against the previous week, minutes per day against the previous week, an outcome mix bar and category bars (amber = needed help).
- **Practice:** segmented tabs, aligned setup forms (pool, difficulty, category and length in one row), primary actions, and drill answers as full-width options that show correct and wrong.
- **Calendar:** the 60 days are split into *Days 1–30* and *Days 31–60*. Every cell has the same layout: day, date, then **"8/9 done" and the minutes logged**; planned, carried and extra counts moved to the tooltip. Future cells show the same forecast as their popover ("~9 activities · ~2h50"), from one forward run of the planner, instead of only the reviews already scheduled (which made late days look nearly empty and consolidation days show 0). Replaced reviews are no longer listed as *Skipped* in a day. The overview no longer repeats the worked total (it is on Today) and its hints moved to tooltips; the LeetCode streak shows one number (longest and active days on hover).
- **Today:** less text. The 04:00 training-day note, the planned target/cap, the pace explanation, the streak rule and the worked-total note are tooltips now; pace reads "37/38 new problems". The duplicate "Next: ..." line is gone, and the bonus card states its time note once instead of under every offer, without the repeated *Optional* badge.
- **Roadmap:** a lighter look (quieter borders and fills, tighter nodes), and the long explanations are folded under *How this works*. No layout changes.

## 0.15.0

### Changed
- **The expected pace now ends at 100 problems on day 60** (it was 84): phase 2 expects 24 new problems per 13 learning days. The queue stays at 104 problems. On a real export, running the program forward to day 60 gives 88 problems with the 180-minute cap, 96 with 195, 100 with 210 and 104 with 240, so raise the daily cap to about 210 minutes; below that the pace reads behind, which is the intended warning.
- **Lower default time budget for new problems:** 15 / 25 / 30 minutes (Easy / Medium / Hard) instead of 25 / 40 / 50, the same as a re-solve. Recall, rebuild, resolve and blind are unchanged. Custom budgets are untouched.
- **Counters show the plan, not the queue:** the Calendar's *Problems learned* and Today's *Program* counter now read x/100, the 100 problems the 60-day calendar plans, instead of the 104-problem queue (which stays a little longer for faster users).
- **Settings:** the daily target and cap inputs accepted only 1, 6, 11, ... 146, 151, 156 (step 5 counted from 1), so 150 or 180 failed with "Please enter a valid value. The two nearest values are ...". Any whole number of minutes is accepted now.
- **Today, Pace:** the hint now reads "37 new done · 38 expected by yesterday (2 due today)", the figure the "behind" label is measured against, instead of the end-of-today expectation.
- **Reviews of finished bonus problems** are listed in the *Optional bonus problems* card, not in the main checklist. They are still scheduled and still count toward the planned time and the cap.

## 0.14.0

### Changed (UI/UX)
- **Today** has two columns on wide screens: the activities in the main column, the day's numbers (logged, planned, pace, streak, worked total) in a sticky column beside them. On narrow screens it stays one column.
- **Finished activities fold away** under *Finished today (n)*, so the open work is what you see first. A problem with an open attempt stays in the open list with all its attempts.
- **Shorter cards:** a planned card shows the gist of its instruction (for example "Retrieval only, no editor and no code.") with *more* for the rest. A started card, and the side panel's focus mode, show the whole instruction.
- **Bonus offers:** the time notes are an amber line instead of a red banner (the offers are optional), and the explanation folds under *How bonuses work*.
- **Calendar:** clicking a day scrolls its detail into view.
- **Roadmap** and Today use a wider page (1240 px instead of 900 px).
- Long explanations on Weekly review, Practice, the Logs pace chart and the Settings time budgets fold under *How this works*.

No data or behaviour change.

## 0.13.1

### Fixed
- The Calendar no longer counts a retired duplicate review as "carried". A skipped review whose twin (same problem and type) was finished within the previous 7 days is shown as skipped, so a day no longer shows "carried 2" for reviews that had nothing left to do.

### Changed
- Recall, Rebuild and Re-solve now have distinct instructions: Recall is retrieval only (no editor, write the approach, edge cases and complexity from memory), Rebuild rewrites the solution from your own notes, Re-solve is interview conditions (blank editor, timer, no notes). Intervals and budgets are unchanged.

## 0.13.0

### Added
- **Calibrate from my logs** (Settings → Time budgets): fills the budget table with your own median times plus a 25% margin for every activity type and difficulty with at least 5 finished activities, and lists each calibrated cell (median, samples, old and new value). Nothing is saved until you press Save budgets; the defaults are unchanged. The default estimates are about twice what many people need, which made the planner think days were full: on the author's logs, running the program forward to day 60 reaches 85 of the 104 queue problems with the defaults and all 104 with calibrated budgets.

### Changed
- **Phase 2 (days 31–60) now has 54 problems** instead of 36, so the program queue is **104 problems** (114 with the benchmark problems): the 18 Mediums that were bonus offers move into the queue, in roadmap order. The expected pace for days 31–60 stays 5 new problems per 4 learning days (the baseline with the default estimates), so the longer queue only gives faster users more to work on. The bonus pool is now **29 problems** (12 Mediums and the 17 free Hards). A bonus problem you finished before and that is now in the queue counts as a learned program problem.
- Program counter *x/104*; benchmarks *x/10*.

No new dependency or permission. The stored data format is unchanged. Update all synced computers.

## 0.12.0

### Changed
- **The program is now 60 days.** Days 1–30 are unchanged; days 31–60 are a second, deeper pass over the same roadmap categories with 36 more problems (the queue is 86 problems, `PHASE_TWO_QUEUE`), consolidation days every seventh day (35, 42, 49, 56) and benchmark pairs on days 45 and 60 (a Medium and a Hard, unseen). The expected pace from day 31 is 5 new problems per 4 learning days, because the reviews then fill about half of the daily budget. Your start date and history are unchanged; the new problems are appended to the queue automatically.
- The **bonus pool** is now 47 problems: the Mediums that did not fit the 60 days plus the 17 free Hards. A bonus problem you already finished before 0.12 that is now part of the queue counts as a learned program problem (and as ahead of pace) instead of a bonus.
- Calendar: **optional practice no longer counts as planned work.** A day with extra re-solves used to show, for example, "planned 17 · ~5h28 planned" when 10 items were planned; it now shows the real plan and a separate "+7 extra". Extras still count as done and as logged time. The "Plan done" ratio is unchanged.
- The Calendar lists 60 days, with "After day 60" for later review days; the activity heatmap shows program days 1–60; the program counter is *x/86* and benchmarks *x/10*.

### Added
- **Day 30 and Day 60 retrospectives** on the Calendar: problems learned (and how many solo the first time), days practised, plan-done days, logged time, reviews by type (solo rate, median time), the weakest categories (at least three attempts) and the benchmark pairs. Locked with its date during the last week of each phase, read-only, built from your logs.
- Hints for the 41 problems that joined the program, the benchmarks or the bonus pool.

No new dependency or permission. The stored data format is unchanged. Update all synced computers: older builds do not know the phase 2 queue, so they would keep treating those problems as bonus.

## 0.11.0

### Changed
- Training days now change at **04:00 local time** throughout the plan, dashboard, side panel, app streak, calendar, weekly review and reminders. Finish assigns the save-time training date automatically, with no Today/Yesterday choice. Saving at 01:00 credits the previous calendar date; saving at/after 04:00 credits the new date regardless of timer start time. Existing logs are not redated.
- The day-rollover alarm now fires at 04:00 (retaining its legacy alarm ID). Review intervals remain measured in dates; D+1 no longer activates at midnight during the same evening's session.

### Added
- Actual save timestamps (`Activity.completedAtMs`, optional for legacy records), shown in Logs and attempt history and retained by JSON backups, sync and audited result corrections.
- **Missed benchmarks** in Today and the side panel: unstarted reserved pairs remain accessible without forcing them into the daily core budget. They keep their original due date but completion credits the current training day. Done/skipped benchmarks are never recreated.

No new dependency or permission. Update all synced computers to use the same day-boundary rule.

## 0.10.0

No new permission and no new dependency. Optional state fields are additive, so older backups import unchanged;
new records and values are covered by the sync merge (see `docs/sync.md`).

### Added
- **Two-problem interview session** (Practice → Interview simulation): two different problems from the same pool, a per-problem timer with a visible 45-minute banner (no sound, nothing ends automatically), an optional skippable 5-minute break (problem 2 never starts by itself), a checklist and self-rating per problem, and one summary that saves two linked simulation records at once (optional `sessionId`, `part`, `sessionReflection`). History shows them as one session. The single simulation is unchanged.
- **Pace by month** in Logs: median logged minutes per completion month and difficulty for first attempts and for reviews, with sample counts, hollow markers under three samples, an editorial 15/30/45-minute guideline line labelled as not data, and a separate simulation-duration overlay. No trend or forecast.
- **Interview prep** (Practice → Interview prep, optional `interviewPrep`): a company and a date up to 365 days ahead with a read-only summary (days left, the company's documented problems with your status, untouched, slowest and fragile ones, reviews already scheduled before the date). It never schedules or changes anything.
- **LeetCode settings in the JSON backup**: Export JSON can include the LeetCode username and the two detection switches (checkbox, on by default); import restores them only if the file has the section and you tick the option. A malformed section refuses the whole file. Events and the streak cache are never exported.
- **Side-panel shortcuts**: Alt+T timer, Alt+R Finish, Alt+1…4 outcome, Alt+Enter save, Alt+? list; ignored while typing in a field. Alt+Shift+L is unchanged.
- **Appearance** in Settings: theme (system, dark, light) and text size (small, normal, large), stored on this device only (not exported, not synced, kept by Reset all data). The light palette was retuned so text meets 4.5:1 contrast, and the Settings budget table no longer overflows at 360 px.
- **Setting `eveningOnlyIfOpen`** (optional, absent = on): *Only remind in the evening if today is not done*.

### Changed
- The evening notification now reads `Today: 3 done, 1 left, 95 min logged` and, by default, is skipped once nothing is left in today's plan. It used to stay quiet once the daily target minutes were met, so a day with the target met but items left now still gets the summary. The midnight alarm clears the previous day's notifications.
- Simulation records can now also appear, as a separate labelled series, in the Logs pace chart; they are still never added to logged minutes, totals, pace, streak or the weekly review.

## 0.9.3

### Fixed
- Accepted detection: the observer scripts now load on every leetcode.com page instead of only `/problems/*`, so a problem opened by in-page navigation (for example from the problem list) no longer needs a manual reload to be observed. No new permission; events are still only emitted on problem pages.

## 0.9.2

### Added
- Amazon and Microsoft logos (Amazon: Font Awesome Free, CC BY 4.0, credited in `docs/third-party.md`; Microsoft: gilbarbara/logos, CC0). Bloomberg keeps a monogram: no redistributable open icon exists.

## 0.9.1

### Changed
- **Activity minutes** moved from Calendar to **Logs**, and its program-days and recent-12-weeks grids now sit side by side (wrapping only when narrow).
- Roadmap's third layout is labelled **List** instead of **All**, so it no longer reads as a third catalog next to NeetCode 150 / Blind 75 (stored value unchanged).
- The favorite star moved to the end of each row so problem titles line up.

### Added
- **Group by company** in List (optional `settings.roadmapGroup`, schema 1 unchanged): one group per company with documented evidence, undocumented problems last.
- Company logos (bundled Simple Icons CC0 paths for nine companies; monogram for Amazon, Microsoft and Bloomberg). No remote request; trademarks stay with their owners.

## 0.9.0

> ### ⚠️ One-time migration required: the extension ID changes
>
> This release pins a fixed extension ID, **`ghpljfdplcicmcfoemfifmmibbdjcmja`**, on every computer (the
> manifest now carries a public `key`). Chrome therefore treats the new build as a **different extension**
> from the one you have loaded, and its data does not move over by itself. Do this once on each computer
> that already has data, **in this order**:
>
> 1. In the **old** install open **Settings → Your data** and click **Export JSON** to save a backup file.
>    Keep the file; do not skip this step.
> 2. Update the code and run `npm run build`.
> 3. Open `chrome://extensions`, **Remove** the old unpacked LeetCode Assist, then click **Load unpacked**
>    and choose the new `.output/chrome-mv3` folder. Confirm the shown ID is
>    `ghpljfdplcicmcfoemfifmmibbdjcmja`.
> 4. In the new install open **Settings → Your data → Import JSON…** and choose the file from step 1.
> 5. Only if you want sync: do steps 1–4 on **every** computer that has data, then turn on
>    **Settings → Sync** on each. A computer with only first-run defaults adopts the cloud copy; computers
>    that both have data merge record by record and ask you to choose where the same record differs (for
>    example different start dates).
>
> **The JSON export contains only program data.** LeetCode detection settings and events, the LeetCode
> username/preferences and the sync settings (enabled flag, device name) are **not** in the file: after the
> migration re-enable detection and your LeetCode preferences, re-enter the username if you used it, and
> turn sync on again.
>
> A fresh install with no data needs no migration. Data stored under the old ID stays on disk until that
> extension is removed. No private key is stored or committed; only the public key is in the manifest.
> Storage `version: 1` is unchanged and older backups import as before.

### Added
- **Optional automatic sync** (Settings → Sync, **off by default**) between your own Windows and Mac
  Chrome through `chrome.storage.sync` (same Google account, Chrome sync on for extensions, same extension
  ID). The background worker owns uploads: the snapshot is gzip + base64, split into checksummed chunks
  published as a new generation, inside Chrome's 100 KiB total / 8 KiB per item / 512 item / write-rate
  quotas (changes batched about 20 s, uploads ≥ 30 s apart). Records merge three-way against the last synced
  copy: activities by id, notes and checks/statuses/favorites by problem, saved filters/simulations/drill
  results by id, each setting, and the queue. A record changed differently on both computers becomes a
  **conflict** you resolve per record (*Keep this device* / *Take other device*, or keep all from this
  device); everything else keeps merging. A running timer is never silently overwritten (another computer's
  running timer is applied only once it is paused or finished). A local backup (last three, ≤ 4 MiB) is saved
  before every merge or choice that changes data and can be restored under **Your data**. If the data does not
  fit, sync pauses with a message; manual export/import always works. Corrupt or partial cloud data is ignored,
  with an explicit **Replace cloud copy** recovery. Notes and code snippets are included in Chrome sync when
  enabled; detection, LeetCode profile/preferences, sync settings and backups stay local. Importing or
  restoring a backup propagates as a local change, and *Reset* clears only this computer. Real two-computer
  propagation could not be tested automatically (mocked quotas only). See `docs/sync.md`.
- **Practice** (dashboard → Practice), voluntary and separate from the program:
  - **Interview simulation**: 25/35/45-minute countdown, an eight-step checklist, self-rating and a short
    reflection saved to a history. Default pool is problems you have worked on (or explicitly include unworked
    ones, with a warning). Tags, similar questions, notes and hints are not shown during a session; Accepted
    detection does not finish or score a simulation. Unfinished sessions exist only while the page is open.
  - **Company interviews**: a company pool needs at least **five distinct documented problems** (exact topics
    and qualified variants both count; one problem from several sources counts once). Enabled from public
    candidate self-reports: **Amazon 14, Meta 9, NVIDIA 9, Apple 8, Bloomberg 7 (8 documented; its LRU Cache row reports a design discussion with no coding and is excluded), Google 6, Microsoft 6, Uber 5**.
    **Shopify, Stripe, Datadog and Snowflake have no qualifying reports and show “Not enough documented data”**
    (absence is not evidence that they never ask coding questions). Draws use documented problems only, with an
    editorial 3:1 weight for exact over variant-only topics; this is not interview frequency or a hiring
    prediction. History discloses each topic's source, qualification, known dates and caveats.
  - **Pattern drills**: original one-line prompts, pseudo-code outlines and explanations for all 50 program
    problems; multiple-choice technique, data-structure and outline questions with immediate feedback and a
    saved score history. Worked-only by default; unworked technique/structure questions need a warning toggle,
    pseudo-code questions never include unworked problems, and *Hide techniques* disables drills until you enable
    them locally.
  - Practice never creates scheduled work, reviews, status changes, program counts, pace, worked totals,
    logged-minutes totals, heatmaps or streak, and the weekly review does not show it. Results appear only in
    Practice and JSON backups. See `docs/optional-practice.md`.
- **Company evidence expanded** from one Amazon variation to **66 source-backed rows / 65 distinct
  company–problem pairs** across eight companies (46 exact-topic mappings, 19 qualified variants; the earlier
  Amazon LRU Cache variation is retained as a separate source). Roadmap → All offers all eight companies in the
  evidence filter and renders new source/date/caveat fields. Evidence is uncorroborated public candidate
  self-reports (many on mirror sites that may be reworded); it is not official company tags or frequency data.
  Per-company coverage, thresholds and limitations: `docs/roadmap-metadata.md`.
- **Side-panel Focus mode**: shows only the current activity, instructions, timer, hints and Finish form, with an
  *Focus mode* toggle (one stable label with a pressed state); the preference persists. The detection panel
  becomes a one-line summary. Timers and unsaved Finish edits survive toggling, and detection plus Accepted
  auto-Finish keep working.
- **Favorites**: independent stars on every Roadmap row and the problem sheet, and a *Favorites only* filter in All.
  They do not affect solved checks, progress or scheduling.
- **Saved All filters**: save, apply, rename and delete named filter sets; they apply to the current catalog.
- **Calendar → Activity minutes** heatmap: logged minutes per day for program days 1–30 and the last 12 weeks,
  from completed logs only; it does not change the streak or plan-done rules.
- **Settings → Your data → Export all notes (.md)**: a readable Markdown export of every saved note (JSON stays
  the restore format).

### Changed
- The manifest `key` fixes the extension ID (see the migration above). No new permissions (`storage` already
  covers `chrome.storage.sync`).
- Long labelled `<select>` options (saved filter names, company pools) now shrink instead of widening a narrow
  page or side panel.
- The Settings reset text explains that, with sync on, reset clears only this computer.

### Notes
- Storage `version: 1` is unchanged. New fields are optional: `settings.sidePanelFocus`, `favorites`,
  `savedRoadmapFilters`, `simulations`, `drillSessions`. Backups from earlier versions import unchanged.
- The fixed 50-problem program and order, budgets, review intervals and scheduling, timers, optional bonuses,
  Accepted auto-Finish, detection visibility, result corrections, the weekly review and Roadmap All behaviour
  are unchanged.
- Original content only: no copied editorials or solutions, no premium-derived company data, no live LeetCode
  API dependency, and no company logos (permissions were not established).
- Chrome sync is last-writer-wins and the generation check cannot fully exclude two uploads in the same instant.
  A device whose upload was overwritten unseen merges against its pre-upload base on its next pass, so its changes
  are kept (the overwriting device's changes are merged in too) and a local backup exists. Chrome may delay or throttle sync.
- *Replace cloud copy* is offered only for an unreadable cloud copy or a full quota and saves a readable copy as a
  local backup first; failed uploads clean up their staged chunks; JSON import saves a local backup first when sync is on.

## 0.8.0

### Added
- **Roadmap → All:** browse all 150 or 75 catalog problems in existing category order, with collapsible
  categories, Compact/Detailed rows and conjunctive local filters. Match counts are separate from catalog
  progress; catalog/layout changes discard filters. Tree/Grid and shared check/status semantics are retained.
- Original editorial data-structure/technique tags for all 150 and **437 curated similar-question links**
  (1–3 per problem), with relation, rationale, difficulty, progress and navigation. These are not official
  LeetCode recommendations and never schedule practice or expand the fixed 50-problem program.
- Shared sheet/side-panel metadata disclosure with source-qualified company evidence. Review and side-panel
  content starts collapsed; closed disclosures do not mount tags/rationales. Hide-hints removes Detailed
  row tags and clears/disables technique/data-structure filters.
- Optional schema-1 layout/detail/hide-hints preferences; existing backups remain importable.
- Detailed company badges include a keyboard/touch-accessible **Source and caveats** disclosure with the
  qualified association, attribution link, known/unknown dates and self-report limitations.

### Notes
- Company coverage is **one uncorroborated Amazon LRU Cache variation report**, not an exact canonical
  attribution; **zero verified exact canonical pairs**. Twelve text company definitions do not imply twelve
  evidence datasets. Only Amazon is filterable; other pairs remain not documented, not “never asked”.
  Source qualifications, unknown publication/interview year and integration-snapshot caveats are preserved.
- No real company logos: text-name fallback is used because logo asset permissions were not established.
  No new network dependency, copied solutions/editorials, permissions, schema migration or scheduling change.
  Program/order, budgets, reviews, progress, independent timers, bonuses, Accepted auto-Finish and detection
  visibility retain their existing behavior. See `docs/roadmap-metadata.md` for provenance and limitations.

## 0.7.0

### Added
- **Weekly review:** read-only rolling 7-day vs previous 7-day comparison, with older-window navigation.
  Shows distinct/first-worked problems, activity/time totals, category help use and independent scheduled
  review successes. Fragile problems cite the latest eligible evidence; immediate extra repeats do not
  inflate independent-review progress or erase a help-dependent scheduled review. No automatic plan changes.
- **Logs → Correct…:** edit a saved duration, completion date or outcome, preview before/after values and
  review changes, then explicitly confirm. Duration-only edits preserve the schedule. Date/outcome edits
  reconstruct unstarted scheduled reviews from completed evidence; manual moves may change, visibly in preview.
  Done/started attempts and optional practice are protected; retired plans remain as skipped records.
- Correction audits retain original values in JSON backups. Date bounds preserve completed-attempt order;
  stale previews are rejected if related data/settings or the local date change. Export a backup before
  major changes. Optional audit fields preserve the existing version-1 schema and old-data compatibility.

### Changed
- Today shows unfinished problem groups first and finished groups below, preserving order within each
  partition and chronological attempt rows. LeetCode links stay in a reserved top-right header area.
- **Show detection status in side panel** is an independent Settings option, **off by default**. Hiding it
  does not disable submission observation or automatic Accepted → Finish. Diagnostics stay in Settings.

### Notes
- Existing program order, 50 required problems, budgets and review rules remain unchanged. Only a confirmed
  correction can alter its problem's scheduled reviews/status; the weekly view never writes data.
- Native Chrome synthetic-layout checks covered classic/grouped card links, the weekly view and the correction
  dialog at desktop and 360px-constrained widths without horizontal page/dialog overflow. Functional tests
  use mocked storage; no real account, authenticated request or installed-extension session was accessed.

## 0.6.6

### Changed
- A problem with only one activity keeps the original unnumbered card, without the extra group heading or
  activity counter. The shared heading and #1/#2/#3 rows appear only when that problem has multiple activities.
- Switching between one and several attempts preserves an open Finish form, including its outcome, date and
  edited minutes. Compact side-panel problem links still open the dashboard. No activity data or rules change.

## 0.6.5

### Added
- **LeetCode detection status** above the side-panel content and in Settings: on/off, latest recorded Submit
  and Accepted with local timestamps, problem names and language when available. Existing saved events
  update the indicator without refreshing the extension page.
- Contextual feedback for the open problem: no events yet, Submit without a later result, unsuccessful
  verdict, or Accepted with no activity currently started. An older Accepted or another problem's result
  never masks the latest Submit's missing result. The global observations stay visible when switching tabs.
- **Why did Finish not open?** help explains reload/start/panel visibility, historical results, Cancel and
  manual Save result. A Settings shortcut opens the existing detection controls.

### Notes
- On means the detection setting is enabled, **not that the observer is connected**. This feature reads
  the existing capped event list only: no connection probe, extra request, heartbeat, new permission or
  storage migration. Turning detection off preserves old observations; Clear detected events clears them.
- Activity grouping, timers, Accepted-triggered Finish, saved history and review scheduling are unchanged.
  Regression tests cover watched storage updates, disabling/clearing, current-problem scope and Finish.

## 0.6.4

### Changed
- **One problem card, several attempts.** Today groups repeated activities by problem within each section:
  one heading, then compact chronological rows such as Recall → Re-solve → Re-solve. Each row keeps its
  own outcome, duration and hints, and an open attempt retains its timer, Finish and secondary actions.
- The side panel shares the same grouped layout, with the repeat-practice action inside the group instead
  of a separate card. Its general checklist summarizes repeated types (for example Re-solve ×2) with one
  Open button per problem. Extra attempts are explicitly labelled Extra practice.

### Notes
- Presentation only: all attempts and IDs remain independent in history/Logs/CSV. Activity counts, logged
  time, distinct-problem totals, review scheduling, program order and budgets are unchanged. Today still
  separates optional bonus offers and carried-over work. No storage migration or new permission is needed.
- Automated DOM tests cover repeated attempts, active timers, Finish dates and fresh Accepted/Cancel behavior.
  A synthetic Chrome rendering of the shared card was checked at 900px and 360px container widths without
  horizontal overflow; this is not a live installed-extension or LeetCode-account validation.

## 0.6.3

### Added
- **Finish → Completed on: Today / Yesterday.** Log a late-night activity for the previous day's session
  without moving the whole program back. The chosen local date drives the app log, calendar, streak and
  review schedule; the timer still uses real elapsed time. A D+1 review can consequently be due today.
  The choice is available in Today and the side panel, including the Accepted-opened Finish form.

### Fixed
- An open form keeps its selected calendar date across midnight. Dates older than yesterday or in the future
  are rejected at save time; errors keep the form and its values, and pending saves cannot be submitted twice.
- Backdated benchmarks no longer appear in their original day's checklist. A regenerated new-problem card
  logged for yesterday fulfills that day's unopened calendar slot instead of showing both done and missed.
  No history records are deleted or rewritten by that display reconciliation.

### Notes
- Only activities not yet completed can use this choice; already-saved results are not edited. The midnight
  boundary, 50-problem queue, time budgets and review intervals stay unchanged. No storage schema migration
  is needed. This does not change LeetCode's own submission dates or public streak.

## 0.6.2

### Fixed
- Accepted detection now recognizes LeetCode's `/submissions/detail/<id>/v2/check/` route as well as the
  legacy `/check/` route. The missing `/v2/` match explained submissions being recorded without any results.
  Both versions of a submission check share the same deduplication key; Run Code requests remain excluded.

### Changed
- A fresh **Accepted** received while the matching started activity is visible in the side panel now pauses
  its timer and opens **Finish** automatically. **Save result** still requires your confirmation; the
  extension never decides your outcome or completes an activity on its own. Hints still pre-select Hint.
- Historical events, switching/starting an activity and repeated storage updates do not auto-open a form.
  Cancel does not reopen the same event, and an already-open manual form keeps its selected outcome.
  Older results still offer the manual Finish button.
- Settings explains the submissions-without-results diagnostic and how to report a route without private data.

### Notes
- Reload the extension, then reload the LeetCode tab. Keep the side panel open and start the activity before
  submitting. No previously missed result is recovered automatically; finish it manually if needed.
- The v2 route and whitelisted fields were corroborated by a user's browser report. Fetch/XHR and the
  observer-to-storage-to-Finish flow are tested with synthetic fixtures; the repaired extension has not yet
  been verified end to end in a live LeetCode session. Permissions and saved-data schemas are unchanged.

## 0.6.1

### Fixed
- The Calendar overview and LeetCode streak cards now stretch to the same height when side by side.
  On narrow screens, stacked cards keep their natural heights; no fixed height or clipping is used.

## 0.6.0

### Added
- **Two renewable bonus suggestions.** Today (and the side panel checklist) now offers **two** optional bonus
  problems instead of one. They are stored, so they survive reloads and days, and a started one keeps its timer.
  Finishing or skipping one refills the slot at once, as often as you like. Bonus problems are clearly marked
  *optional*: not part of the core plan time, pace, reminders, the toolbar badge or the projections, and they
  never become debt. Each card says how much time starting it adds and warns explicitly when that would go past
  your daily target or the cap. They are shown even when the core plan already fills the cap.
- **Readiness rule for suggestions.** A bonus problem is only offered when its category is ready: a problem of
  that category was already worked or is in today's core plan, or every prerequisite category of the roadmap was
  introduced. Graphs or Dynamic Programming therefore stay locked until Backtracking is worked. When fewer than
  two can be offered, the card says why and which category to start next. A skipped problem moves behind the
  ones never skipped; it is postponed, not deleted.
- **Bigger bonus pool: 46 problems** (was 28), with 18 more Mediums (Arrays, Two Pointers, Sliding Window, Linked
  List, Bit Manipulation and more) and original three-level hints for each. The old 28 keep their relative
  order; the pool still has no Easy and one Hard.
- **Distinct problems worked.** A compact total on Today and on the Calendar overview: every problem with at
  least one finished attempt counts once, with the breakdown *Program x/50 · Benchmarks x/6 · Bonus x* (*Other*
  only when it is not zero). Reviews, blind and re-solve attempts and extra practice never add to it, and a bonus
  problem never replaces a program problem. It is derived from your history (no stored counter); the program
  counter *x/50* stays separate.
- **Blind 75 catalog in the Roadmap.** A *NeetCode 150 | Blind 75* selector, independent of *Tree | Grid* and
  stored as the optional `settings.roadmapCatalog`. Both counters (for example *NeetCode 150 12/150 · Blind 75
  7/75*) are always visible. Blind 75 is a subset of the NeetCode 150, so switching only filters the page: it
  never adds 150 + 75, resets anything or changes the plan, and both catalogs share the same statuses and
  checkboxes. The list is NeetCode's own Blind 75 flag (provenance in `src/data/blind75.ts`). Problems that need
  LeetCode Premium carry a **Premium** label and are never scheduled.

### Changed
- **Compact Calendar.** The overview and the LeetCode streak card now sit side by side in one summary row
  (from 1000 px wide, stacked below that) and the day grid follows directly, so the first row of days is visible
  in the tested 1366×768 and 1440×900 viewports (actual visibility depends on zoom and window size). The streak
  card is compact (Current / Longest / Active days, a 16-week heat
  grid, Refresh, username and *Updated* in one footer; UTC days, error and paused-refresh behaviour unchanged).
  Explanations and the start date editor moved behind *How these are counted* and *Change start date*. Today is
  the default day detail.
- The Calendar lists a finished bonus on the day it was completed with a *Bonus* badge; unopened offers never
  create missed-day debt. The day table scrolls inside its card and the top bar wraps on narrow screens, so the
  page no longer scrolls sideways.
- Stored data stays `version: 1`: `roadmapCatalog` is optional and older data is read as before. Existing
  one-per-day bonus records are read as offers and nothing is rewritten or deleted.
- The program is unchanged: the same 50 problems in the same order, the same benchmarks, budgets and review
  intervals.

### Fixed
- A bonus problem skipped on a later day is now dated to the day it was skipped (Calendar and Logs) instead of
  the day it was first offered. Retired older duplicates are re-dated the same way; nothing is deleted.
- The time-impact line of a bonus offer now also counts a bonus problem that is already running.
- The side panel now persists and replenishes offers even when Today is never opened. Pending offers keep
  their IDs across midnight and neither a reload nor another surface creates duplicates.

### Notes
- Layout was checked in a headless Chrome with mocked extension APIs, not in a live extension install. The
  extension was not run in Chrome with a real LeetCode session, and the LeetCode API behaviour stays
  **not live-verified**.
- Finished bonus problems add their own four reviews as core work, so many of them can crowd out new program
  problems on later days (no daily limit by design).
- Running the test suite needs Node 22.22.2+ or 24.15+ (jsdom 30); the README no longer says Node 20+.

## 0.5.0

### Added
- **Accepted detection (passive):** a content script watches the submit and result responses LeetCode
  already makes in your own browser. When a problem you have in progress is Accepted, the side panel
  offers "Accepted at 23:14 (Python3) — finish this activity?" with the number of earlier failed
  attempts. It pre-fills the finish form (time from the timer, Solo only when no hint was used) and never
  completes anything for you. Only the verdict text, language, problem and time are kept (last 200
  events, on this device). Settings has a "LeetCode detection" card (switch, diagnostics, clear events,
  privacy note). The contract is inferred and not live-verified: see `docs/leetcode-api.md`.
- **LeetCode submission streak:** an optional LeetCode username (Settings) powers a card on the Calendar
  page: current and longest streak, active days this year and a 16-week heat grid, computed locally from
  your public submission calendar (UTC days). Anonymous request with timeout and size limit, no retries,
  at most hourly plus a Refresh button; a 429 or access-denied answer pauses it for 15 minutes.
- **Timer colours:** green under 75% of the budget, amber ("near limit") up to 100% and red
  ("over budget") beyond, neutral when paused, always with an icon and text. New problems also show
  help-ladder cues at 15 min (consider a hint) and 35 min (read the solution, then re-code it).

### Changed
- **Shorter default review budgets** (Easy / Medium / Hard, minutes): recall 5/8/10, rebuild 10/15/18,
  retry 10/15/18, resolve 15/25/30, blind 15/20/25; new problems stay 25/40/50. The 0.4.0 values made
  the plan impossible to finish. Settings overrides still apply.
- **Every free Easy problem is in the program**: 9 added (linked list cycle, diameter of binary tree,
  subtree of another tree, plus one, single number, number of 1 bits, counting bits, reverse bits,
  missing number); Meeting Rooms is Premium and left out. The queue is now **50 problems with no Hard**;
  both Hards were removed.
- Ten Mediums that no longer fit in 30 days moved to the front of their category in the bonus pool
  (generate parentheses, word search, clone graph, house robber II, longest palindromic substring,
  decode ways, word break, jump game II, gas station, insert interval). The pool has 28 problems.
- **Soft overflow:** a normal day adds a third new problem when the next one is Easy and the day stays
  within the cap + 30 min. All 50 problems are introduced by day 29 with reviews on time. A problem
  postponed or skipped today is not offered again the same day.
- Pace and every "x/N" counter use the real queue length instead of a fixed 53. Following a third-Easy
  day reads "+1 ahead" until day 30.

## 0.4.0

### Added
- **Logs page** (`#/logs`, nav entry *Logs*): a table of every completed or skipped activity, newest first,
  with date, program day, type, problem (linked to its sheet) and difficulty, category, logged time,
  approach time, budget, delta against the budget, outcome, hints used and status (done, skipped,
  postponed). Filter by type, difficulty, outcome, category, date range and title search. A summary row
  shows the count, total time, average time against budget and the solo rate for the filtered set, and
  *Export CSV* downloads the filtered rows.
- **Editable time budgets**: Settings has a compact table (activity type by Easy / Medium / Hard) with a
  *Reset to defaults* button. Overrides are stored as the optional `settings.budgets` (integers 1-180);
  saved data without it keeps working and uses the defaults.

### Changed
- **Review budgets depend on difficulty**. Defaults in minutes (Easy / Medium / Hard): recall 5 / 15 / 20,
  rebuild 10 / 20 / 25, retry 10 / 20 / 25, re-solve 15 / 30 / 40, blind 15 / 25 / 35, new 25 / 40 / 50
  (a Hard new problem is now 50 instead of 40). Benchmarks stay at 30 per problem. Longer reviews mean
  fuller days, so fewer carried-over reviews fit under the cap and the planner may offer the bonus less
  often. Every consumer (planner, projection, calendar, reminders, cards) uses one function, so overrides
  apply everywhere.

## 0.3.0

### Added
- **Bonus pool**: the optional bonus is now taken from a separate pool of about 20 extra NeetCode 150
  problems outside the 53-problem program (Stack, Binary Search, Trees, Heap, Tries, Graphs, 2-D DP,
  Intervals, Math & Geometry, Bit Manipulation and more), with three-level hints. It is offered after the
  day's own problems when it fits under the cap, also on consolidation days and after day 30. A finished
  bonus starts the normal review cycle and counts as worked in the roadmap, but not toward pace or the
  program counter, and it no longer uses up the program queue. Bonus problems carry a **Bonus** badge
  (Today, side panel, Calendar, roadmap, problem sheet) and can be skipped, not postponed.

### Changed
- **Calendar**: the "Daily goal met" indicator is replaced by **Plan done**: a day counts when at least
  80% of its core activities (due that day, excluding optional practice, the bonus and postponed
  problems) are done. The tile reads "n of m days" over the elapsed days that had core activities, and
  done days show a *Plan done* badge. A new **Time logged** tile shows the last 7 days with the
  all-time total as hint. The streak rule is unchanged.

## 0.2.1

### Fixed
- **Pace** no longer shows "behind" the morning of a day: it compares with what earlier days required
  (behind), what today requires (on pace) and beyond that (ahead).
- **Skipping a new problem** (for example the optional bonus) no longer removes it from the program: it
  returns to the queue.
- **Roadmap** lists show a problem as checked (and locked) once it is worked in the plan, not only when
  ticked by hand.

### Changed
- **Benchmark problems enter the review cycle** (recall D+1, rebuild D+3, resolve D+7, blind D+21) and count
  as worked in the roadmap. Benchmarks already completed are backfilled from their completion date. They
  still do not count toward the new-problem pace.

## 0.2.0

### Added
- **Roadmap tree view**: a Tree | Grid toggle (remembered in settings). The tree draws the NeetCode
  prerequisite graph left to right with progress (worked / solo in review / consolidating) and
  Easy/Medium/Hard counters per node; selecting a node lists its problems below.
- **Calendar**: an overall progress header (program problems learned x/53, days elapsed x/30), a minutes
  bar in every day cell, and a keyboard-accessible popover on hover or focus that lists the day's
  activities with estimated minutes and a total. Future days show a **projected** plan computed with
  the planner, assuming each day's plan is done as scheduled.
- **Move…** for planned reviews (Today cards and Calendar day detail): pick a new date from today up to 60 days ahead;
  history is kept and the merge rule still applies.
- **Postpone** for new problems (replaces the destructive Skip): the problem moves back in the queue
  behind the next two and is never removed from the program.
- **Hints**: three progressive hints (nudge, insight, sketch) for the program and benchmark problems, in
  the side panel and on the problem sheet. Each reveal is stored on the activity (`hintsUsed`), shown in
  the attempt history, and pre-selects **Hint** in the outcome form (it can still be changed).
- **Side panel**: richer problem view (difficulty, category, program position, today's activity and
  instruction, timer, status, attempt history, notes, outcome form, next review) and an **Open a LeetCode
  problem** state with today's checklist and an Open button per item.

### Changed
- The side panel is now **global for the window** instead of enabled per tab: it stays open while you
  switch or open tabs. The keyboard shortcut opens it for the current window.
- Clicking a LeetCode problem link in the dashboard also opens the side panel (best effort).
- Skipping a started review now reads **Stop, redo tomorrow**; unstarted reviews use **Move…**.

## 0.1.0

- First release: 30-day program with queue-based planner, spaced reviews, timers, notes, roadmap grid,
  calendar, side panel, notifications and JSON backup.
