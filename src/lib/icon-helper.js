'use strict';

const sharp = require('sharp');
const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');

/**
 * Download or load an icon and resize it to various sizes needed for Android.
 * Returns the path to the 512x512 icon.
 */
async function prepareIcon(iconSource, workDir) {
  const iconDir = path.join(workDir, 'icons');
  fs.mkdirSync(iconDir, { recursive: true });

  let iconBuffer;

  if (iconSource.startsWith('http://') || iconSource.startsWith('https://')) {
    // Download from URL
    const resp = await fetch(iconSource, { timeout: 30000 });
    if (!resp.ok) throw new Error(`Failed to download icon: ${resp.status}`);
    iconBuffer = await resp.buffer();
  } else {
    // Load from local file
    if (!fs.existsSync(iconSource)) {
      throw new Error(`Icon file not found: ${iconSource}`);
    }
    iconBuffer = fs.readFileSync(iconSource);
  }

  // Generate 512x512 icon
  const icon512Path = path.join(iconDir, 'icon-512.png');
  await sharp(iconBuffer)
    .resize(512, 512, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
    .png()
    .toFile(icon512Path);

  return icon512Path;
}

/**
 * Generate a simple default icon with the first letter of the app name
 */
async function generateDefaultIcon(appName, themeColor, workDir) {
  const iconDir = path.join(workDir, 'icons');
  fs.mkdirSync(iconDir, { recursive: true });

  const letter = (appName || 'A').charAt(0).toUpperCase();
  const color = themeColor || '#4285F4';

  // Create a simple SVG icon
  const svg = `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
    <rect width="512" height="512" rx="80" fill="${color}"/>
    <text x="256" y="360" text-anchor="middle" font-family="Arial, sans-serif"
          font-size="320" font-weight="bold" fill="white">${letter}</text>
  </svg>`;

  const icon512Path = path.join(iconDir, 'icon-512.png');
  await sharp(Buffer.from(svg))
    .resize(512, 512)
    .png()
    .toFile(icon512Path);

  return icon512Path;
}

module.exports = { prepareIcon, generateDefaultIcon };
