# Quill Calculator: notes for AI agents

Read this first, whichever AI tool you are (Claude, Codex, Gemini, etc.). `CLAUDE.md` and `GEMINI.md` only point here. Keep it up to date when how the repo is built, tested or released changes. `README.md` is for people.

## Working with the owner
- The owner reviews results, not code. Make the changes, test them, push them and report back in plain language; don't ask him to run commands, edit files, merge or tag.
- Several AIs may work on this repo and review each other. Keep commits small and clearly described.
- Commit as `Noel Chan <noelchan127@users.noreply.github.com>`, plus any attribution trailer your tool requires.

## Layout
| Path | What it is |
|---|---|
| `web/src/index.html`, `web/src/solve.js` | **The calculator itself.** Edit these. |
| `web/build.py` | Inlines the algebra library (nerdamer) and fonts into one offline page, `web/dist/index.html`; fills in `__APP_VERSION__` from `VERSION`. |
| `web/test/engine.test.js` | Maths regression tests. |
| `windows/` | Tauri (WebView2) wrapper around the built page. |
| `windows/src-tauri/installer-hooks.nsh` | Installer step that silently removes an install made under the app's old name (Natural Display Calculator, up to 1.0.11), keeping settings. |
| `web/pwa/` | Manifest, icons and service worker that make the website installable and usable offline. Only the Pages job uses them; the page registers them only on the website. |
| `android/` | WebView wrapper around the built page. |
| `VERSION` | The only version number; every build takes it from here. |
| `tools/third_party_notices.py` | Regenerates `THIRD-PARTY-NOTICES.md`; run after changing dependencies. |
| `.github/workflows/build.yml` | Builds web, Windows and Android on every push; see Releasing. |

## Making a change
1. Edit `web/src/`.
2. `cd web && npm ci && python3 build.py`, then `node test/engine.test.js` (CI runs the same tests first; if they fail nothing is built).
3. **Don't change `VERSION`** for ordinary changes: on `main` that publishes a release.
4. Push to `main` (or `testing`, which builds into the `test-builds` branch and never releases). The Windows and Android apps are built in CI only.

## Releasing (only when the owner explicitly says so)
- Change `VERSION` (e.g. `1.0.10`) and push to `main`. The workflow builds everything and creates release `v<VERSION>` with the setup exe, portable exe, APK and offline HTML. A push with an unchanged `VERSION` never touches an existing release.
- Agent sessions can't push tags or use the releases API; the workflow does both.
- After each push to `main`, GitHub Pages is refreshed with the offline page from the **latest release**, so the website never shows unreleased work.
- Check the run succeeded and the release has all files, then tell the owner.

## Gotchas
- Keep the Android package id, the Windows identifier (`io.github.noelchan127.calculator`) and the storage key `natcalc-v1` unchanged: updates and saved settings depend on them, whatever the app is called.
- Use `gh api` (REST) rather than GraphQL `gh` commands, which may be blocked in agent sessions.
- Android release signing uses repository secrets; never print or commit them.
