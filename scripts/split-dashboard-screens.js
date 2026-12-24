const fs = require('fs');
const path = require('path');

const workspace = path.resolve(__dirname, '..');
const dashboardPath = path.join(workspace, 'dashboard.html');
const screensPath = path.join(workspace, 'screens');
const html = fs.readFileSync(dashboardPath, 'utf8');

function findTagEnd(source, start) {
  let quote = null;
  for (let index = start; index < source.length; index += 1) {
    const character = source[index];
    if (quote) {
      if (character === quote) quote = null;
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === '>') {
      return index + 1;
    }
  }
  return source.length;
}

function nextHtmlTag(source, start) {
  let index = source.indexOf('<', start);
  while (index !== -1) {
    if (source.startsWith('<!--', index)) {
      const commentEnd = source.indexOf('-->', index + 4);
      index = commentEnd === -1 ? source.length : source.indexOf('<', commentEnd + 3);
      continue;
    }

    const tagEnd = findTagEnd(source, index);
    const tag = source.slice(index, tagEnd);
    const rawTag = /^<(script|style)\b/i.exec(tag);
    if (rawTag) {
      const closeStart = source.toLowerCase().indexOf(`</${rawTag[1].toLowerCase()}`, tagEnd);
      if (closeStart === -1) return null;
      index = source.indexOf('<', findTagEnd(source, closeStart));
      continue;
    }

    return { start: index, end: tagEnd, tag };
  }
  return null;
}

function findSectionRanges(source) {
  const ranges = [];
  const sectionTag = /<div\b[^>]*>/gi;
  let match;
  while ((match = sectionTag.exec(source))) {
    const token = { start: match.index, end: sectionTag.lastIndex, tag: match[0] };
    if (!/^<div\b/i.test(token.tag)) continue;
    const classMatch = /\bclass\s*=\s*(["'])(.*?)\1/i.exec(token.tag);
    const idMatch = /\bid\s*=\s*(["'])(.*?)\1/i.exec(token.tag);
    if (!classMatch || !classMatch[2].split(/\s+/).includes('content-section') || !idMatch) continue;

    let depth = 1;
    let endCursor = token.end;
    let closingToken;
    while ((closingToken = nextHtmlTag(source, endCursor))) {
      endCursor = closingToken.end;
      if (/^<div\b/i.test(closingToken.tag) && !/\/\s*>$/.test(closingToken.tag)) depth += 1;
      else if (/^<\/div\s*>$/i.test(closingToken.tag)) depth -= 1;
      if (depth === 0) break;
    }
    if (depth !== 0) throw new Error(`Could not find closing div for ${idMatch[2]}`);

    const id = idMatch[2];
    if (!/^[a-z0-9-]+$/i.test(id)) throw new Error(`Unexpected screen id: ${id}`);
    ranges.push({ start: token.start, end: endCursor, name: id.replace(/-section$/, '') });
    sectionTag.lastIndex = endCursor;
  }
  return ranges;
}

const ranges = findSectionRanges(html);
if (ranges.length === 0) throw new Error('No screen sections found in dashboard.html');
if (fs.existsSync(screensPath)) throw new Error('screens/ already exists; refusing to overwrite files');

fs.mkdirSync(screensPath, { recursive: true });
for (const range of ranges) {
  fs.writeFileSync(path.join(screensPath, `${range.name}.html`), html.slice(range.start, range.end));
}

let updatedHtml = html;
for (const range of [...ranges].reverse()) {
  updatedHtml = `${updatedHtml.slice(0, range.start)}<!-- SCREEN: ${range.name} -->${updatedHtml.slice(range.end)}`;
}
fs.writeFileSync(dashboardPath, updatedHtml);
console.log(`Extracted ${ranges.length} screens: ${ranges.map(range => range.name).join(', ')}`);