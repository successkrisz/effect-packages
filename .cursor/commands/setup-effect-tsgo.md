# Setup Effect TSGo (TypeScript 7 + Effect v4 + pnpm 12)

Configure this repository to use stable **TypeScript 7** patched with **`@effect/tsgo`** as the exclusive TypeScript engine for both the editor (LSP) and CLI (`typecheck` / `build`). Align Effect packages on the exact current **stable Effect v4** release and use **pnpm 12** workspace settings installed by Corepack. Wire every Effect language-service rule as an **`error`** in type-aware oxlint so the entire ruleset blocks CI when idiomatic Effect v4 patterns drift.

**Execute this plan step-by-step. Do NOT skip verification. Stop and report if any step fails.**

This command reflects the current configuration used by `@ballatech/effect-packages`: pnpm `12.11.2` (Corepack `packageManager`), TypeScript `7.0.2`, `@effect/tsgo` `0.51.1`, Effect `4.0.3`, Vitest `5.0.3`, and Lefthook `2.2.1`. It is a pnpm monorepo whose library packages extend a shared `tsconfigs/` directory at the repo root. Resolve newer compatible versions when available; never mix unaligned Effect package versions.

---

## Context you must gather first

Before touching anything, run these in parallel and report findings:

1. Detect package manager: look for `pnpm-lock.yaml` → `pnpm`, `yarn.lock` → `yarn`, else `npm`. Use that for all install commands.
2. Detect workspace type: look for `pnpm-workspace.yaml`, `workspaces` field in root `package.json`, or `turbo.json`. If monorepo, list all packages under `packages/*`.
3. Find every `tsconfig*.json` in the repo (exclude `node_modules`, `dist`, `.repos`, `.pack`).
4. **Classify the tsconfig topology** for each `tsconfig*.json` found (this decides Phase 3.5 vs Phase 4):
   - **Leaf only**: no `extends`, all options inline → plugin goes directly into the file.
   - **Extends a local file** (`./tsconfig.base.json`, `../../tsconfigs/tsconfig.lib.json`, etc.) → plugin goes into the direct parent shared file; leaves inherit (see propagation gotcha below).
   - **Extends a workspace package** (a sibling package listed in `pnpm-workspace.yaml` / `workspaces`, e.g. `@my-scope/tsconfig/tsconfig.lib.json`) → edit that workspace package's shared config; leaves inherit.
   - **Extends an external published package** (e.g. `@ballatech/tsconfig/...`, `@tsconfig/node22`, etc.) → run Phase 3.5 (localize configs) before Phase 4.
   - For each leaf, note the extended path/package and resolve it to an absolute file so you can see what options are already set (`strict`, `plugins`, `moduleResolution`, etc.).
5. Read the root `package.json` to identify:
   - Current `typescript` devDependency version
   - Current `@effect/tsgo` version and its supported TypeScript versions
   - Scripts that invoke legacy `tsgo` instead of stable TypeScript 7's `tsc`
   - The `packageManager` field — this repo pins pnpm 12 through Corepack (`corepack enable` / `corepack install` in CI)
   - `engines.node` — confirm Node ≥ 22 (this repo requires ≥ 24)
6. Check whether `typescript`, `@effect/tsgo`, and `.vscode/settings.json` exist. Treat `@typescript/native-preview` as a legacy package to migrate away from.
7. Read `pnpm-workspace.yaml` and check:
   - Effect catalog alignment
   - Any `peerDependencyRules` overrides (none are currently needed)
   - pnpm 12 `allowBuilds` policy (the removed `onlyBuiltDependencies` setting is invalid)
   - `minimumReleaseAgeExclude` entries added for intentionally adopted fresh releases

Report a short summary like:
```
Package manager: pnpm
Monorepo: yes (3 packages under packages/*)
tsconfigs found: 4 leaf + 5 shared
  tsconfigs/tsconfig.base.json                   (shared, no plugin)
  tsconfigs/tsconfig.lib.json                    (shared, OWNS plugin)
  tsconfigs/tsconfig.node22.json                 (shared, no plugin)
  tsconfigs/tsconfig.lambda22.json               (shared, no plugin)
  tsconfigs/tsconfig.react.json                  (shared, no plugin)
  packages/effect-lambda/tsconfig.json           → extends ../../tsconfigs/tsconfig.lib.json (LOCAL)
  packages/effect-problem-json/tsconfig.json     → extends ../../tsconfigs/tsconfig.lib.json (LOCAL)
  packages/effect-problem-json/tsconfig.dev.json → extends ./tsconfig.json                   (LOCAL, inherits plugin transitively via lib.json)
  packages/effect-oauth-client/tsconfig.json     → extends ../../tsconfigs/tsconfig.lib.json (LOCAL)
Current TypeScript: 7.0.2
Current @effect/tsgo: 0.51.1 (supports TypeScript 7.0.2)
Compiler scripts: all use tsc
Effect catalog: effect/@effect packages aligned on 4.0.3
pnpm: 12.11.2 via Corepack; allowBuilds configured
Legacy @typescript/native-preview installed: no
Phase 3.5 needed: NO
```

Only then proceed.

---

## Phase 1 — Install dependencies

Install stable TypeScript 7 and `@effect/tsgo` as root **dev dependencies**. Do this once at the repo root even in monorepos to avoid compiler drift.

```bash
# pnpm
pnpm add -D -w typescript@7.0.2 @effect/tsgo@0.51.1

# npm
npm i -D typescript@7.0.2 @effect/tsgo@0.51.1

# yarn
yarn add -D typescript@7.0.2 @effect/tsgo@0.51.1
```

**Pinned working combination for this repo:**

```jsonc
{
  "@effect/tsgo": "^0.51.1",
  "typescript": "7.0.2"
}
```

Pin TypeScript exactly. `@effect/tsgo` only patches explicitly supported compiler builds. Before upgrading either package, read the installed `@effect/tsgo/README.md` “Supported Package Versions” table. `@effect/tsgo@0.51.1` supports TypeScript `7.0.2`; `@typescript/native-preview@latest` does not match it. `@typescript/native` is mentioned as an alias in upstream docs but is not currently published, so use the `typescript` package.

This repo does **not** use pnpm `catalog:` for these packages — they are pinned directly in the root `package.json` `devDependencies`. Keep it that way; catalog entries add a level of indirection that doesn't pay off for two packages.

After install, verify:

```bash
node -e "require.resolve('@effect/tsgo/package.json'); require.resolve('typescript/package.json'); console.log('ok')"
```

### Align Effect v4 packages

Resolve the exact `latest` dist-tag and ensure every non-consolidated `@effect/*` package uses the same version:

```bash
npm view effect version
npm view @effect/platform-node version
npm view @effect/platform-node-shared version
npm view @effect/vitest version
```

Current repo catalog:

```yaml
catalog:
  '@effect/platform-node': 4.0.3
  '@effect/platform-node-shared': 4.0.3
  '@effect/vitest': 4.0.3
  effect: 4.0.3
```

Do not install v4-consolidated umbrella packages separately (`@effect/schema`, `@effect/platform`, `@effect/rpc`, `@effect/cluster`, `@effect/sql`, `@effect/ai`).

Published packages declare `"effect": "^4.0.0"`. Import HTTP from `effect/http` and `effect/http-api`. The Effect 3 paths under `effect/unstable/*` are gone. `unstableApiUsage` and `apiStabilityLeak` stay `"off"` because Effect 4 still marks `effect/http` and `effect/http-api` as `@stability unstable`, and these packages expose those types on purpose.

`@effect/vitest@4` requires `vitest@5` as a peer; keep the root `vitest` devDependency on a matching major. `@effect-aws/lambda@2.0.0` accepts stable `effect@4` and `@effect/platform-node-shared@4`, so no `peerDependencyRules` overrides are needed. Keep `@effect/platform-node-shared: "catalog:"` as an explicit devDependency of the package that uses `@effect-aws/lambda` so its peer resolves to the catalog version.

### Configure pnpm 12 with Corepack

Pin pnpm through Corepack so local installs and CI use the same binary. Workflows run `corepack enable` and then `corepack install`, which reads the root `packageManager` field.

```bash
corepack use pnpm@12.11.2
```

That command writes the integrity hash. Preserve the full field; do not hand-edit the hash. To move the pin, run `corepack use pnpm@<version>` again.

```jsonc
{
  "packageManager": "pnpm@12.11.2+sha512.25a51652a196785af5f28bda6dfe8dc582ebefa4ac1d180221ce1390231c5fb76637822ea4b6e4633ce74acdcb0a77f725af11bad38177fdeddaee818a955cb9"
}
```

pnpm 12 keeps the pnpm 11 supply-chain defaults. `onlyBuiltDependencies` is invalid, and build scripts need an explicit `allowBuilds` map:

```yaml
allowBuilds:
  esbuild: true
  lefthook: true
  msgpackr-extract: false
```

Allow `esbuild` because Vitest relies on its platform binary. Allow `lefthook` because its postinstall selects the platform binary and installs Git hooks. Keep `msgpackr-extract` disabled: its native acceleration is optional and the package has a JavaScript fallback. Never allow all build scripts globally.

pnpm still defaults to a one-day minimum release age. If an explicitly requested release is newer, add only the exact package versions needed under `minimumReleaseAgeExclude`; do not disable the policy repository-wide.

pnpm 12 records the resolved package manager in a leading env document in `pnpm-lock.yaml` (a second YAML document, separated by `---`). Keep that document. Do not set `pmOnFail: ignore` to collapse the lockfile back to a single document.

### Replace Husky and lint-staged with Lefthook

Use one pinned native hook manager:

```bash
pnpm remove -D -w husky lint-staged
pnpm add -D -w -E lefthook@2.2.1
```

Remove the root `lint-staged` config, its script, and the `.husky/` directory. Add this root lifecycle script so Lefthook installs into `.git/hooks` and clears a leftover Husky `core.hooksPath`:

```jsonc
{
  "scripts": {
    "prepare": "lefthook install --reset-hooks-path"
  }
}
```

Create `lefthook.yml`:

```yaml
pre-commit:
  piped: true
  jobs:
    - name: lint staged files
      glob: '*.{js,jsx,ts,tsx,mjs,cjs}'
      run: pnpm exec oxlint --fix --no-error-on-unmatched-pattern {staged_files}
      stage_fixed: true
    - name: format staged files
      glob: '*.{js,jsx,ts,tsx,mjs,cjs,json,jsonc}'
      run: pnpm exec dprint fmt --allow-no-files {staged_files}
      stage_fixed: true
    - name: test related files
      glob: '*.{js,jsx,ts,tsx,css,md,json}'
      run: pnpm exec vitest related --run {staged_files}
    - name: typecheck
      run: pnpm typecheck
    - name: verify packages
      run: pnpm pack:check
```

`piped: true` preserves fail-fast sequential execution. `stage_fixed: true` preserves auto-format-and-stage behavior, but Lefthook does not hide unstaged hunks like lint-staged: do not partially stage files that the formatter may rewrite.

Run `pnpm exec lefthook validate` and `pnpm exec lefthook install --reset-hooks-path`. Confirm `core.hooksPath` is unset and `.git/hooks/pre-commit` is Lefthook's shim. Delete `.husky/` after that. Lefthook does not read it.

---

## Phase 2 — Patch stable TypeScript 7 with effect-tsgo

```bash
pnpm exec effect-tsgo patch
```

The patcher finds the installed `typescript` package, preserves its native compiler binary, and installs the Effect-patched compiler behind the package's normal `tsc` entry point. Verify:

```bash
pnpm exec tsc --version
# Expected: a version string ending in "+effect-tsgo.<sha>"
# If the output does NOT contain "+effect-tsgo", the patch did not apply.
```

Add a `postinstall` script to the root `package.json` so the patch is re-applied automatically whenever deps change (exact script used in this repo):

```jsonc
{
  "scripts": {
    "postinstall": "effect-tsgo patch --oxlint || npx @effect/tsgo patch --oxlint"
  }
}
```

`--oxlint` also patches the installed `oxlint` binding and `oxlint-tsgolint` so the `effecttsgo/*` lint rules run (Phase 4). It validates the installed versions against the `@effect/tsgo` support table before changing anything. The `npx` fallback handles cold installs where the local bin symlink is not yet resolvable. Do not pass `--typescript-package @typescript/native-preview`; that belongs to the retired preview-package setup. Re-run `<pkg-manager> install` once to confirm `postinstall` succeeds idempotently.

---

## Phase 3 — Migrate from native-preview / `tsgo` commands

Stable TypeScript 7 now provides the native compiler. The package is named `typescript`, and its public CLI remains `tsc`; there is no project `tsgo` command in this setup.

1. Remove `@typescript/native-preview` from every `package.json`.
2. Add exact `typescript: "7.0.2"` to the root `devDependencies`; do not duplicate it in workspace packages.
3. Replace every `tsgo` invocation in package scripts and documentation with `tsc`. The canonical leaf package scripts in this repo are:
   ```jsonc
   {
     "scripts": {
       "typecheck": "tsc -p tsconfig.dev.json",
       "build": "tsc -p tsconfig.json",
       "prepack": "pnpm run build"
     }
   }
   ```
   And the root orchestrator:
   ```jsonc
   {
     "scripts": {
       "typecheck": "pnpm -r --filter './packages/**' run typecheck",
       "build": "pnpm -r --filter './packages/**' run build"
     }
   }
   ```
4. Change `.vscode/settings.json` from `node_modules/@typescript/native-preview/lib` to `node_modules/typescript/lib`.
5. Remove explicit `--typescript-package @typescript/native-preview` arguments from patch commands.
6. Run the install command to refresh the lockfile and prune native-preview.

**Caveat (check before removing):** some adjacent dev tooling may still demand a TS peer dep:
- `vitest` + `@effect/vitest`: satisfied by the root `typescript` dependency.
- `tsx` / `ts-node`: check peers.
- `oxlint` / `dprint`: neither needs the `typescript` package; oxlint's type-aware rules run on `oxlint-tsgolint`, which bundles its own TypeScript 7 build.
- `@effect/language-service` (old v3 LSP path): **remove this too** — the patched compiler embeds it. Do not keep both.

Run `<pkg-manager> install` and then `pnpm exec tsc --noEmit -p <any-tsconfig>` to confirm the patched stable compiler works.

---

## Phase 3.5 — Localize externally-shared tsconfigs (skip if not needed)

**Run this phase ONLY if the context scan flagged any leaf tsconfig as extending an external published package.** Otherwise jump to Phase 4.

This repo already ran Phase 3.5: the previously published `@ballatech/tsconfig` package was forked into the local `tsconfigs/` directory. Keep the layout as the reference:

```
tsconfigs/
  README.md
  tsconfig.base.json        ← root settings (strict, noUnusedLocals, isolatedModules, …). NO plugin.
  tsconfig.lib.json         ← extends ./tsconfig.base.json, OWNS the plugin block, used by every publishable lib leaf.
  tsconfig.node22.json      ← extends ./tsconfig.base.json, for Node-only apps/scripts (no emit).
  tsconfig.lambda22.json    ← extends ./tsconfig.base.json, for AWS Lambda handlers (no emit).
  tsconfig.react.json       ← extends ./tsconfig.base.json, for React apps / components (DOM lib, JSX).
```

Rationale: the Effect LSP plugin block is large and evolving. Putting it inside an external npm-published config forces a release of that package every time the ruleset changes, and silently opts every downstream consumer into a specific severity map. The clean separation is:

- **Base compiler options** (target, module, strict, etc.) → `tsconfig.base.json`.
- **Effect LSP plugin + severity map** → `tsconfig.lib.json`, travels with the source it protects.

Step-by-step if you need to redo it in another repo:

1. **Mirror the external configs locally.** For each external config referenced, resolve the file inside `node_modules/.pnpm/...` (pnpm) or `node_modules/@ext-pkg/...` (npm/yarn) and copy its contents verbatim to `tsconfigs/<same-basename>.json` at the repo root. Preserve the `extends` chain by rewriting external-package extends to the sibling local files (`"extends": "./tsconfig.base.json"`).
2. **Write a short `tsconfigs/README.md`** explaining what each variant is for and showing a one-line extends example (`"extends": "../../tsconfigs/tsconfig.lib.json"`). Include the extends-propagation gotcha described in Phase 4.
3. **Repoint every leaf `tsconfig.json`** from `"extends": "@ext-pkg/tsconfig.lib.json"` to the relative local path (`"extends": "../../tsconfigs/tsconfig.lib.json"`). Use the correct `../../` depth per package location.
4. **Drop the external package from every `devDependencies`** (leaf packages, root, shared configs). If the workspace uses a pnpm `catalog:` entry for it, remove that too.
5. **Scrub stale filters**: search the root `package.json` for any `--filter '!@ext-pkg/...'`, `-w '!@ext-pkg/...'`, or Turbo / Nx pipeline excludes that referenced the external config — delete them.
6. **Re-run `<pkg-manager> install`** to refresh the lockfile and prune the now-unused package.
7. **Verify**: run `<pkg-manager> run typecheck`. All packages must still pass. If they fail because a compiler option was only in the external file, compare against the copy in `tsconfigs/` — a setting was missed.

If the `extends` target is an **unpublished workspace package** rather than an external one, skip localization — just edit that workspace package's shared file directly in Phase 4.

---

## Phase 4 — Add the Effect LSP plugin

### Where the plugin goes — and why NOT in `tsconfig.base.json`

**Critical gotcha, empirically verified in this repo:** `compilerOptions.plugins` may fail to propagate through a **two-level** `extends` chain. With TypeScript `7.0.2` patched by `@effect/tsgo 0.51.1`, keep the plugin in the direct shared parent of each leaf. A chain like:

```
leaf tsconfig.json
  → ../../tsconfigs/tsconfig.lib.json
    → ./tsconfig.base.json    ← plugin defined here = SILENT NO-OP at the leaf
```

…produces a silent no-op. The leaf inherits every other compiler option but not the plugin, so the editor loses Effect quick fixes and refactors. (Enforcement is unaffected: the Effect rules run through oxlint, which does not read the tsconfig plugin.)

**The plugin must therefore live in the direct parent of every leaf — `tsconfig.lib.json`, not `tsconfig.base.json`.**

Decision table:

| Topology | Where the plugin goes |
| --- | --- |
| Local `tsconfigs/tsconfig.lib.json` as direct parent of every lib leaf (this repo) | **One edit** to `tsconfig.lib.json`. Do NOT put it in `tsconfig.base.json`. |
| Workspace-owned shared config that is the direct parent of every leaf | **One edit** to that file. |
| Multiple shared variants (`tsconfig.node22.json`, `tsconfig.react.json`, …) with leaves extending each directly | Either (a) duplicate the plugin block into each variant, or (b) have each variant extend `tsconfig.lib.json` instead of `tsconfig.base.json`. Prefer (b). |
| Leaf-only tsconfigs with no shared base | Edit **each** leaf `tsconfig.json` individually. |
| Mixed: some leaves inherit, some don't | Edit the direct parent + each standalone leaf. |

Do NOT add the plugin to `tsconfig.dev.json` / `tsconfig.build.json` variants that already extend a base containing it — it would duplicate. Verify by resolving the `extends` chain first; note that because plugins only propagate one level, a `dev.json → leaf tsconfig.json → tsconfig.lib.json` chain already inherits the plugin correctly from the direct `./tsconfig.json` parent.

### Plugin entry — editor features only

The Effect diagnostics are enforced by oxlint (next section), so the tsconfig plugin only powers editor quick fixes, refactors, and completions. Turn its diagnostics off so nothing is reported twice:

```jsonc
{
  "compilerOptions": {
    "plugins": [{ "name": "@effect/language-service", "diagnostics": false }]
  }
}
```

Notes for the agent while editing tsconfigs:
- Preserve formatting and existing options. Merge the `plugins` array; do not overwrite unrelated keys.
- If a `plugins` array already contains `@effect/language-service`, replace that entry entirely with the one above (drop any old `diagnosticSeverity` map — its rules move to oxlint).
- Never duplicate plugin entries. If the plugin already lives in the direct parent shared tsconfig, do NOT re-add it in leaves.

### Effect rules in oxlint — errors only, no warning tier

`@effect/tsgo` ships every Effect diagnostic as an oxlint rule (`effecttsgo/<kebab-name>`), run by a patched `oxlint-tsgolint` in type-aware mode. Install the exact versions listed in the installed `@effect/tsgo/README.md` "Supported Package Versions" table (for `@effect/tsgo@0.78.0`: `oxlint@1.97.0` and `oxlint-tsgolint@7.0.2009`), and patch them from `postinstall` (Phase 2).

This repo runs **every Effect rule at `"error"`**. There is no soft/warning tier: the entire ruleset blocks `pnpm lint`. Lowering any rule severity requires deliberate justification in the commit. The only rules currently `"off"` are `api-stability-leak`, `unstable-api-usage`, `new-schema-class`, and `missing-pipeable-signature`; each carries its justification as a comment in `.oxlintrc.json`.

Rationale: a warning tier trains humans and agents to ignore the signal. If a rule isn't load-bearing, remove it; if it is, make it fail the build.

Layout (`.oxlintrc.json` is the source of truth — read it instead of copying a rule list from here):

- `oxlint.base.json` — core oxlint plugins, the `correctness` category at `error`, and the repo's style rules.
- `.oxlintrc.json` — extends `./oxlint.base.json` and `./node_modules/@effect/tsgo/oxlint-presets/strict.json` (type-aware mode, the `effecttsgo` plugin, every default-enabled rule at `error`), then lists every remaining opt-in Effect rule at `error` plus the four justified `off` rules.
- Directories that are not Effect library code (`scripts/`, `compat/`, `fixtures/`, and test folders not yet covered by a tsconfig) get a nested `.oxlintrc.json` that extends only `oxlint.base.json`; oxlint uses the nearest config file.

Notes:
- Existing `// @effect-diagnostics-next-line <ruleName>:off -- <reason>` comments keep working under oxlint.
- On every `@effect/tsgo` upgrade, diff the rules in `node_modules/@effect/tsgo/oxlint-schema.json` against `.oxlintrc.json` plus the `strict` preset and explicitly add new rules as `"error"`; relying only on the preset silently skips opt-in rules. Bump `oxlint` and `oxlint-tsgolint` in lockstep with the support table, or `effect-tsgo patch --oxlint` refuses to patch.
- After editing, run the smoke test in Phase 6 — introducing a floating Effect should fail `pnpm lint` with `effecttsgo(floating-effect)`.

---

## Phase 5 — Configure VS Code / Cursor to use patched TypeScript 7

Create or merge `.vscode/settings.json`. This repo's exact contents:

```jsonc
{
  "editor.codeActionsOnSave": {
    "source.fixAll": "never",
    "source.fixAll.oxc": "explicit",
    "source.organizeImports": "never"
  },
  "editor.defaultFormatter": "dprint.dprint",
  "editor.formatOnSave": true,

  "typescript.experimental.useTsgo": true,
  "typescript.tsdk": "node_modules/typescript/lib",
  "typescript.enablePromptUseWorkspaceTsdk": true,
  "typescript.tsserver.experimental.enableProjectDiagnostics": true,
  "typescript.tsserver.useSyntaxServer": "never",

  "typescript.preferences.organizeImports": { "enabled": false },
  "javascript.preferences.organizeImports": { "enabled": false }
}
```

Key points:
- `typescript.experimental.useTsgo: true` routes the LSP through the native TypeScript 7 engine.
- `typescript.tsdk: "node_modules/typescript/lib"` pins the editor to the patched local compiler so every contributor gets the same diagnostics.
- `typescript.tsserver.experimental.enableProjectDiagnostics: true` reports TypeScript errors for files you haven't opened. Effect rule diagnostics do not come from the TS server (the plugin has `diagnostics: false`); they show through the oxc extension.
- `typescript.tsserver.useSyntaxServer: "never"` — use this, not the deprecated `useSeparateSyntaxServer`. It forces every query through the semantic server where the Effect plugin's quick fixes and refactors run.
- oxc and dprint keys must be preserved — this repo formats and sorts imports via dprint and applies lint fixes via the oxc extension, not the TS server. Merge, don't replace. The oxc extension runs the project's patched `oxlint --lsp` and reads `options.typeAware` from `.oxlintrc.json`, so the Effect diagnostics show in the editor through it.

Create `.vscode/extensions.json` to recommend the required extension:

```jsonc
{
  "recommendations": ["TypeScriptTeam.native-preview", "oxc.oxc-vscode", "dprint.dprint"]
}
```

(Keep any existing recommendations in the array.)

The extension ID remains `TypeScriptTeam.native-preview`; that is the current editor integration name even though the compiler package is stable `typescript@7`.

---

## Phase 6 — Verification loop

Run each of these and fix failures before moving on:

```bash
pnpm exec tsc --version             # Must end in "+effect-tsgo.<sha>"
pnpm exec tsc --noEmit -p <a-tsconfig> # Typechecks successfully
<pkg-manager> run typecheck         # All packages typecheck through patched tsc
<pkg-manager> run test              # Tests still pass
<pkg-manager> run format            # oxlint --fix + dprint fmt
<pkg-manager> run lint              # oxlint (Effect rules) + dprint check
```

**Effect-rules-are-actually-running smoke test.** An unpatched oxlint silently skips the `effecttsgo/*` rules, so this check is non-negotiable. Drop this into a leaf package's `src/`:

```ts
import { Effect } from "effect"
export const check = () => {
  Effect.succeed(1)
  return undefined
}
```

Run `pnpm lint` — it **must** fail with `effecttsgo(floating-effect)`, while `pnpm typecheck` passes (the tsconfig plugin has `diagnostics: false`). If lint passes, oxlint is not patched; rerun `pnpm exec effect-tsgo patch --oxlint` and check the installed `oxlint` / `oxlint-tsgolint` versions against the `@effect/tsgo` support table.

Revert the smoke-test file before committing.

Run `format` and commit any autoformat changes.

If any script still references the obsolete `tsgo` binary or any file references `@typescript/native-preview`, fix it.

---

## Phase 7 — Document the change

Append a short section to the repo's `AGENTS.md` (or `CLAUDE.md`, whichever exists — create `AGENTS.md` if neither does) titled `## TypeScript toolchain`. Use this repo's exact wording as the template:

```markdown
## TypeScript toolchain

- This repo compiles and typechecks with stable `typescript` v7 patched by `@effect/tsgo` (config in `tsconfigs/`). If `pnpm exec tsc --version` does not end in `+effect-tsgo.*`, run `pnpm exec effect-tsgo patch`.
- Linting is oxlint and formatting is dprint. The Effect language-service rules are enforced by oxlint (`effect-tsgo patch --oxlint` in `postinstall`); `.oxlintrc.json` sets every Effect rule to `error` — there is no soft/warning tier, the entire ruleset blocks `pnpm lint`. Lowering any rule severity requires deliberate justification in the commit.
- The tsconfig plugin entry (`"diagnostics": false`, editor features only) lives in `tsconfigs/tsconfig.lib.json`, NOT in `tsconfig.base.json`, because `compilerOptions.plugins` may not propagate through a two-level `extends` chain. See `tsconfigs/README.md` for the lint smoke test.
- Effect v4 packages are pinned to one exact aligned release in the pnpm catalog. Published packages depend on `effect@^4.0.0` and import HTTP from `effect/http` and `effect/http-api`.
- pnpm is pinned with Corepack in the root `packageManager` field (`pnpm@12.11.2`). Build-script exceptions stay explicit and narrowly scoped in `pnpm-workspace.yaml` `allowBuilds`.
- Lefthook owns pre-commit hooks via `lefthook.yml`; do not reintroduce Husky or lint-staged. Its install script is explicitly allowed in `allowBuilds`.
```

Update the version numbers if the pinned combination drifts.

---

## Final report

Produce a concise summary for the user covering:

- Installed versions of stable `typescript` and `@effect/tsgo`, plus confirmation that the exact TypeScript build appears in the installed tsgo compatibility table.
- Exact Effect version used by `effect` and each `@effect/*` catalog dependency; confirm they are aligned.
- pnpm version pinned by Corepack (`packageManager`, including the `+sha512` suffix) and any `peerDependencyRules`, `minimumReleaseAgeExclude`, or `allowBuilds` exceptions added, including why each exception is necessary.
- Lefthook version, removal of Husky/lint-staged, installed hook path, and confirmation that format/tests/typecheck/package checks run sequentially and fail fast.
- Tsconfig handling:
  - Topology detected (leaf-only / local-shared / workspace-shared / external)
  - Whether Phase 3.5 ran; if so, which external packages were localized and which configs were created under `tsconfigs/`
  - Final location of the `@effect/language-service` plugin (confirm it is the **direct** parent of every leaf, not a grandparent)
  - Number of leaf tsconfigs inheriting it vs. edited directly
  - Confirmation the `tsconfig.base.json` does NOT contain the plugin (only the direct parent does)
- Scripts migrated from `tsgo` → patched TypeScript 7's `tsc` (leaf scripts + root orchestrator).
- Whether `@typescript/native-preview` was removed from manifests, lockfile, patch commands, editor settings, and documentation.
- Whether the old `@effect/language-service` standalone package was removed.
- Total number of Effect rules enabled (the `strict` preset plus the opt-in rules in `.oxlintrc.json`). All should be `"error"` in this repo's model, except the justified `"off"` rules listed in Phase 4.
- Confirmation the floating-effect smoke test fails `pnpm lint` in at least one leaf (proving the patched oxlint is live).
- Any rules the agent decided to downgrade from `error` and the commit-level justification.
- Suggested follow-up: reload the VS Code window so the TSGo extension picks up `node_modules/typescript/lib`.
