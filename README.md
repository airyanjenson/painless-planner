# Painless Planner

A small uni planner that runs in the browser and installs to an iPhone home screen.

This repository holds **only the app's code**. It contains no personal data: the app reads its data at run time from a separate **private** repository, using a fine-grained GitHub key that each device stores for itself.

- Today: next exam countdown, what's due this week, what changed on Moodle
- Uni: modules, deadlines, announcements, and the text of course files
- Settings: health of the background jobs, "Check Moodle now", appearance, key

Release checklist: bump `APP_VERSION` in `app.js` and `CACHE` in `sw.js` together, or installed copies keep the old app.
