# Knowledge base

Project knowledge about this repository. One file only; entries are grouped by category. Maintenance rules live in `AGENTS.md`.

## Terminology

Standard terms describe the layout shape of a surface, not the entry point that opens it. "Piano roll" names only the piano roll view. Legacy labels still exist in the UI, so replacing them is copy cleanup that does not change behavior.

| Term | Definition |
|---|---|
| NBS view | Default mode of the main editor (`#piano-roll`): the vertical axis is the NBS track rows, the left side is the track info panel, notes are addressed as `(tick, layer)`, and pitch only appears as a label inside a note block. |
| Segment view | View after `segmentsEditMode` is enabled: the vertical axis is the segment track rows, each row holds segment blocks and thumbnails, and left clicks inside the segment painting area go to the segment timeline. |
| Piano roll view | Full-height editor view with a 12-TET pitch axis from 0 to 87, a full piano keyboard on the left and a velocity lane at the bottom; it opens directly for the whole song or from a segment for that segment, and its scope can be switched in place. |

## Verifiable facts

| Topic | Fact |
|---|---|
| Server | The server is a single FastAPI application in `server/app.py`; the root `app.py` only loads it and calls `main()`, so `python app.py` and `uvicorn app:app` keep working. Browser assets are served from `src/static`. |
| Backend layout | Backend implementation lives in `server/`: `app.py` (application), `auto_update.py` (plugin), `vendor_cache.py` (plugin) and `__init__.py`; only the thin `app.py` entry point remains at the repository root. |
| Auto-update modes | Auto-update modes are `off` / `poll` / `webhook`; `poll.interval` and `webhook.cooldown` accept `[min, max]` with `90s` / `30m` / `12h` / `1d` or seconds; every check follows the configured branch head and a new commit sha triggers an update. |
| Update targets | Update targets always resolve to the configured branch head (`main@<sha>`), ignoring Releases and tags. |
| Self-update | A self-update backs up the tree, downloads and extracts the target archive, replaces the tree while preserving `config.yaml` and local data, restarts (`execv` for a Python entry script, `SIGHUP` for gunicorn), and keeps the latest backup for manual rollback. |
| Config migration | `config.yaml` migration appends only missing top-level keys and whole sections; nested keys such as `auto_update.webhook.cooldown` are not auto-added. |
| Frontend build scripts | `npm run build:vue` runs Vite, `npm run build` runs Vite then `tools/build/build_local.js`. |
| Vendor cache | `server/vendor_cache.py` prefetches pinned Font Awesome 6.5.1, TinySynth 1.1.3 and `@tonejs/midi` 2.0.28 into the gitignored `cache/vendor`, serves them from `/vendor/<path>`, rewrites matching URLs in the served HTML, and redirects to the upstream URL when a download fails. |
| Remaining external requests | The page still loads the analytics script from `analytics.xozet.com`; Google Fonts was removed because no stylesheet used Inter. |
| View modules | The three views are registered in `src/static/js/views/`: `nbs_view.js`, `segment_view.js` and `piano_roll_view.js`, coordinated by `view_manager.js`; the status-bar switch and `WebNBSViews.switchTo()` select the active view. |
| View switch layout | The status-bar switch is a full-height three-column tab strip that starts flush with the window's left edge: each tab stretches over the whole 32px bar with no vertical padding gap, columns are `minmax(64px, 1fr)` so all three stay exactly equal in every view and selected state, and the label font and weight are fixed on the component, so switching the active tab never changes any measurement. The active tab is a solid `--ctrl-accent-fill` block carrying a dark high-contrast label, with no floating knob, border or underline. Inactive labels use `--text-secondary`. It exposes `role="tablist"`/`role="tab"` with `aria-selected`, and responds to ArrowLeft/ArrowRight as well as clicks. |
| Piano roll scopes | Song scope reads and writes `state.notes` in place; segment scope reads and writes one segment's `notes`; scope changes compose with `segmentCompose()` or recapture with `segmentCaptureFromSong()`. |
| Absolute pitch axis | The piano view maps the vertical axis to sounding MIDI pitch in standard 12-TET: row index = actual MIDI − 21, A0 = 0 and C8 = 87. A note's row is `key + instrumentOffset(instrument)`, so the same pitch lands on the same row for every instrument. |
| Instrument range bands | Every instrument's NBS window is keys 33–57, percussion included; its sounding band is that window shifted by the instrument offset (harp 0, bass −24, flute +12, bells +24). Bands are not aligned between instruments, and rows outside the selected band are dimmed. |
| Instrument selection sync | `17-instrument-ui.js` exposes `N.setCurrentInstrument(inst, source)` as the only selection entry point; it updates state, the NBS engine, the bottom bar and dispatches `webnbs:instrumentchange`, which the piano view mirrors into its toolbar editor. |
| Piano view note blocks | Notes are rounded instrument-colour blocks with no duration resize; the block width follows horizontal zoom (`pxPerTick`) with a 4 px minimum. The selected instrument's notes stay above other instruments, and illegal pitches/overlaps are marked with a red outline or an orange `xN` badge. |
| Piano key bar geometry | Key-bar white faces are all equal in height at 12 rowH / 7 per octave and contiguous, giving a real-piano look with octaves aligned; black keys are 62% of a white key height and centred on white-key boundaries. Key-bar pointer hits resolve through these drawn rects (`axisAtBar`), while stage hit-testing stays on raw semitone rows. White separators are swept once from a single repeating anchor across the whole key bar, so octave joins can never draw a second, thicker line. |
| Free piano pan | The piano view has no hard scroll edge: vertical scrolling keeps half a viewport of padding past both ends of the key stack so edge keys can reach the middle, and horizontal time panning is unbounded. Key faces, separators and labels are drawn only for real keys 0–87, so rows extended for out-of-range notes stay plain and no range shade or border line marks the limits. |
| Playback key flash | `AudioEngine.addNoteStartedListener(fn)` notifies once per note that actually starts, and the segment window maps `(instrument, key)` to its axis, storing one 160 ms decay expiry per instrument on that axis and painting their sum on the key face without invalidating the cached scene; registered windows dispose the subscription on close. |
| Piano note model | Each note carries four independent view properties with exactly one owner each: appearance (`noteAppearance`, always its own instrument colour, dimmed but never hidden outside scope), legality (`noteIllegal`, its own pitch window and the 88-key board), scope (`inScope`, the only thing the "only current instrument" toggle changes: editing, overlap stats and audition), and geometry (`axisOfNote`, instrument offset only). |
| Instrument toggle effect | The toggle only narrows or widens scope: on, other instruments stay visible and dimmed, are not editable, do not feed overlap badges and stay silent; off, scope covers every instrument, the axis widens to the union of their ranges, and overlaps and playback cover all of them without changing any note's colour. |
| Instrument key tint | Key flashes take `NOTE_COLORS` of the sounding instrument and add colour components when several instruments hit one key, so chords read as a mixed light; total alpha is capped (0.52 white / 0.80 black) so stacking stays a tint instead of a white block. |
| Note audition while editing | In the segment window (floating window and embedded piano view) placing, dragging, dropping, resizing, pasting and arrow-key nudging a note play it through `AudioEngine.playNote` with the note's own instrument, pitch, velocity, pan and detune; the same instrument+pitch is deduped within 60 ms, and a drag that ends without movement adds no second hit. |
| Placement preview voice | In the NBS canvas a placement previews exactly once: `onNoteAdded`/`onNoteGroupAdded` fire `_addPlaceAnimation`, which calls `onNotePreview`; direct `onNotePreview` calls on the same placement were removed to stop a doubled voice. |
| Segment note pan | Notes created in the segment window store `pan: 50` (centre) and the key bar previews at pan 50; `AudioEngine.playNote` maps NBS pan 0–100 with 50 as centre, so the earlier 100 default sounded hard right. |
| Oxidized copper horn | Oxidized Copper Horn (instrument 19) sounds one octave below the other copper horns; its offset is −12, matching its wiki range F#2–F#4. The offset is applied in MIDI import/export and all piano pitch mapping tables. |
| Playback clock | Playback is driven by an audio master clock: `tickTime()`/`tickForAudioTime()` in `14-playback.js` map tick to absolute `AudioContext` seconds, a 20 ms `setInterval` schedules notes up to 120 ms ahead with `AudioEngine.playNote(..., when)`, and rAF only reads the position and paints. When no context is running, both fall back to the old `performance.now()` accumulator. |
| Frame-quantized note onsets | Before the audio clock, every note started at `audioContext.currentTime` from inside the rAF callback; a measured run at 25 ms/tick produced 3–6 notes sharing one timestamp with gaps of p50 72 ms / max 123 ms, which is the stutter users reported as "low FPS plus choppy sound". |
| Render pixel budget | `piano_roll.js` derives `_renderScale` from a 3.2e6 device-pixel budget instead of a fixed `min(DPR, 2)`: a 2560×1224 window at DPR 2 drops from 12.5e6 to 3.1e6 backing-store pixels (4×), and the self-tuner steps the scale down when playback frames average over 26 ms. |
| Module ownership audit | The 2026-12 audit found five structural defects behind the playback stutter: 7 parallel "reset the document" runs over one shared `state` object, 42 private `state.pianoRoll` members touched from 17 files, a dual note store (`state.notes` vs `pianoRoll.notes`, 15 re-alias sites, `setNotes` copies), a document-wide i18n observer with no handle, and `N.markDirty`/`N.handleSave` reassigned by whichever script loaded last. |
| Release notes prompt | Only a formal `X.Y.Z` release may auto-open the What's new dialog; pre-release versions skip it and do not record `webnbs_release_seen`, so the first formal release afterwards still shows once. |
| Version bump | The single source of truth is `config.yaml` → `release.version` (its `release.notes` feed the What's new dialog); a bump must also update the two display defaults in `src/index.html` (`#about-version`, `#welcome-version`) and the two fallback copies in `server/app.py` (default config template and the built-in `release` dict). Static HTML updates are served at once, while `/api/config` reports the config loaded at process start, so restart the server for the API version to match. |

## Design principles

One owner per concern, and everything else derives from it. These rules were written after the piano-view patches showed how quickly a
single overloaded flag (`filterInstrument`) corrupts colour, legality, axis and playback at once.

| Topic | Principle |
|---|---|
| One owner per concern | Every visible fact has exactly one place that derives it: appearance, legality, scope and geometry are computed by `noteAppearance`, `noteIllegal`, `inScope` and `axisOfNote`, and no caller recomputes them locally. |
| Appearance is invariant | Colour describes the note itself, never the current filter, toggle state or edited timbre; the toggle only changes emphasis and usability, so switching it can never repaint the song. |
| Scope is the only switch | A user switch changes one concept only. "Only current instrument" narrows scope, and editing, overlap statistics and audition are all derived from that scope instead of checking the switch again. |
| Derive, never store twice | Axis bounds, overlap counts and the audible set are functions of scope, computed on demand; caches only exist to skip work and are invalidated on scope, data or timbre change, never treated as a second truth. |
| Axis follows content | The keyboard axis is a function of scoped content and instrument ranges, with no fixed 88-key floor; a built-in floor is what made the axis refuse to shrink back when scope narrowed. |
| Notes keep their identity | A note is judged by its own pitch window and the real keyboard; legality never borrows the currently edited instrument, otherwise switching timbre invents errors in untouched data. |
| One entry per action | View switches, key commands and "fit notes to screen" go through one dispatcher (`WebNBSViews.switchTo` / `fit`), so the three views share behaviour without duplicating key handling in each module. |
| Fix the model, not the symptom | When a symptom appears in several properties at once, find the shared owner that produced it; patching each symptom separately is what created the contradiction between dimming, legality and axis extent. |

## Design trade-offs

| Topic | Trade-off |
|---|---|
| Auto-update plugin | Auto-update is a standalone plugin: `server/app.py` imports `.auto_update` optionally and calls `install(app)`, so deleting `server/auto_update.py` removes the webhook route and background threads without breaking the service. |
| Shared piano surface | The NBS and segment views keep sharing the canvas engine in `piano_roll.js`; the piano view reuses `SegmentWindow` through `createEmbedded()`, so one renderer serves the floating window and all three views. |
| Peer view surfaces | The piano view is a sibling flex surface of the NBS/segment canvas in `#main-content`, not an overlay: `body.view-piano` hides the shared canvas, and the view resizes when re-entered instead of stacking with a z-index. |
| Absolute-axis filtering | The filter chooses which notes are editable and which instrument range stays bright; it does not reorder notes by instrument or crop the axis to a single range, because the issue requires one shared absolute-pitch coordinate space. |
| Percussion range bands | Snare drum, click and bass drum share the same 33–57 band as pitched instruments; omitting the band left the whole absolute-pitch canvas equally bright after switching, so the view keeps the band even though percussion pitch is not melodic. |
| One timeline for every surface | Playback always follows the single global timeline: the segment window has no per-window play mode or sync toggle, and its space key, ruler seek and playhead all read and drive the global transport. |
| Middle-button sweep delete | In the NBS view a middle press that lands on a note deletes it and keeps deleting every note the pointer sweeps, while a middle press on empty space pans the canvas and deletes nothing; the whole gesture records one undo point. |
| Uniform note blocks | Duration is omitted from the block shape so all notes read as equal squares at normal zoom; horizontal zoom still stretches the block width, and reading rhythm comes from tick placement rather than block length. |
| Audition dedupe over exactness | Note audition keys on instrument+pitch and suppresses repeats within 60 ms, so a fast drag across one row never machine-guns the same sample, at the cost of swallowing a drop that lands on the same pitch less than 60 ms after the previous hit. |
| Vendor cache | Runtime downloads keep third-party code and license files out of the repository, at the cost of a first-run network dependency and no benefit for `file://` or Tauri builds; git submodules were rejected because they still vendor the code and make clone and build steps conditional. |
| Track highlight default | Note-triggered track glow is off by default so playback does not move the track panel unless asked; an explicit on choice is stored as `track_highlight=1` and survives reload. |
| Audio clock over render clock | Audio owns the timebase and the picture follows it, so frame jank shifts neither note onsets nor tempo; the cost is a 120 ms lookahead window that hides the newest tick from playback visuals and needs a rebase on seek, loop, tempo and rate changes. |
| Adaptive render scale | Resolution is traded for frame rate on large canvases instead of fixing DPR at 2: text and grid lines soften below DPR 2 on 2K/4K screens, but the same build stays usable on integrated GPUs and tablets. |
| Pinned playhead | Centred follow pins the playhead at one third of the viewport only while the scroll target is unclamped and no drag hold is active; at the song start, in songs shorter than a third of a screen, and while the user drags the view, the line falls back to the real tick position so it never detaches from the sounding notes. |
| One visible canvas during playback | The playhead is baked into the main canvas while playing and the overlay canvas is hidden, which removes a second full-screen composited layer; paused editing keeps the overlay so playhead-only updates stay cheap. |
