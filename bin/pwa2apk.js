#!/usr/bin/env node

'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const path = require('path');
const { buildApk } = require('../src/index');
const pkg = require('../package.json');

const program = new Command();

program
  .name('pwa2apk')
  .description('Convert a website/PWA into an installable Android APK (TWA)')
  .version(pkg.version)
  .requiredOption('--url <url>', 'Website URL to wrap as APK')
  .requiredOption('--name <name>', 'App display name')
  .requiredOption('--package <package>', 'Android package ID (e.g. com.example.app)')
  .option('--icon <path>', 'Path to app icon (PNG, min 512x512)')
  .option('--color <hex>', 'Theme color hex (e.g. #4285F4)', '#FFFFFF')
  .option('--app-version <code>', 'Version code (integer)', '1')
  .option('--output <dir>', 'Output directory for the APK', './output')
  .option('--keystore-path <path>', 'Path to existing keystore file')
  .option('--keystore-password <pass>', 'Keystore password')
  .option('--key-alias <alias>', 'Key alias', 'android')
  .option('--key-password <pass>', 'Key password')
  .option('--display <mode>', 'Display mode: standalone, fullscreen, minimal-ui', 'standalone')
  .option('--skip-signing', 'Build unsigned APK', false)
  .option('--no-build', 'Only generate the project, skip APK build')
  .action(async (opts) => {
    console.log('');
    console.log(chalk.bold.cyan('🚀 pwa2apk') + chalk.gray(` v${pkg.version}`));
    console.log(chalk.gray('   Convert PWA → Android APK (TWA)'));
    console.log('');

    try {
      await buildApk({
        url: opts.url,
        name: opts.name,
        packageId: opts.package,
        iconPath: opts.icon,
        themeColor: opts.color,
        versionCode: parseInt(opts.appVersion, 10),
        outputDir: path.resolve(opts.output),
        keystorePath: opts.keystorePath,
        keystorePassword: opts.keystorePassword,
        keyAlias: opts.keyAlias,
        keyPassword: opts.keyPassword,
        display: opts.display,
        skipSigning: opts.skipSigning,
        noBuild: !opts.build,
      });
    } catch (err) {
      console.error('');
      console.error(chalk.red('✖ Build failed:'), err.message);
      if (process.env.DEBUG) {
        console.error(err.stack);
      }
      process.exit(1);
    }
  });

program.parse();
