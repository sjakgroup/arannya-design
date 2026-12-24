// Netlify build: copies the static site into dist/ and pre-composes
// dashboard.html by inlining screens/*.html at <!-- SCREEN: name --> markers
// (this is what server.js does at request time).
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const SCREENS = path.join(ROOT, 'screens');

const EXCLUDE_DIRS = new Set(['node_modules', 'dist', 'database', 'migrations', 'netlify', 'functions', '.git', '.netlify', '.agents']);
const EXCLUDE_FILES = new Set(['server.js', 'package.json', 'package-lock.json', 'netlify.toml']);

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!EXCLUDE_DIRS.has(entry.name)) copyDir(path.join(src, entry.name), path.join(dest, entry.name));
    } else if (!EXCLUDE_FILES.has(entry.name)) {
      fs.copyFileSync(path.join(src, entry.name), path.join(dest, entry.name));
    }
  }
}

function composeDashboard() {
  const dashboardPath = path.join(DIST, 'dashboard.html');
  const dashboard = fs.readFileSync(dashboardPath, 'utf-8');
  const markers = [...dashboard.matchAll(/<!-- SCREEN: ([a-z0-9-]+) -->/g)];
  const screens = markers.map(([, name]) =>
    fs.readFileSync(path.join(SCREENS, `${name}.html`), 'utf-8')
  );
  let i = 0;
  return dashboard.replace(/<!-- SCREEN: [a-z0-9-]+ -->/g, () => screens[i++]);
}

fs.rmSync(DIST, { recursive: true, force: true });
copyDir(ROOT, DIST);
fs.writeFileSync(path.join(DIST, 'dashboard.html'), composeDashboard());

// Cloudflare Pages: serve the composed dashboard at the site root
fs.writeFileSync(path.join(DIST, '_redirects'), '/ /dashboard.html 200\n');

console.log('Build complete: dist/ ready for Netlify/Cloudflare Pages');
