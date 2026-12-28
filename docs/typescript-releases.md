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
2. Create a protected GitHub environment named `npm`, restrict deployment tags to `typescript/v*`,
   and add a required reviewer for manual approval. The environment name alone does not require review.
3. In the npm package settings, configure a [GitHub Actions trusted publisher](https://docs.npmjs.com/trusted-publishers/)
   for owner `nmnsnv`, repository `regexp_sar`, workflow filename `typescript-release.yml` and environment
   `npm`. Allow `npm publish` for this workflow. Configure this near the first release because npm expires
   unvalidated publisher configurations after two days. No long-lived npm token is required.

## Release procedure

1. Update the package and lockfile version together, e.g. with `npm version --no-git-tag-version prerelease`
   to increment a beta. Review the changes and run `npm run check` in `bindings/typescript`.
2. The release trigger is a tag named `typescript/v<version>` on the reviewed commit.
   The workflow rejects a mismatch between the tag and the package version.
3. Review the CI results and the archive before approving the deployment in GitHub.
   [The release workflow](../.github/workflows/typescript-release.yml) publishes the tested tarball
   from a separate job with OIDC permission. Versions containing a prerelease suffix use the `next`
   npm distribution tag. Stable versions use `latest`.

To rehearse locally without uploading, run `npm pack` in the package directory and inspect the archive
with `npm publish --dry-run --ignore-scripts ./regexp-sar-<version>.tgz --tag next`.
