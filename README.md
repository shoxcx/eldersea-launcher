# ElderSea Launcher

Open-source desktop launcher for the **ElderSea RPG** modded Minecraft 1.20.1 (Forge) server, built with Electron, React, and Vite.

- **Website**: https://eldersea.tekao.fr
- **Releases**: https://github.com/shoxcx/eldersea-launcher/releases
- **License**: [MIT License](LICENSE)
- **Code signing policy**: [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md)
- **Privacy policy**: [PRIVACY.md](PRIVACY.md)

## Download

Download the latest Windows (`.exe`) and macOS (`.dmg` / `.zip`) installers from the [GitHub Releases page](https://github.com/shoxcx/eldersea-launcher/releases/latest) or the [official website](https://eldersea.tekao.fr).

Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

## Code signing policy

Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

- **Committers and reviewers**: [@shoxcx](https://github.com/shoxcx)
- **Approvers**: [@shoxcx](https://github.com/shoxcx)
- Full policy & build provenance: [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md)
- Privacy policy: [PRIVACY.md](PRIVACY.md)

## Features

- Automated Java 17 provisioning and Forge 1.20.1 modpack synchronization
- Account login, multi-account switching, and friends/chat integration
- Built-in screenshot gallery, server status, and configurable game window resolution
- Cross-platform builds for Windows (`.exe` NSIS installer) and macOS (`.dmg` / `.zip` Universal) via GitHub Actions
- Differential auto-updates powered by `electron-updater`

## Development & Local Build

```bash
npm install
npm run dev
```

Build installers locally:

```bash
# Windows NSIS installer
npm run build && npx electron-builder --win --publish never

# macOS Universal DMG/ZIP
npm run build && npx electron-builder --mac --publish never
```
