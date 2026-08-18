# Release Process (npm)

This repository is a pnpm workspace monorepo.

- The workspace root package is **private** and is **not** published.
- The publishable packages live under `packages/`:
  - `@themed.js/core`
  - `@themed.js/react`
  - `@themed.js/vue`
- Example apps under `examples/` are `private`. Changesets may bump their versions in the Version Packages PR; they are **not** published to npm.

Releases are managed with **Changesets** and GitHub Actions (`.github/workflows/release.yml`).

Pushing to `main` does **not** publish by itself. The workflow is two steps: open a Version Packages PR, then merge that PR to publish. A green Release job on the feature commit only means the version PR was created.

Do **not** run `pnpm changeset:version` locally if you intend to use CI. That fights the Version Packages PR.

## Prerequisites

- Node.js 20+ and pnpm locally (see `package.json#engines` and `package.json#packageManager`).
- npm account with publish access to the `@themed.js/*` scope.

### GitHub: Actions may create PRs

The first Release job uses `GITHUB_TOKEN` to open the Version Packages PR. Personal repos disable this by default.

1. Open [github.com/starit/themed.js/settings/actions](https://github.com/starit/themed.js/settings/actions)
2. Under **Workflow permissions**, enable **Allow GitHub Actions to create and approve pull requests**
3. Save

If the checkbox is greyed out, enable the same option at the organization (or enterprise) Actions settings first.

Error if this is off:

```text
GitHub Actions is not permitted to create or approve pull requests
```

### GitHub: `NPM_TOKEN` secret

The second Release job (after merging the Version Packages PR) publishes with a granular npm access token stored as the repository secret `NPM_TOKEN`.

Classic npm tokens no longer work. Create a **granular access token** on [npmjs.com → Access Tokens](https://www.npmjs.com/settings/tokens) (website only; `npm token create` cannot make this type):

| Field | Value |
|-------|--------|
| Permissions | **Read and write** |
| Packages and scopes | `@themed.js` (or the specific packages) |
| Bypass two-factor authentication | **On** (CI cannot complete an interactive 2FA prompt) |
| Allowed IP ranges | Leave empty (GitHub Actions egress IPs change) |

Put the token in the repo: **Settings → Secrets and variables → Actions → `NPM_TOKEN`**.

The workflow must pass the same value as `NODE_AUTH_TOKEN`. `actions/setup-node` with `registry-url` writes `.npmrc` as `_authToken=${NODE_AUTH_TOKEN}`. Setting only `NPM_TOKEN` produces an unauthenticated PUT; npm then returns **E404** for scoped packages (not 401).

npm warns that Bypass-2FA tokens are riskier than [Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) (OIDC). This repo still publishes with `NPM_TOKEN`. Switching later means adding `id-token: write`, Node/npm new enough for OIDC, and a Trusted Publisher on each package pointing at workflow filename `release.yml` — then drop the long-lived token.

## Normal Flow (Recommended): PR-driven + GitHub Actions

### 1) Add a changeset with the feature

After making changes that should ship:

```bash
pnpm changeset
```

- Select only the packages whose **public API or published behavior** changed. A core-only default-model change should bump `@themed.js/core`, not react/vue.
- Choose patch / minor / major.
- Write a short summary (this becomes the changelog entry).

Commit the generated file in `.changeset/` with the feature (or as part of the feature PR).

### 2) Merge the feature to `main`

The Release workflow runs, sees pending changesets, and opens **Version Packages** (for example [PR #1](https://github.com/starit/themed.js/pull/1)). That PR:

- Bumps `packages/*/package.json` (and may bump private example versions)
- Updates package changelogs
- Deletes the consumed `.changeset/*.md` file

`main` and npm still have the **old** version until this PR is merged. That is expected.

### 3) Review and merge Version Packages

When you are ready to release, merge that PR.

The Release workflow runs again. This time there are no pending changesets, so it runs `pnpm release` (tests, build, `changeset publish`) and publishes any local version that is not yet on npm.

### 4) Confirm

```bash
npm view @themed.js/core version
npm view @themed.js/react version
npm view @themed.js/vue version
```

Only packages whose version actually increased are published. Sibling packages staying at the previous version is normal.

If publish fails after the Version Packages PR is already merged, **do not create another changeset**. Git already has the new version. Fix auth or the workflow, then **Re-run** the failed Release job.

## Manual Flow: Release from your machine

Use this if you do not want CI to publish, or for a one-off. Do not mix this with an open Version Packages PR.

### 1) Ensure the repo is healthy

```bash
pnpm test:run
pnpm build:packages
```

### 2) Confirm what will be released

```bash
pnpm changeset:status
```

If it prints something like:

- `Running release would release NO packages ...`

there are **no pending changesets**. Create one with `pnpm changeset`, commit it, and re-run status.

### 3) Apply versions + changelogs

```bash
pnpm changeset:version
```

Commit the version/changelog updates.

### 4) Publish

Authenticate with `npm login`, or:

```bash
export NPM_TOKEN=***
export NODE_AUTH_TOKEN="$NPM_TOKEN"
```

Then:

```bash
pnpm release
```

`pnpm release` runs tests and builds packages before `changeset publish`. Only packages with a newer version than npm are published. Push the version commit and tags (`git push --follow-tags`) so `main` matches npm.

## Troubleshooting

### Release succeeded but npm version did not change

The job that runs on the **feature** commit is supposed to open Version Packages, not publish. Open the PR, merge it, and wait for the **second** Release run.

### `GitHub Actions is not permitted to create or approve pull requests`

Enable **Allow GitHub Actions to create and approve pull requests** (see Prerequisites). Re-run the failed job; no new push is required.

### E404 `PUT https://registry.npmjs.org/@themed.js%2fcore` / "Not found"

For a package that **already exists** on npm (e.g. publishing `0.2.1` when `0.2.0` is live), this is almost always **authentication**, not a missing package. npm hides 401/403 as 404 for scoped names.

Checklist:

- Repository secret `NPM_TOKEN` exists and is a **granular** write token for `@themed.js`
- Bypass 2FA is enabled on that token if the account requires 2FA to publish
- The publish step sets **both** `NPM_TOKEN` and `NODE_AUTH_TOKEN` (this workflow does)
- `npm whoami` / `npm access ls-collaborators @themed.js/core` succeed with the same account

If Version Packages already merged, re-run Release after fixing the token. Do not bump the version again.

### E401: "Unable to authenticate"

Token missing, expired, or invalid.

Local: `npm config get registry` should be `https://registry.npmjs.org/`; run `npm whoami` or `npm login`.

CI: replace the `NPM_TOKEN` secret.

### "version X.Y.Z is already published" / "No unpublished projects to publish"

Local `packages/*/package.json` versions are not newer than npm. npm will not republish the same version.

If you still need a release: add a new changeset, let CI open Version Packages (or run `pnpm changeset:version` locally), then publish.

```bash
npm view @themed.js/core version
npm view @themed.js/react version
npm view @themed.js/vue version
```

### Sibling package skipped (`react` / `vue` not published)

Expected when that package was not in the changeset and its `package.json` version already exists on npm. Dependents of `@themed.js/core` still resolve the new core via `workspace:^` / the published semver range.

## Post-release Checks

```bash
npm view @themed.js/core version
npm view @themed.js/react version
npm view @themed.js/vue version
```

Install in a throwaway project:

```bash
pnpm add @themed.js/core
```

## Configuration Notes

- Changesets: `.changeset/config.json` (`access: "public"`).
- Workflow: `.github/workflows/release.yml`.
- Root `CHANGELOG.md` is **not** updated by Changesets; package changelogs under `packages/*/CHANGELOG.md` are.
