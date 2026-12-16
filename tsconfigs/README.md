# Shared TypeScript configs

Local, in-repo replacements for the previously published `@ballatech/tsconfig` package.

Packages extend these via a relative path from their own `tsconfig.json`, e.g.:

```jsonc
{
	"extends": "../../tsconfigs/tsconfig.lib.json"
}
```

| File | Use for |
| --- | --- |
| `tsconfig.base.json` | Root settings shared by every variant (`strict`, `noUnusedLocals`, `isolatedModules`, …). Deliberately does **not** define `compilerOptions.plugins` — see gotcha below. |
| `tsconfig.lib.json` | Publishable libraries. Emits declarations to `dist` and loads the Effect language service with `"diagnostics": false` for editor quick fixes and refactors. The Effect rules themselves live in the root `.oxlintrc.json` and run through `pnpm lint`. |
| `tsconfig.node22.json` | Node-only apps/scripts (no emit) |
| `tsconfig.lambda22.json` | AWS Lambda handlers (no emit, Node runtime) |
| `tsconfig.react.json` | React apps / components (DOM lib, JSX) |

## Extends-propagation gotcha (important)

`compilerOptions.plugins` only propagates through a **single** `extends` level. A chain like `leaf → tsconfig.lib.json → tsconfig.base.json` with the plugin defined in `base.json` produces a silent no-op — the leaf inherits every other option but not the plugin. Empirically verified against `@effect/tsgo 0.4.0` / `@typescript/native-preview 7.0.0-dev.20260417.1`.

Therefore the plugin entry lives in `tsconfig.lib.json` (the direct parent of every current package leaf), not in `tsconfig.base.json`. If you introduce another variant (`tsconfig.node22.json`, `tsconfig.react.json`, …) and a leaf extends it directly, duplicate the plugin entry into that variant too — or extend from `tsconfig.lib.json` instead of `tsconfig.base.json`. This only affects editor quick fixes; enforcement does not depend on the tsconfig.

## Effect rule enforcement

The Effect diagnostics are oxlint rules (`effecttsgo/*`), run by the tsgolint backend that `effect-tsgo patch --oxlint` patches during `postinstall`. Quick smoke test in any package `src` file:

```ts
import { Effect } from 'effect'
export const check = () => {
	Effect.succeed(1)
	return undefined
}
```

`pnpm lint` should fail with `effecttsgo(floating-effect)`, while `pnpm typecheck` passes. If lint passes, oxlint is not patched: rerun `pnpm exec effect-tsgo patch --oxlint` and check that the installed `oxlint` and `oxlint-tsgolint` versions match the ones listed in the `@effect/tsgo` README.
