# Privacy Policy

This privacy policy applies to the **ElderSea Launcher** (`shoxcx/eldersea-launcher`).

## Data Stored Locally

The launcher stores user preferences, game installation files, logs, and saved session tokens locally on the user's computer (under `%APPDATA%\.eldersea` on Windows or `~/Library/Application Support/.eldersea` on macOS). You can delete these files at any time.

## Network Requests & User-Initiated Data

This software does not include advertising SDKs or passive telemetry trackers. Network requests only occur to provide user-requested launcher and multiplayer functionality:

- **Account authentication, profile, shop delivery, friends & chat (`eldersea.tekao.fr`)**: When signing in, registering, managing friends/chat, or uploading screenshots, user-submitted account identifiers (username, email, client-side SHA-256 password hash, optional 2FA token) and messages/images are transmitted to the ElderSea server backend (`https://eldersea.tekao.fr`).
- **Screenshot hosting (optional)**: When a user explicitly chooses to upload/host a screenshot, the image is sent to the configured upload service (`https://eldersea.tekao.fr/api/upload`, or fallback public hosts such as `uguu.se` / `kappa.lol` when triggered by the user).
- **Game files, Java runtime & updates**: Game assets and updates are downloaded from `https://eldersea.tekao.fr/launcher/`, Adoptium Temurin GitHub Releases (`github.com/adoptium`), Mojang / Fabric metadata endpoints, and `https://github.com/shoxcx/eldersea-launcher/releases`.
- **Server status & display helpers**: The launcher queries public Minecraft server status endpoints (`api.mcstatus.io`, `api.mcsrvstat.us`, `mcapi.us`), Minecraft skin avatars (`minotar.net`), and user-selected chat GIF/emoji media (`tenor.com`, `giphy.com`, `emoji.gg`).
- **Discord Rich Presence (optional)**: When Discord is running locally, the launcher communicates over local IPC (`discord-rpc`) to display launcher/game activity.

## Third-Party Policies

- [GitHub Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)
- [Discord Privacy Policy](https://discord.com/privacy)
- [Minecraft / Microsoft Privacy Statement](https://privacy.microsoft.com/en-us/privacystatement)

## Contact

For questions or data requests regarding ElderSea services, contact the maintainers via [GitHub Issues](https://github.com/shoxcx/eldersea-launcher/issues) or the official website [eldersea.tekao.fr](https://eldersea.tekao.fr).
