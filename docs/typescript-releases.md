# TypeScript releases

The npm package lives in [bindings/typescript](../bindings/typescript/README.md).
Its version in `package.json` and `package-lock.json` is independent of the Python package.

## CI

[TypeScript CI](../.github/workflows/typescript-ci.yml) runs on related pull requests and changes
to `master`. A manual run from the Actions tab also builds and tests an archive without publishing it.

The build uses Emscripten 4.0.21 and Node.js 24. It tests the matcher against the existing Python fixtures,
runs Chromium, checks the TypeScript declarations, and uploads the archive as `regexp-sar-npm`.
Each install job uses a clean consumer directory and that same archive on Node.js 22, 24 and 26
across Linux, Windows and macOS.

## One-time release setup

1. Confirm ownership of the existing `regexp-sar` npm package. Coordinate with the previous
   `nmnsnv/regexp_sar_js` release process so only one repository publishes new releases.
2. In [GitHub Environments](https://github.com/nmnsnv/regexp_sar/settings/environments), open `npm`.
   Under **Deployment branches and tags**, choose **Selected branches and tags**. Add a **Branch** rule
   for `master` and keep the **Tag** rule for `typescript/v*`. Keep required reviewer approval enabled.
3. In the npm package settings, configure a [GitHub Actions trusted publisher](https://docs.npmjs.com/trusted-publishers/)
   for owner `nmnsnv`, repository `regexp_sar`, workflow filename `typescript-release.yml` and environment
   `npm`. Allow `npm publish` for this workflow. Configure this near the first release because npm expires
   unvalidated publisher configurations after two days. No long-lived npm token is required.

## Publish from GitHub Actions

1. Make sure `master` contains the desired unpublished version in both package files.
   For a subsequent beta, `npm version --no-git-tag-version prerelease` in `bindings/typescript`
   updates both files. Review and merge those changes before dispatching the release.
2. Open [Release TypeScript to npm](https://github.com/nmnsnv/regexp_sar/actions/workflows/typescript-release.yml).
   Select **master** in the **Run workflow** menu and start the release.
3. The workflow selects the latest **TypeScript and WebAssembly** CI run for that exact commit on `master`.
   That run must have completed successfully. Only branch pushes and manual CI runs in this repository
   qualify. If the run or archive is missing or expired, run
   [CI](https://github.com/nmnsnv/regexp_sar/actions/workflows/typescript-ci.yml)
   on `master` first. A release never falls back to an older commit.
4. Check the linked CI run and artifact ID in the release summary. Select **Review deployments**,
   choose **npm** and click **Approve and deploy**. GitHub publishes the selected archive without rebuilding
   or creating a Git tag. The version in the archive determines the npm channel. Prereleases use `next`
   and stable versions use `latest`.

## Existing tag trigger

A `typescript/v<version>` tag still triggers [the release workflow](../.github/workflows/typescript-release.yml).
That path checks the version against the tag, runs the full matrix and requires the same npm environment approval.
Use only one trigger per version.

To rehearse locally without uploading, run `npm pack` in the package directory and inspect the archive
with `npm publish --dry-run --ignore-scripts ./regexp-sar-<version>.tgz --tag next`.
