'use strict';

const fetch = require('node-fetch');
const { URL } = require('url');

/**
 * Fetch and parse the web manifest from a URL.
 * Falls back to scraping <link rel="manifest"> from the HTML.
 */
async function fetchWebManifest(siteUrl) {
  const baseUrl = new URL(siteUrl);

  // Try common manifest paths first
  const commonPaths = ['/manifest.json', '/manifest.webmanifest', '/site.webmanifest'];

  for (const path of commonPaths) {
    try {
      const manifestUrl = new URL(path, baseUrl).href;
      const resp = await fetch(manifestUrl, {
        headers: { 'User-Agent': 'pwa2apk/1.0' },
        timeout: 10000,
      });
      if (resp.ok) {
        const text = await resp.text();
        const manifest = JSON.parse(text);
        return { manifest, manifestUrl };
      }
    } catch {
      // continue
    }
  }

  // Try scraping the HTML for <link rel="manifest">
  try {
    const resp = await fetch(siteUrl, {
      headers: { 'User-Agent': 'pwa2apk/1.0' },
      timeout: 15000,
    });
    const html = await resp.text();
    const match = html.match(/<link[^>]*rel=["']manifest["'][^>]*href=["']([^"']+)["']/i)
               || html.match(/<link[^>]*href=["']([^"']+)["'][^>]*rel=["']manifest["']/i);

    if (match) {
      const manifestUrl = new URL(match[1], baseUrl).href;
      const mResp = await fetch(manifestUrl, {
        headers: { 'User-Agent': 'pwa2apk/1.0' },
        timeout: 10000,
      });
      if (mResp.ok) {
        const manifest = await mResp.json();
        return { manifest, manifestUrl };
      }
    }
  } catch {
    // continue
  }

  // No manifest found — return empty (we'll use CLI args)
  return { manifest: null, manifestUrl: null };
}

/**
 * Find the best icon URL from a web manifest
 */
function findBestIcon(manifest, baseUrl) {
  if (!manifest || !manifest.icons || manifest.icons.length === 0) return null;

  // Sort by size (largest first)
  const icons = manifest.icons
    .map(icon => {
      const sizes = (icon.sizes || '0x0').split('x').map(Number);
      return {
        src: icon.src,
        size: Math.max(...sizes),
        purpose: icon.purpose || 'any',
      };
    })
    .sort((a, b) => b.size - a.size);

  // Prefer maskable, then any
  const maskable = icons.find(i => i.purpose.includes('maskable'));
  const best = maskable || icons[0];

  if (best) {
    try {
      return new URL(best.src, baseUrl).href;
    } catch {
      return best.src;
    }
  }
  return null;
}

module.exports = { fetchWebManifest, findBestIcon };
