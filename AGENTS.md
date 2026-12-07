# AGENTS.md

## Design goals

- **Everything runs in the browser:** Parsing, editing, playback, rendering and export stay client-side, so files never leave the device and the server ships static files and config only.
- **Any device, no install:** Desktop, tablet and phone get the same editor, with one interaction model shared by mouse and touch and working in both orientations.
- **Standard interchange:** Read and write the community `.nbs` format faithfully, and import/export MIDI without lossy detours.
- **Privacy by construction:** No accounts, no uploads, no permanent server-side storage; user data lives in `localStorage` and `IndexedDB` and can be cleared from the UI.
- **Works offline:** The `file://` build and the Tauri shell stay fully usable without a network, which is why third-party code is vendored into `src/static/vendor/` and assets can be inlined.
- **Automation over manual labour:** Timbre fitting, octave remapping, sustain generation, song compression and segment splitting remove repetitive arranging work instead of taking control away from the user.
- **Predictable, componentized UI:** Overlays are standardized components with consistent placement, scrolling and localization across ten locales.
- **Extensible by data, not by rewrite:** Presets, timbre maps and profiles live in editable tables under `src/static/data/`, so new behaviour rarely needs new architecture.

## Commit messages

- One short subject line, at most 50 characters, no trailing punctuation, imperative mood, in English.
- Format `<type>: <description>`, with `type` among feat, fix, docs, style, refactor, test, chore, revert.
- Reference the issue or PR number when the work addresses one; prefer `wip` commits until the one that closes it.

## Assistant behavior

- Keep your replies concise and make good use of tables.
- Every conclusion must rest on facts: establish the factual basis first, then draw the conclusion.
- Fully deconstruct the user's requirements and understand what they intend.
- Never bypass the harness or the toolchain; doing so breaks them in ways they were not designed for.
- Never let confidential content enter the git tree.

## Code style

- Order declarations from abstract to concrete so a reader meets the idea before the code that serves it.
- A doc comment has three unlabeled parts separated by blank lines: a one-line summary, a paragraph on the design purpose that justifies why it exists, then a paragraph on contract and behavior; never reveal implementation detail.
- Keep every doc comment line within 100 characters.
- Keep the UI as componentized and standardized as possible.
- Do not add tests unless the user asks for them; throwaway ones are fine.
- Keep the git tree orderly: files and code sit with their kind; nothing temporary or informal.

## Knowledge base

- All project knowledge lives in one file, `KNOWLEDGE.md`.
- You may edit and correct the file factually, group it into categories, and keep the knowledge base concise and clear.
- Every entry must be labeled with a category: design trade-off, verifiable fact, key evidence, ...

## Readme document

- Do not bloat a readme document unless the user explicitly allows new sections or phrasing.
