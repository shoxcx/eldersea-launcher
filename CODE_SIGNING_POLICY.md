# Code signing policy

Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

## Team roles and members

- **Committers and reviewers**: [@shoxcx](https://github.com/shoxcx)
- **Approvers**: [@shoxcx](https://github.com/shoxcx)

All repository administrators, reviewers, and SignPath approvers enforce Multi-Factor Authentication (MFA) on both GitHub and SignPath. Release artifacts require explicit maintainer approval before signing.

## Build provenance

All signed Windows release binaries are built exclusively on GitHub-hosted CI runners (`windows-latest`) via [`.github/workflows/build-release.yml`](.github/workflows/build-release.yml) directly from public source commits on `main` or release tags (`v*`). Local developer builds are never submitted for release signing, and private keys stay in SignPath's Hardware Security Modules (HSMs).

## Signed vs. unsigned components

- **Signed**: `ElderSea-Setup-*.exe` (Windows NSIS installer generated from `shoxcx/eldersea-launcher`).
- **Not signed by SignPath Foundation**: macOS installers (`.dmg` / `.zip`), third-party open-source dependencies, and runtime components downloaded during game setup (Java JRE, Minecraft/Forge libraries).

## Privacy policy

See [PRIVACY.md](PRIVACY.md) for details on network requests and third-party services (`eldersea.tekao.fr`, GitHub Releases, Mojang/Adoptium, Discord RPC).
