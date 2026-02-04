'use strict';

const fs = require('fs');
const path = require('path');
const chalk = require('chalk');
const ora = require('ora');
const { URL } = require('url');

const { fetchWebManifest, findBestIcon } = require('./lib/manifest-fetcher');
const { prepareIcon, generateDefaultIcon } = require('./lib/icon-helper');
const { generateProject, buildApkWithGradle, copyIcon, createKeystore, findJavaHome, findAndroidHome } = require('./lib/project-builder');

async function buildApk(options) {
  const {
    url,
    name,
    packageId,
    iconPath,
    themeColor = '#FFFFFF',
    versionCode = 1,
    outputDir = './output',
    keystorePath,
    keystorePassword,
    keyAlias = 'android',
    keyPassword,
    display = 'standalone',
    skipSigning = false,
    noBuild = false,
  } = options;

  // Parse the URL
  const parsedUrl = new URL(url);
  const host = parsedUrl.hostname;
  const startUrl = parsedUrl.pathname || '/';
  const launcherName = name.length > 12 ? name.substring(0, 12) : name;

  // Create work directory
  const workDir = path.join(require('os').tmpdir(), `pwa2apk-${Date.now()}`);
  const projectDir = path.join(workDir, 'project');
  fs.mkdirSync(workDir, { recursive: true });

  // ─── Step 1: Check prerequisites ───
  const spinner = ora('Checking prerequisites...').start();

  const javaHome = process.env.JAVA_HOME || findJavaHome();
  const androidHome = process.env.ANDROID_HOME || findAndroidHome();

  const issues = [];
  if (!javaHome) issues.push('Java JDK not found (set JAVA_HOME)');
  if (!androidHome) issues.push('Android SDK not found (set ANDROID_HOME)');

  if (issues.length > 0) {
    spinner.warn('Prerequisites check');
    console.log('');
    console.log(chalk.yellow('  ⚠ Missing prerequisites:'));
    issues.forEach(i => console.log(chalk.yellow(`    • ${i}`)));
    console.log('');
    console.log(chalk.gray('  The project will be generated but cannot be built locally.'));
    console.log(chalk.gray('  You can build it on a machine with the Android SDK or via CI/CD.'));
    console.log('');
  } else {
    spinner.succeed(`Prerequisites OK (Java: ${path.basename(javaHome)}, Android SDK: ✓)`);
  }

  // ─── Step 2: Fetch web manifest ───
  const spinner2 = ora('Fetching web manifest...').start();
  let webManifest = null;
  let iconUrl = null;

  try {
    const result = await fetchWebManifest(url);
    webManifest = result.manifest;
    if (webManifest) {
      spinner2.succeed(`Web manifest found${result.manifestUrl ? ` (${result.manifestUrl})` : ''}`);
      iconUrl = findBestIcon(webManifest, url);
    } else {
      spinner2.info('No web manifest found — using CLI parameters');
    }
  } catch (err) {
    spinner2.info('Could not fetch web manifest — using CLI parameters');
  }

  // ─── Step 3: Prepare icon ───
  const spinner3 = ora('Preparing app icon...').start();
  let finalIconPath = null;

  try {
    if (iconPath) {
      finalIconPath = await prepareIcon(iconPath, workDir);
      spinner3.succeed('Custom icon prepared (512x512)');
    } else if (iconUrl) {
      finalIconPath = await prepareIcon(iconUrl, workDir);
      spinner3.succeed('Icon from web manifest prepared (512x512)');
    } else {
      finalIconPath = await generateDefaultIcon(name, themeColor, workDir);
      spinner3.succeed('Default icon generated (512x512)');
    }
  } catch (err) {
    finalIconPath = await generateDefaultIcon(name, themeColor, workDir);
    spinner3.warn(`Icon preparation failed, using generated icon: ${err.message}`);
  }

  // ─── Step 4: Generate Android project ───
  const spinner4 = ora('Generating TWA Android project...').start();

  const projectConfig = {
    packageId,
    name,
    launcherName,
    host,
    startUrl,
    themeColor,
    backgroundColor: themeColor,
    display,
    versionCode,
    versionName: `${versionCode}.0`,
    iconPath: finalIconPath,
  };

  generateProject(projectConfig, projectDir);

  // Copy icons to mipmap directories
  if (finalIconPath) {
    await copyIcon(finalIconPath, projectDir);
  }

  spinner4.succeed('TWA Android project generated');

  // ─── Step 5: Setup signing ───
  let signingConfig = null;
  if (!skipSigning) {
    const spinner5 = ora('Setting up APK signing...').start();

    const effectiveKeystorePath = keystorePath || path.join(workDir, 'release.keystore');
    const effectiveKeystorePass = keystorePassword || 'pwa2apk-default';
    const effectiveKeyPass = keyPassword || effectiveKeystorePass;

    if (!keystorePath || !fs.existsSync(keystorePath)) {
      try {
        createKeystore(effectiveKeystorePath, effectiveKeystorePass, keyAlias, effectiveKeyPass);
        spinner5.succeed('Signing keystore created');
      } catch (err) {
        spinner5.warn(`Could not create keystore: ${err.message}`);
      }
    } else {
      spinner5.succeed('Using existing keystore');
    }

    if (fs.existsSync(effectiveKeystorePath)) {
      signingConfig = {
        keystorePath: effectiveKeystorePath,
        keystorePassword: effectiveKeystorePass,
        keyAlias,
        keyPassword: effectiveKeyPass,
      };
    }
  }

  // ─── Step 6: Build APK ───
  if (!noBuild && javaHome && androidHome) {
    const spinner6 = ora('Building APK (this may take a while)...').start();

    try {
      const apkPath = buildApkWithGradle(projectDir, signingConfig);
      spinner6.succeed('APK built successfully!');

      // Copy APK to output directory
      fs.mkdirSync(outputDir, { recursive: true });
      const outputApk = path.join(outputDir, `${packageId}-v${versionCode}.apk`);
      fs.copyFileSync(apkPath, outputApk);

      console.log('');
      console.log(chalk.green.bold('  ✅ APK ready!'));
      console.log(chalk.white(`  📦 ${outputApk}`));
      console.log('');

      return { apkPath: outputApk, projectDir };
    } catch (err) {
      spinner6.fail(`APK build failed: ${err.message}`);
      console.log('');
      console.log(chalk.yellow('  The project has been generated and can be built manually.'));
    }
  }

  // ─── Copy project to output regardless ───
  fs.mkdirSync(outputDir, { recursive: true });
  const outputProjectDir = path.join(outputDir, 'android-project');

  // Copy project directory
  copyDirSync(projectDir, outputProjectDir);

  // Also copy keystore if it exists
  if (signingConfig && fs.existsSync(signingConfig.keystorePath)) {
    fs.copyFileSync(signingConfig.keystorePath, path.join(outputProjectDir, 'release.keystore'));
  }

  console.log('');
  console.log(chalk.green.bold('  ✅ Android TWA project generated!'));
  console.log(chalk.white(`  📁 ${outputProjectDir}`));
  console.log('');
  console.log(chalk.gray('  To build the APK manually:'));
  console.log(chalk.gray(`    cd ${outputProjectDir}`));
  console.log(chalk.gray('    ./gradlew assembleRelease'));
  console.log('');
  console.log(chalk.gray('  Or import into Android Studio and build from there.'));
  console.log('');

  // ─── Digital Asset Links reminder ───
  console.log(chalk.yellow.bold('  ⚠ Digital Asset Links'));
  console.log(chalk.gray('  For the TWA to work without the browser bar, host this file:'));
  console.log(chalk.gray(`  https://${host}/.well-known/assetlinks.json`));
  console.log('');
  console.log(chalk.gray('  Get your SHA-256 fingerprint with:'));
  console.log(chalk.gray(`    keytool -list -v -keystore release.keystore -alias ${keyAlias}`));
  console.log('');

  return { projectDir: outputProjectDir };
}

function copyDirSync(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

module.exports = { buildApk };
