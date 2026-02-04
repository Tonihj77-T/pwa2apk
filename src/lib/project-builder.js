'use strict';

const fs = require('fs');
const path = require('path');
const { execSync, execFileSync } = require('child_process');

/**
 * Generate a complete TWA Android project from template
 */
function generateProject(config, projectDir) {
  const {
    packageId,
    name,
    launcherName,
    host,
    startUrl,
    themeColor,
    backgroundColor,
    display,
    versionCode,
    versionName,
    iconPath,
  } = config;

  const packagePath = packageId.replace(/\./g, '/');

  // Create directory structure
  const dirs = [
    '',
    'app',
    'app/src/main',
    `app/src/main/java/${packagePath}`,
    'app/src/main/res/values',
    'app/src/main/res/mipmap-mdpi',
    'app/src/main/res/mipmap-hdpi',
    'app/src/main/res/mipmap-xhdpi',
    'app/src/main/res/mipmap-xxhdpi',
    'app/src/main/res/mipmap-xxxhdpi',
    'app/src/main/res/drawable',
    'gradle/wrapper',
  ];

  for (const dir of dirs) {
    fs.mkdirSync(path.join(projectDir, dir), { recursive: true });
  }

  // settings.gradle
  writeFile(projectDir, 'settings.gradle', `
rootProject.name = '${escapeStr(name)}'
include ':app'
`.trim());

  // root build.gradle
  writeFile(projectDir, 'build.gradle', `
buildscript {
    repositories {
        google()
        mavenCentral()
    }
    dependencies {
        classpath 'com.android.tools.build:gradle:8.2.2'
    }
}

allprojects {
    repositories {
        google()
        mavenCentral()
        maven { url "https://jitpack.io" }
    }
}

task clean(type: Delete) {
    delete rootProject.buildDir
}
`.trim());

  // gradle.properties
  writeFile(projectDir, 'gradle.properties', `
android.useAndroidX=true
org.gradle.jvmargs=-Xmx2048m
`.trim());

  // gradle wrapper properties
  writeFile(projectDir, 'gradle/wrapper/gradle-wrapper.properties', `
distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\\://services.gradle.org/distributions/gradle-8.5-bin.zip
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
`.trim());

  // Download gradle wrapper
  downloadGradleWrapper(projectDir);

  // app/build.gradle
  writeFile(projectDir, 'app/build.gradle', `
plugins {
    id 'com.android.application'
}

android {
    namespace '${packageId}'
    compileSdk 34

    defaultConfig {
        applicationId "${packageId}"
        minSdk 21
        targetSdk 34
        versionCode ${versionCode}
        versionName "${versionName}"

        // TWA Metadata
        manifestPlaceholders = [
            hostName: "${host}",
            defaultUrl: "https://${host}${startUrl}",
            launcherName: "${escapeStr(launcherName)}",
            assetStatements: '[{ "relation": ["delegate_permission/common.handle_all_urls"], "target": { "namespace": "web", "site": "https://${host}" } }]'
        ]
    }

    signingConfigs {
        release {
            if (project.hasProperty('RELEASE_STORE_FILE')) {
                storeFile file(RELEASE_STORE_FILE)
                storePassword RELEASE_STORE_PASSWORD
                keyAlias RELEASE_KEY_ALIAS
                keyPassword RELEASE_KEY_PASSWORD
            }
        }
    }

    buildTypes {
        release {
            minifyEnabled true
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt')
            if (project.hasProperty('RELEASE_STORE_FILE')) {
                signingConfig signingConfigs.release
            }
        }
        debug {
            if (project.hasProperty('RELEASE_STORE_FILE')) {
                signingConfig signingConfigs.release
            }
        }
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_1_8
        targetCompatibility JavaVersion.VERSION_1_8
    }
}

dependencies {
    implementation 'com.google.androidbrowserhelper:androidbrowserhelper:2.5.0'
}
`.trim());

  // AndroidManifest.xml
  const displayMode = display === 'fullscreen' ? 'fullscreen' : 'standalone';
  const screenOrientation = 'unspecified';

  writeFile(projectDir, 'app/src/main/AndroidManifest.xml', `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <application
        android:name=".Application"
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="\${launcherName}"
        android:supportsRtl="true"
        android:theme="@style/Theme.LauncherActivity">

        <meta-data
            android:name="asset_statements"
            android:value='\${assetStatements}' />

        <meta-data
            android:name="web_manifest_url"
            android:value="https://\${hostName}/manifest.json" />

        <activity
            android:name=".LauncherActivity"
            android:alwaysRetainTaskState="true"
            android:label="\${launcherName}"
            android:screenOrientation="${screenOrientation}"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="\${hostName}" />
            </intent-filter>
        </activity>

        <activity android:name="com.google.androidbrowserhelper.trusted.FocusActivity" />

        <service
            android:name=".DelegationService"
            android:enabled="true"
            android:exported="true">
            <intent-filter>
                <action android:name="android.support.customtabs.trusted.TRUSTED_WEB_ACTIVITY_SERVICE" />
                <category android:name="android.intent.category.DEFAULT" />
            </intent-filter>
        </service>

        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:grantUriPermissions="true"
            android:exported="false">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/filepaths" />
        </provider>
    </application>
</manifest>`);

  // res/xml/filepaths.xml
  fs.mkdirSync(path.join(projectDir, 'app/src/main/res/xml'), { recursive: true });
  writeFile(projectDir, 'app/src/main/res/xml/filepaths.xml', `<?xml version="1.0" encoding="utf-8"?>
<paths>
    <files-path path="." name="files" />
</paths>`);

  // res/values/strings.xml
  writeFile(projectDir, 'app/src/main/res/values/strings.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${escapeXml(name)}</string>
    <string name="asset_statements">[{\\"relation\\": [\\"delegate_permission/common.handle_all_urls\\"], \\"target\\": {\\"namespace\\": \\"web\\", \\"site\\": \\"https://${host}\\"}}]</string>
</resources>`);

  // res/values/colors.xml
  writeFile(projectDir, 'app/src/main/res/values/colors.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">${themeColor}</color>
    <color name="colorPrimaryDark">${themeColor}</color>
    <color name="navigationColor">#000000</color>
    <color name="navigationDividerColor">#00000000</color>
    <color name="backgroundColor">${backgroundColor}</color>
</resources>`);

  // res/values/styles.xml
  writeFile(projectDir, 'app/src/main/res/values/styles.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.LauncherActivity" parent="Theme.AppCompat.NoActionBar">
        <item name="android:windowBackground">${backgroundColor}</item>
        <item name="android:statusBarColor">${themeColor}</item>
        <item name="android:navigationBarColor">@color/navigationColor</item>
    </style>
</resources>`);

  // Java files
  writeFile(projectDir, `app/src/main/java/${packagePath}/LauncherActivity.java`, `
package ${packageId};

import android.net.Uri;

public class LauncherActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {
    @Override
    protected Uri getLaunchingUrl() {
        return Uri.parse("https://${host}${startUrl}");
    }
}
`.trim());

  writeFile(projectDir, `app/src/main/java/${packagePath}/Application.java`, `
package ${packageId};

public class Application extends android.app.Application {
    @Override
    public void onCreate() {
        super.onCreate();
    }
}
`.trim());

  writeFile(projectDir, `app/src/main/java/${packagePath}/DelegationService.java`, `
package ${packageId};

public class DelegationService extends com.google.androidbrowserhelper.trusted.DelegationService {
}
`.trim());

  // Copy icon to all mipmap directories
  if (iconPath && fs.existsSync(iconPath)) {
    copyIcon(iconPath, projectDir);
  }

  return projectDir;
}

function copyIcon(iconPath, projectDir) {
  const sharp = require('sharp');
  const sizes = {
    'mipmap-mdpi': 48,
    'mipmap-hdpi': 72,
    'mipmap-xhdpi': 96,
    'mipmap-xxhdpi': 144,
    'mipmap-xxxhdpi': 192,
  };

  const promises = Object.entries(sizes).map(([dir, size]) => {
    const destDir = path.join(projectDir, 'app/src/main/res', dir);
    fs.mkdirSync(destDir, { recursive: true });
    return sharp(iconPath)
      .resize(size, size)
      .png()
      .toFile(path.join(destDir, 'ic_launcher.png'));
  });

  return Promise.all(promises);
}

function downloadGradleWrapper(projectDir) {
  // Create a minimal gradlew script that auto-downloads gradle
  const gradlewContent = `#!/bin/bash
# Gradle wrapper - auto-downloads if needed
GRADLE_VERSION="8.5"
GRADLE_DIR="$HOME/.gradle/wrapper/dists/gradle-\${GRADLE_VERSION}-bin"

if ! command -v gradle &> /dev/null; then
    if [ ! -d "$GRADLE_DIR" ]; then
        echo "Downloading Gradle \${GRADLE_VERSION}..."
        mkdir -p "$GRADLE_DIR"
        curl -sL "https://services.gradle.org/distributions/gradle-\${GRADLE_VERSION}-bin.zip" -o "/tmp/gradle-\${GRADLE_VERSION}.zip"
        unzip -qo "/tmp/gradle-\${GRADLE_VERSION}.zip" -d "$GRADLE_DIR"
        rm "/tmp/gradle-\${GRADLE_VERSION}.zip"
    fi
    export PATH="$GRADLE_DIR/gradle-\${GRADLE_VERSION}/bin:$PATH"
fi

SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if [ -d "$GRADLE_DIR/gradle-\${GRADLE_VERSION}" ]; then
    "$GRADLE_DIR/gradle-\${GRADLE_VERSION}/bin/gradle" "$@"
else
    gradle "$@"
fi
`;

  writeFile(projectDir, 'gradlew', gradlewContent);
  fs.chmodSync(path.join(projectDir, 'gradlew'), 0o755);
}

function writeFile(baseDir, filePath, content) {
  const fullPath = path.join(baseDir, filePath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf-8');
}

function escapeStr(str) {
  return str.replace(/'/g, "\\'");
}

function escapeXml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Build the APK using Gradle
 */
function buildApkWithGradle(projectDir, signingConfig) {
  const gradlew = path.join(projectDir, 'gradlew');

  // Set signing properties if provided
  const gradleArgs = [];
  if (signingConfig) {
    gradleArgs.push(`-PRELEASE_STORE_FILE=${signingConfig.keystorePath}`);
    gradleArgs.push(`-PRELEASE_STORE_PASSWORD=${signingConfig.keystorePassword}`);
    gradleArgs.push(`-PRELEASE_KEY_ALIAS=${signingConfig.keyAlias}`);
    gradleArgs.push(`-PRELEASE_KEY_PASSWORD=${signingConfig.keyPassword}`);
  }

  const cmd = `${gradlew} assembleRelease ${gradleArgs.join(' ')}`;

  try {
    execSync(cmd, {
      cwd: projectDir,
      stdio: 'pipe',
      env: {
        ...process.env,
        JAVA_HOME: process.env.JAVA_HOME || findJavaHome(),
        ANDROID_HOME: process.env.ANDROID_HOME || findAndroidHome(),
      },
      timeout: 300000, // 5 min timeout
    });
  } catch (err) {
    throw new Error(`Gradle build failed: ${err.stderr?.toString() || err.message}`);
  }

  // Find the built APK
  const apkPath = path.join(projectDir, 'app/build/outputs/apk/release/app-release.apk');
  const unsignedApkPath = path.join(projectDir, 'app/build/outputs/apk/release/app-release-unsigned.apk');

  if (fs.existsSync(apkPath)) return apkPath;
  if (fs.existsSync(unsignedApkPath)) return unsignedApkPath;

  // Search for any APK
  const outputDir = path.join(projectDir, 'app/build/outputs/apk');
  if (fs.existsSync(outputDir)) {
    const files = findFiles(outputDir, '.apk');
    if (files.length > 0) return files[0];
  }

  throw new Error('APK not found after build. Check Gradle output.');
}

function findFiles(dir, ext) {
  let results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(findFiles(fullPath, ext));
    } else if (entry.name.endsWith(ext)) {
      results.push(fullPath);
    }
  }
  return results;
}

function findJavaHome() {
  // Common Java locations
  const candidates = [
    '/usr/lib/jvm/java-17-openjdk-amd64',
    '/usr/lib/jvm/java-17-openjdk',
    '/usr/lib/jvm/java-11-openjdk-amd64',
    '/usr/lib/jvm/java-11-openjdk',
    '/Library/Java/JavaVirtualMachines',
  ];

  // Try to find via java binary
  try {
    const javaPath = execSync('which java', { encoding: 'utf-8' }).trim();
    const realPath = fs.realpathSync(javaPath);
    // Go up from bin/java to JAVA_HOME
    return path.dirname(path.dirname(realPath));
  } catch {
    // ignore
  }

  // macOS: use java_home utility
  try {
    return execSync('/usr/libexec/java_home 2>/dev/null', { encoding: 'utf-8' }).trim();
  } catch {
    // ignore
  }

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }

  return '';
}

function findAndroidHome() {
  // Common Android SDK locations
  const candidates = [
    path.join(process.env.HOME || '', 'Android/Sdk'),
    path.join(process.env.HOME || '', 'Library/Android/sdk'),
    '/usr/local/lib/android/sdk',
    path.join(process.env.HOME || '', '.android/sdk'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }

  return '';
}

/**
 * Create a keystore for signing
 */
function createKeystore(keystorePath, password, alias, keyPassword) {
  const keytoolCmd = `keytool -genkeypair -v -keystore "${keystorePath}" -alias "${alias}" -keyalg RSA -keysize 2048 -validity 10000 -storepass "${password}" -keypass "${keyPassword}" -dname "CN=pwa2apk, OU=pwa2apk, O=pwa2apk, L=Unknown, ST=Unknown, C=US"`;

  try {
    execSync(keytoolCmd, { stdio: 'pipe' });
  } catch (err) {
    throw new Error(`Failed to create keystore: ${err.message}`);
  }
}

module.exports = {
  generateProject,
  buildApkWithGradle,
  copyIcon,
  createKeystore,
  findJavaHome,
  findAndroidHome,
};
