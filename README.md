# 🚀 pwa2apk

Convert any website or PWA into an installable Android APK using **Trusted Web Activity (TWA)** — the official Google-recommended approach.

## What is TWA?

A Trusted Web Activity runs your website in a full-screen Chrome tab without the browser UI. It's the same technology used by many Play Store apps. The result is an APK that:

- ✅ Runs your website in a native Android app shell
- ✅ Can be uploaded to the Google Play Store
- ✅ Supports push notifications, offline mode (if your PWA supports it)
- ✅ Shows no browser URL bar (with Digital Asset Links configured)

## Installation

```bash
# Clone and install
git clone https://github.com/Tonihj77-T/pwa2apk.git
cd pwa2apk
npm install

# Or install globally
npm install -g .
```

## Quick Start

```bash
pwa2apk \
  --url https://example.com \
  --name "My App" \
  --package com.example.myapp
```

This will:
1. Fetch the web manifest from your URL (if available)
2. Download and prepare the app icon
3. Generate a complete Android TWA project
4. Build a signed APK (if Android SDK is available)

## CLI Options

| Option | Required | Description | Default |
|--------|----------|-------------|---------|
| `--url <url>` | ✅ | Website URL to wrap | — |
| `--name <name>` | ✅ | App display name | — |
| `--package <id>` | ✅ | Android package ID (e.g. `com.example.app`) | — |
| `--icon <path>` | ❌ | Path to app icon (PNG, min 512x512) | Auto-detected |
| `--color <hex>` | ❌ | Theme color | `#FFFFFF` |
| `--app-version <code>` | ❌ | Version code (integer) | `1` |
| `--output <dir>` | ❌ | Output directory | `./output` |
| `--display <mode>` | ❌ | Display mode: `standalone`, `fullscreen`, `minimal-ui` | `standalone` |
| `--keystore-path <path>` | ❌ | Existing keystore file | Auto-generated |
| `--keystore-password <pass>` | ❌ | Keystore password | `pwa2apk-default` |
| `--key-alias <alias>` | ❌ | Key alias | `android` |
| `--key-password <pass>` | ❌ | Key password | Same as keystore |
| `--skip-signing` | ❌ | Build unsigned APK | `false` |
| `--no-build` | ❌ | Only generate project, skip APK build | `false` |

## Examples

### Basic usage
```bash
pwa2apk --url https://app.example.com --name "My PWA" --package com.example.mypwa
```

### With custom icon and theme
```bash
pwa2apk \
  --url https://app.example.com \
  --name "Cool App" \
  --package com.example.coolapp \
  --icon ./my-icon.png \
  --color "#FF5722" \
  --app-version 2
```

### With existing keystore (for Play Store updates)
```bash
pwa2apk \
  --url https://app.example.com \
  --name "My App" \
  --package com.example.myapp \
  --keystore-path ./my-release-key.jks \
  --keystore-password mySecretPass \
  --key-alias myKeyAlias \
  --key-password myKeyPass
```

### Generate project only (no build)
```bash
# If you don't have Android SDK installed, the tool generates the project
# which you can then build in Android Studio or via CI/CD
pwa2apk --url https://example.com --name "My App" --package com.example.app
```

## Prerequisites

### For full APK build:
- **Node.js** >= 16
- **Java JDK** >= 11 (set `JAVA_HOME`)
- **Android SDK** (set `ANDROID_HOME`)
  - Android SDK Build-Tools
  - Android SDK Platform 34

### For project generation only:
- **Node.js** >= 16

### Installing Android SDK (without Android Studio)

```bash
# Linux
sudo apt install default-jdk
wget https://dl.google.com/android/repository/commandlinetools-linux-latest.zip
unzip commandlinetools-linux-latest.zip -d ~/android-sdk/cmdline-tools/latest
export ANDROID_HOME=~/android-sdk
export PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin
sdkmanager "platform-tools" "platforms;android-34" "build-tools;34.0.0"

# macOS (with Homebrew)
brew install openjdk
brew install --cask android-commandlinetools
sdkmanager "platform-tools" "platforms;android-34" "build-tools;34.0.0"
```

## Output

The tool produces:

- **`<package>-v<version>.apk`** — Signed APK ready for testing or Play Store upload
- **`android-project/`** — Complete Android project (if build fails or SDK not found)

## Digital Asset Links

For the TWA to show your site without the browser URL bar, you need to set up Digital Asset Links:

1. Get your signing certificate fingerprint:
   ```bash
   keytool -list -v -keystore release.keystore -alias android
   ```

2. Host this JSON at `https://yourdomain.com/.well-known/assetlinks.json`:
   ```json
   [{
     "relation": ["delegate_permission/common.handle_all_urls"],
     "target": {
       "namespace": "android_app",
       "package_name": "com.example.app",
       "sha256_cert_fingerprints": ["YOUR:SHA256:FINGERPRINT:HERE"]
     }
   }]
   ```

## How It Works

1. **Fetches web manifest** — Looks for `/manifest.json`, `/manifest.webmanifest`, or `<link rel="manifest">` in the HTML
2. **Prepares icons** — Downloads/resizes icons to all required Android densities (mdpi through xxxhdpi)
3. **Generates Android project** — Creates a complete Gradle project using `android-browser-helper` (Google's official TWA library)
4. **Creates signing key** — Auto-generates a release keystore (or uses your existing one)
5. **Builds APK** — Runs `gradle assembleRelease` to produce a signed APK

## CI/CD Integration

You can use pwa2apk in GitHub Actions:

```yaml
name: Build APK
on: push

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'
      - name: Setup Android SDK
        uses: android-actions/setup-android@v3
      - run: npm install
      - run: |
          node bin/pwa2apk.js \
            --url https://your-pwa.com \
            --name "Your App" \
            --package com.your.app \
            --output ./dist
      - uses: actions/upload-artifact@v4
        with:
          name: apk
          path: ./dist/*.apk
```

## License

MIT

## Credits

- [Google's android-browser-helper](https://github.com/nicolo-nicolo/nicolo-nicolo) — TWA support library
- [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) — Inspiration for this project
- [Trusted Web Activity docs](https://developer.chrome.com/docs/android/trusted-web-activity/)
