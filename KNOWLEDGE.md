# Knowledge base

Project knowledge about this repository. One file only; every entry carries a category, its evidence and the date it was checked. Maintenance rules live in `AGENTS.md`.

## Entry format

| Field | Meaning |
|---|---|
| Category | `Verifiable fact`, `Design trade-off` or `Key evidence`. |
| Fact | One checkable statement about current behavior. |
| Evidence | `path` plus symbol, a command and its result, or a commit/issue link. |
| Checked | Date the evidence was last verified. |

## Entries

| Category | Fact | Evidence | Checked |
|---|---|---|---|
| Verifiable fact | The server is a single FastAPI application in `app.py`; browser assets are served from `src/static`. | `app.py` → `app = FastAPI(...)`, `app.mount("/static", ...)`; `src/index.html` | 2026-12-07 |
| Design trade-off | Auto-update is a standalone plugin: `app.py` imports `auto_update` optionally and calls `install(app)`, so deleting `auto_update.py` removes the webhook route and background threads without breaking the service. | `app.py` → plugin bridge and `_release_config()`; `auto_update.py` → `install()` | 2026-12-07 |
| Verifiable fact | Auto-update modes are `off` / `poll` / `webhook`; `auto_update.channels` accepts `release` (plain tags), `all`, or any tag substring (e.g. `aaaa` matches `v1.4.0-aaaa`); `poll.interval` and `webhook.cooldown` accept `[min, max]` with `90s` / `30m` / `12h` / `1d` or seconds. | `auto_update.py` → `_load_settings()`, `_channels()`, `_matches_channel()`, `_window()`, `_seconds()`; `config.yaml` → `auto_update` | 2026-12-07 |
| Verifiable fact | Update targets resolve in order GitHub Releases → tags → branch head, keeping only the highest version in a subscribed channel. | `auto_update.py` → `_resolve_target()`, `_version_key()`, `_version_candidate()` | 2026-12-07 |
| Verifiable fact | A self-update backs up the tree, downloads and extracts the target archive, replaces the tree while preserving `config.yaml` and local data, restarts (`execv` for a Python entry script, `SIGHUP` for gunicorn), and keeps the latest backup for manual rollback. | `auto_update.py` → `_perform_update()`, `_make_backup()`, `_restart_server()` | 2026-12-07 |
| Verifiable fact | `config.yaml` migration appends only missing top-level keys and whole sections; nested keys such as `auto_update.webhook.cooldown` are not auto-added. | `app.py` → `_migrate_config()`; verified against a legacy config | 2026-12-07 |
| Verifiable fact | Frontend build scripts: `npm run build:vue` runs Vite, `npm run build` runs Vite then `tools/build/build_local.js`. | `package.json` → `scripts` | 2026-12-07 |
