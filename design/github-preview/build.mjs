/*
 * Builds a self-contained mock of the GitHub repository page (README) and the
 * v0.1.0 release page for local preview before publishing.
 *
 *   node design/github-preview/build.mjs
 *   -> design/github-preview/index.html
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const REPO_URL = "https://github.com/Amatsuki-Ichika/LyricMora";
const REPO_OWNER = "Amatsuki-Ichika";
const REPO_NAME = "LyricMora";

const root = path.resolve(import.meta.dirname, "..", "..");
const outDir = path.resolve(import.meta.dirname);
const packageJson = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const RELEASE_VERSION = String(packageJson.version || "0.1.0");
const RELEASE_TAG = `v${RELEASE_VERSION}`;
const readmeMd = readFileSync(path.join(root, "README.md"), "utf8");
const readmeZhMd = readFileSync(path.join(root, "README.zh-CN.md"), "utf8");
const releaseNotesSource = readFileSync(path.join(root, "RELEASE_NOTES.md"), "utf8");
const changelogSource = readFileSync(path.join(root, "CHANGELOG.md"), "utf8");
const previewDataUri =
  "data:image/png;base64," + readFileSync(path.join(root, "preview.png")).toString("base64");
const iconDataUri =
  "data:image/png;base64," + readFileSync(path.join(root, "desktop", "assets", "icon.png")).toString("base64");

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const IMAGE_MAP = new Map([
  ["preview.png", previewDataUri],
  ["desktop/assets/icon.png", iconDataUri],
  [`${REPO_URL}/raw/main/preview.png`, previewDataUri],
  ["https://raw.githubusercontent.com/Amatsuki-Ichika/LyricMora/main/preview.png", previewDataUri]
]);

function resolveLink(url) {
  if (/^(https?:|mailto:|#)/.test(url)) return url;
  return REPO_URL + "/blob/main/" + encodeURI(url.replace(/^\.\//, ""));
}

/** Render shields.io static and common dynamic badges locally so the preview works offline. */
function badgeDataUri(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.hostname !== "img.shields.io") return null;
  const params = parsed.searchParams;
  const style = params.get("style") || "flat";
  const isBadge = style === "for-the-badge";
  const height = isBadge ? 28 : 20;
  const fontSize = 11;
  const weight = isBadge ? 700 : 400;
  const letterSpacing = isBadge ? ".6" : "0";
  const radius = isBadge ? 3 : 0;
  const pad = isBadge ? 20 : 13;
  const hex = (value, fallback) => {
    const raw = String(value || fallback).replace(/^#/, "");
    return /^[0-9a-f]{3,8}$/i.test(raw) ? "#" + raw : "#555555";
  };
  const labelColor = hex(params.get("labelColor"), "555555");
  let messageColor = hex(params.get("color"), "4B67B4");
  let label = "";
  let message = "";
  let pathname;
  try {
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    pathname = parsed.pathname;
  }
  const staticPrefix = "/badge/";
  if (pathname.startsWith(staticPrefix)) {
    const raw = pathname.slice(staticPrefix.length);
    const guarded = raw.replace(/--/g, "\u0001");
    const parts = guarded.split("-").map((part) => part.replace(/\u0001/g, "-"));
    if (parts.length !== 3) return null;
    label = parts[0].replace(/_/g, " ");
    message = parts[1].replace(/_/g, " ");
    messageColor = hex(parts[2], "4B67B4");
  } else if (pathname.startsWith("/github/actions/workflow/status/")) {
    label = params.get("label") || "CI";
    message = "passing";
  } else if (pathname.startsWith("/github/v/release/")) {
    label = params.get("label") || "release";
    message = RELEASE_TAG;
  } else {
    return null;
  }
  const display = (text) => (isBadge ? text.toUpperCase() : text);
  const charW = isBadge ? 8.3 : 6.6;
  const widthOf = (text) => Math.max(isBadge ? 46 : 34, Math.round(display(text).length * charW + (isBadge ? 24 : 13)));
  const lw = widthOf(label);
  const mw = widthOf(message);
  const total = lw + mw;
  const baseline = Math.round(height / 2 + fontSize * 0.36);
  const textColor = (color) => {
    const raw = String(color).replace(/^#/, "");
    const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
    if (!/^[0-9a-f]{6}$/i.test(full)) return "#ffffff";
    const channel = (index) => {
      const v = parseInt(full.slice(index, index + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    const lum = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
    return lum > 0.55 ? "#1f2328" : "#ffffff";
  };
  const text = (x, value, color) =>
    `<text x="${x}" y="${baseline}" fill="${textColor(color)}">${escapeHtml(display(value))}</text>`;
  const rects =
    radius > 0
      ? `<rect width="${lw}" height="${height}" rx="${radius}" fill="${labelColor}"/>` +
        `<rect x="${lw - radius}" width="${mw + radius}" height="${height}" rx="${radius}" fill="${messageColor}"/>` +
        `<rect x="${lw - radius}" width="${radius * 2}" height="${height}" fill="${messageColor}"/>`
      : `<rect width="${lw}" height="${height}" fill="${labelColor}"/>` +
        `<rect x="${lw}" width="${mw}" height="${height}" fill="${messageColor}"/>`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="${height}" viewBox="0 0 ${total} ${height}" role="img" aria-label="${escapeHtml(
      label
    )}: ${escapeHtml(message)}">` +
    rects +
    `<g text-anchor="middle" font-family="Verdana,DejaVu Sans,Tahoma,sans-serif" font-size="${fontSize}" font-weight="${weight}" letter-spacing="${letterSpacing}">` +
    text(lw / 2, label, labelColor) +
    text(lw + mw / 2, message, messageColor) +
    `</g></svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

function resolveImage(url) {
  if (IMAGE_MAP.has(url)) return IMAGE_MAP.get(url);
  if (url.startsWith("https://img.shields.io/")) return badgeDataUri(url) || url;
  return url;
}

function rewriteRawHtml(html) {
  html = html.replace(/<img\b([^>]*)>/gi, (_match, attrs) => {
    const body = attrs.replace(/\bsrc="([^"]+)"/i, (_m, rawSrc) => {
      const resolved = resolveImage(rawSrc.replace(/&amp;/g, "&"));
      return `src="${resolved}"`;
    });
    const extra = [];
    if (!/\bclass=/i.test(body) && /src="data:image\/svg\+xml/.test(body)) extra.push('class="badge"');
    if (!/\bloading=/i.test(body)) extra.push('loading="lazy"');
    return `<img${body}${extra.length ? " " + extra.join(" ") : ""}>`;
  });
  html = html.replace(/<a\b([^>]*)>/gi, (_match, attrs) => {
    const body = attrs.replace(/\bhref="([^"]+)"/i, (_m, rawHref) => {
      const href = resolveLink(rawHref.replace(/&amp;/g, "&"));
      const external = /^https?:/.test(href);
      return `href="${escapeHtml(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ""}`;
    });
    return `<a${body}>`;
  });
  return html;
}

/* ------------------------- tiny Markdown renderer ------------------------- */

function renderInline(text) {
  const tokens = [];
  const keep = (html) => {
    tokens.push(html);
    return `\u0000${tokens.length - 1}\u0000`;
  };

  text = text.replace(/\[!\[([^\]]*)\]\(([^)]+)\)\]\(([^)]+)\)/g, (_, alt, imgUrl, linkUrl) => {
    const src = resolveImage(imgUrl.trim());
    const href = resolveLink(linkUrl.trim());
    const external = /^https?:/.test(href);
    return keep(
      `<a href="${escapeHtml(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ""}><img class="badge" src="${src}" alt="${escapeHtml(
        alt
      )}" /></a>`
    );
  });
  text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, rawUrl) => {
    const url = rawUrl.trim().replace(/\s+"[^"]*"$/, "");
    const src = resolveImage(url);
    const isBadge = url.startsWith("https://img.shields.io/");
    return keep(`<img${isBadge ? ' class="badge"' : ""} src="${src}" alt="${escapeHtml(alt)}" loading="lazy" />`);
  });
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, rawUrl) => {
    const url = rawUrl.trim().replace(/\s+"[^"]*"$/, "");
    const href = resolveLink(url);
    const external = /^https?:/.test(href);
    return keep(
      `<a href="${escapeHtml(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ""}>${renderInline(label)}</a>`
    );
  });
  text = text.replace(/`([^`]+)`/g, (_, code) => keep(`<code>${escapeHtml(code)}</code>`));

  text = escapeHtml(text);
  text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/__([^_]+)__/g, "<strong>$1</strong>");

  for (let pass = 0; pass < 5; pass++) {
    text = text.replace(/\u0000(\d+)\u0000/g, (_, index) => tokens[Number(index)]);
  }
  return text;
}

function splitRow(line) {
  let text = line.trim();
  if (text.startsWith("|")) text = text.slice(1);
  if (text.endsWith("|")) text = text.slice(0, -1);
  return text.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line) {
  const trimmed = line.trim();
  if (!trimmed.includes("-")) return false;
  return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/.test(trimmed);
}

function isBlockStart(lines, index) {
  const line = lines[index];
  return (
    /^\s*```/.test(line) ||
    /^#{1,6}\s/.test(line) ||
    /^>\s?/.test(line) ||
    /^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line) ||
    /^(\s*)([-*+]|\d+\.)\s+/.test(line) ||
    (line.includes("|") && index + 1 < lines.length && isTableSeparator(lines[index + 1]))
  );
}

function parseList(lines, start) {
  const first = /^(\s*)([-*+]|\d+\.)\s+/.exec(lines[start]);
  const baseIndent = first[1].length;
  const ordered = /\d+\./.test(first[2]);
  const items = [];
  let i = start;

  while (i < lines.length) {
    const match = /^(\s*)([-*+]|\d+\.)\s+(.*)$/.exec(lines[i]);
    if (!match || match[1].length !== baseIndent || /\d+\./.test(match[2]) !== ordered) break;
    const contentIndent = baseIndent + match[2].length + 1;
    const itemLines = [match[3]];
    i++;

    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) {
        let j = i;
        while (j < lines.length && !lines[j].trim()) j++;
        const next = j < lines.length ? lines[j] : "";
        const nextIndent = next.match(/^\s*/)[0].length;
        const nextIsItem = /^(\s*)([-*+]|\d+\.)\s+/.test(next) && nextIndent === baseIndent;
        if (j < lines.length && nextIndent > baseIndent && !nextIsItem) {
          itemLines.push("");
          i = j;
          continue;
        }
        break;
      }
      const indent = line.match(/^\s*/)[0].length;
      if (indent > baseIndent) {
        const strip = Math.min(indent, contentIndent);
        itemLines.push(line.slice(strip));
        i++;
        continue;
      }
      break;
    }

    items.push(itemLines.join("\n").trimEnd());

    let j = i;
    while (j < lines.length && !lines[j].trim()) j++;
    const nextMatch = j < lines.length ? /^(\s*)([-*+]|\d+\.)\s+/.exec(lines[j]) : null;
    if (nextMatch && nextMatch[1].length === baseIndent && /\d+\./.test(nextMatch[2]) === ordered) {
      i = j;
      continue;
    }
    break;
  }

  const tag = ordered ? "ol" : "ul";
  const startNumber = ordered ? parseInt(first[2], 10) : 1;
  const startAttr = ordered && startNumber !== 1 ? ` start="${startNumber}"` : "";
  const html =
    `<${tag}${startAttr}>` +
    items.map((item) => `<li>${renderMarkdown(item)}</li>`).join("") +
    `</${tag}>`;
  return { html, next: i };
}

function renderMarkdown(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }

    const rawHtml = /^<(div|p|h1|h2|h3|h4|table|details|center|picture)(\s|>)/i.exec(line.trim());
    if (rawHtml) {
      const tag = rawHtml[1].toLowerCase();
      const close = new RegExp(`</${tag}>`, "i");
      const block = [line];
      i++;
      if (!close.test(line)) {
        while (i < lines.length) {
          block.push(lines[i]);
          const done = close.test(lines[i]);
          i++;
          if (done) break;
        }
      }
      out.push(rewriteRawHtml(block.join("\n")));
      continue;
    }

    const fence = /^\s*```(\S*)\s*$/.exec(line);
    if (fence) {
      const language = fence[1];
      const code = [];
      i++;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
        code.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      out.push(
        `<pre class="md-pre"><code${language ? ` class="language-${escapeHtml(language)}"` : ""}>${escapeHtml(
          code.join("\n")
        )}</code></pre>`
      );
      continue;
    }

    const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const raw = heading[2];
      const id = raw
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s-]/gu, "")
        .trim()
        .replace(/\s+/g, "-");
      out.push(`<h${level} id="${escapeHtml(id)}">${renderInline(raw)}</h${level}>`);
      i++;
      continue;
    }

    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      out.push("<hr />");
      i++;
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quote = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quote.push(lines[i].replace(/^>\s?/, ""));
        i++;
      }
      out.push(`<blockquote>${renderMarkdown(quote.join("\n"))}</blockquote>`);
      continue;
    }

    if (line.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const header = splitRow(line);
      const separator = splitRow(lines[i + 1]);
      const aligns = separator.map((cell) =>
        cell.startsWith(":") && cell.endsWith(":") ? "center" : cell.endsWith(":") ? "right" : ""
      );
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
        bodyRows.push(splitRow(lines[i]));
        i++;
      }
      const headHtml =
        "<tr>" +
        header
          .map((cell, index) => {
            const align = aligns[index] ? ` style="text-align:${aligns[index]}"` : "";
            return `<th${align}>${renderInline(cell)}</th>`;
          })
          .join("") +
        "</tr>";
      const bodyHtml = bodyRows
        .map(
          (row) =>
            "<tr>" +
            row
              .map((cell, index) => {
                const align = aligns[index] ? ` style="text-align:${aligns[index]}"` : "";
                return `<td${align}>${renderInline(cell)}</td>`;
              })
              .join("") +
            "</tr>"
        )
        .join("");
      out.push(
        `<div class="md-table-wrap"><table><thead>${headHtml}</thead><tbody>${bodyHtml}</tbody></table></div>`
      );
      continue;
    }

    if (/^(\s*)([-*+]|\d+\.)\s+/.test(line)) {
      const result = parseList(lines, i);
      out.push(result.html);
      i = result.next;
      continue;
    }

    const paragraph = [line];
    i++;
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines, i)) {
      paragraph.push(lines[i]);
      i++;
    }
    out.push(`<p>${renderInline(paragraph.join(" "))}</p>`);
  }

  return out.join("\n");
}

/* --------------------------------- icons --------------------------------- */

const ICONS = {
  logo: '<path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.46-1.11-1.46-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.56 9.56 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" fill="currentColor" stroke="none"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  repo: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  fork: '<circle cx="12" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><path d="M18 9v2c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V9"/><path d="M12 12v3"/>',
  star: '<path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01Z"/>',
  code: '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
  issue: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  pr: '<circle cx="6" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M6 7.5v9"/><path d="M18 16.5V9a3 3 0 0 0-3-3h-4"/><path d="m13 4-3 2 3 2"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4Z"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  graph: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="m19 9-5 5-4-4-3 3"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
  scale: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  tag: '<path d="M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.41l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".8" fill="currentColor"/>',
  package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.42"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  codeBtn: '<path d="m18 16 4-4-4-4"/><path d="m6 8-4 4 4 4"/><path d="m14.5 4-5 16"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  archive: '<rect x="2" y="4" width="20" height="5" rx="1"/><path d="M4 9v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/>'
};

function icon(name, className = "") {
  const body = ICONS[name] || ICONS.file;
  return `<svg class="icon${className ? " " + className : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

/* ------------------------------ repo content ------------------------------ */

const FILE_ROWS = [
  ["folder", ".github", "ci: add workflow and issue templates", "2 hours ago"],
  ["folder", "design", "design: refresh Penpot prototype and screenshots", "2 hours ago"],
  ["folder", "desktop", "feat(desktop): dark integrated title bar and unified icon", "2 hours ago"],
  ["folder", "docs", "docs: sync architecture, HQ align and UI skill notes", "3 hours ago"],
  ["folder", "js", "refactor: drop browser aligner, keep high-accuracy path", "4 hours ago"],
  ["folder", "src", "feat(ui): simplify toolbar and relax responsive labels", "4 hours ago"],
  ["folder", "tests", "test: mock local HQ service and add responsive checks", "4 hours ago"],
  ["folder", "tools", "chore(hq-align): refine local service bridge", "1 day ago"],
  ["file", ".gitignore", "chore: ignore models, caches, audio and desktop builds", "2 hours ago"],
  ["file", "CHANGELOG.md", "docs: update changelog for v0.1.0", "2 hours ago"],
  ["file", "LICENSE", "docs: relicense under AGPL-3.0-or-later", "1 day ago"],
  ["file", "README.md", "docs: prepare GitHub README and release preview", "2 minutes ago"],
  ["file", "README.zh-CN.md", "docs: add Simplified Chinese README", "2 minutes ago"],
  ["file", "package.json", "chore: rename to LyricMora and add desktop scripts", "1 day ago"]
];

const fileRowsHtml = FILE_ROWS.map(
  ([kind, name, message, time]) => `
    <div class="file-row">
      <span class="file-icon ${kind}">${icon(kind === "folder" ? "folder" : "file")}</span>
      <a class="file-name" href="#">${escapeHtml(name)}</a>
      <span class="file-msg">${escapeHtml(message)}</span>
      <span class="file-time">${escapeHtml(time)}</span>
    </div>`
).join("");

const TOPICS = [
  "lyrics",
  "lrc",
  "karaoke",
  "lyric-editor",
  "electron",
  "react",
  "typescript",
  "forced-alignment",
  "demucs"
];

const LANGUAGES = [
  ["TypeScript", "58.6%", "#3178c6"],
  ["CSS", "14.2%", "#663399"],
  ["JavaScript", "11.8%", "#f1e05a"],
  ["Python", "9.7%", "#3572a5"],
  ["HTML", "3.5%", "#e34c26"],
  ["PowerShell", "2.2%", "#012456"]
];

const topicsHtml = TOPICS.map((topic) => `<a class="topic" href="#">${topic}</a>`).join("");
const languagesBarHtml = LANGUAGES.map(
  ([name, pct, color]) => `<span style="width:${pct};background:${color}" title="${name} ${pct}"></span>`
).join("");
const languagesLegendHtml = LANGUAGES.map(
  ([name, pct, color]) =>
    `<li><span class="lang-dot" style="background:${color}"></span>${name} <span class="lang-pct">${pct}</span></li>`
).join("");

function extractReleaseSection(markdown, version) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const escaped = version.replace(/\./g, "\\.");
  const startRe = new RegExp(`^##\\s+\\[${escaped}\\]`);
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    if (startRe.test(lines[i])) {
      start = i + 1;
      break;
    }
  }
  if (start < 0) return "";
  let end = lines.length;
  for (let i = start; i < lines.length; i++) {
    if (/^##\s+\[/.test(lines[i])) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join("\n").trim();
}

const releaseNotesSection =
  extractReleaseSection(releaseNotesSource, RELEASE_VERSION) ||
  extractReleaseSection(changelogSource, RELEASE_VERSION);
const releaseDownloadButtons = `<p class="dl-buttons">
  <a href="${REPO_URL}/releases/latest"><img alt="Windows x64 | Download" src="https://img.shields.io/badge/Windows%20x64-Download-2F7DD1?style=for-the-badge&amp;logo=windows&amp;logoColor=white&amp;labelColor=1E407A"></a>
  <a href="${REPO_URL}/releases/latest"><img alt="Offline web | Download" src="https://img.shields.io/badge/Offline%20web-Download-8A63D2?style=for-the-badge&amp;logo=html5&amp;logoColor=white&amp;labelColor=452D7C"></a>
</p>`;
const releaseLinks = `**Full changelog**: [CHANGELOG.md](${REPO_URL}/blob/main/CHANGELOG.md) · [All releases](${REPO_URL}/releases)`;
const releaseMd = [releaseDownloadButtons, releaseNotesSection, releaseLinks].join("\n\n");

const readmeHtml = renderMarkdown(readmeMd);
const readmeZhHtml = renderMarkdown(readmeZhMd);
const releaseHtml = renderMarkdown(releaseMd);

const formatSize = (bytes) => {
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
};
const builtAssetSize = (relPath, fallback) => {
  const full = path.join(root, relPath);
  return existsSync(full) ? formatSize(statSync(full).size) : fallback;
};

const ASSETS = [
  [
    "package",
    `LyricMora-${RELEASE_VERSION}-win32-x64.zip`,
    builtAssetSize(`desktop/release/LyricMora-${RELEASE_VERSION}-win32-x64.zip`, "131 MB")
  ],
  [
    "file",
    `LyricMora-${RELEASE_VERSION}-web.zip`,
    builtAssetSize(`dist/LyricMora-${RELEASE_VERSION}-web.zip`, "412 KB")
  ],
  ["archive", "Source code (zip)", "12.4 MB"],
  ["archive", "Source code (tar.gz)", "11.8 MB"]
];

const assetsHtml = ASSETS.map(
  ([ico, name, size]) => `
    <li class="asset-row">
      <a class="asset-name" href="#">${icon(ico)}<span>${escapeHtml(name)}</span></a>
      <span class="asset-size">${escapeHtml(size)}</span>
    </li>`
).join("");

/* ---------------------------------- page ---------------------------------- */

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>GitHub page preview · ${REPO_OWNER}/${REPO_NAME}</title>
<style>
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body {
    margin: 0;
    background: #0d1117;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", "Microsoft YaHei", "PingFang SC", Helvetica, Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  a { color: inherit; text-decoration: none; }
  button { font: inherit; color: inherit; cursor: pointer; }
  .icon { width: 16px; height: 16px; flex: none; display: inline-block; vertical-align: -0.15em; }

  /* preview toolbar (not part of the GitHub mock) */
  .pv-bar {
    position: sticky; top: 0; z-index: 100;
    display: flex; align-items: center; flex-wrap: wrap; gap: 6px 16px;
    min-height: 46px; padding: 6px 16px;
    background: #16181d; border-bottom: 1px solid #2b2f38;
    color: #d8dbe2; font-size: 13px;
  }
  .pv-brand { display: flex; align-items: center; gap: 8px; font-weight: 600; white-space: nowrap; }
  .pv-mark { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 6px; background: #5b8cff; color: #07101f; }
  .pv-mark svg { width: 14px; height: 14px; }
  .pv-tabs { display: flex; align-items: center; gap: 4px; padding: 3px; border-radius: 8px; background: #0f1115; border: 1px solid #2b2f38; max-width: 100%; overflow-x: auto; }
  .pv-tab { height: 28px; padding: 0 12px; border: 0; border-radius: 6px; background: transparent; color: #9aa1ad; font-size: 12.5px; white-space: nowrap; }
  .pv-tab:hover { color: #e6e9ef; }
  .pv-tab.active { background: #2a303b; color: #fff; }
  .pv-spacer { flex: 1; }
  .pv-note { color: #868d99; font-size: 12px; white-space: nowrap; }
  .pv-theme { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border: 1px solid #353a45; border-radius: 6px; background: #1f232b; color: #d8dbe2; font-size: 12px; white-space: nowrap; }
  .pv-theme:hover { background: #2a303b; }
  body[data-pv-theme="light"] .pv-bar { background: #f6f8fa; border-bottom-color: #d1d9e0; color: #1f2328; }
  body[data-pv-theme="light"] .pv-tabs { background: #ffffff; border-color: #d1d9e0; }
  body[data-pv-theme="light"] .pv-tab { color: #59636e; }
  body[data-pv-theme="light"] .pv-tab:hover { color: #1f2328; }
  body[data-pv-theme="light"] .pv-tab.active { background: #ddf4ff; color: #0969da; }
  body[data-pv-theme="light"] .pv-note { color: #59636e; }
  body[data-pv-theme="light"] .pv-theme { background: #ffffff; border-color: #d1d9e0; color: #1f2328; }
  body[data-pv-theme="light"] .pv-theme:hover { background: #eef1f4; }
  @media (max-width: 860px) { .pv-note { display: none; } }

  /* GitHub-like theme tokens */
  .gh-root[data-theme="dark"] {
    color-scheme: dark;
    --bg: #0d1117;
    --bg-inset: #010409;
    --panel: #151b23;
    --panel-2: #161b22;
    --border: #30363d;
    --border-muted: #21262d;
    --text: #e6edf3;
    --muted: #9198a1;
    --accent: #4493f8;
    --accent-soft: rgba(56, 139, 253, 0.15);
    --btn-bg: #21262d;
    --btn-border: #3d444d;
    --btn-hover: #30363d;
    --primary: #238636;
    --primary-hover: #2ea043;
    --primary-border: rgba(240, 246, 252, 0.1);
    --code-bg: rgba(101, 108, 118, 0.2);
    --pre-bg: #151b23;
    --row-hover: #161b22;
    --green: #3fb950;
    --green-border: rgba(63, 185, 80, 0.4);
    --green-soft: rgba(63, 185, 80, 0.1);
    --orange: #fd8c73;
    --topic-bg: rgba(56, 139, 253, 0.15);
    --topic-text: #4493f8;
    --shadow: 0 0 0 1px rgba(255, 255, 255, 0.02);
    --table-stripe: #151b23;
  }
  .gh-root[data-theme="light"] {
    color-scheme: light;
    --bg: #ffffff;
    --bg-inset: #f6f8fa;
    --panel: #f6f8fa;
    --panel-2: #f6f8fa;
    --border: #d1d9e0;
    --border-muted: #d8dee4;
    --text: #1f2328;
    --muted: #59636e;
    --accent: #0969da;
    --accent-soft: rgba(9, 105, 218, 0.1);
    --btn-bg: #f6f8fa;
    --btn-border: #d1d9e0;
    --btn-hover: #eef1f4;
    --primary: #1f883d;
    --primary-hover: #1a7f37;
    --primary-border: rgba(31, 35, 40, 0.15);
    --code-bg: rgba(175, 184, 193, 0.2);
    --pre-bg: #f6f8fa;
    --row-hover: #f6f8fa;
    --green: #1a7f37;
    --green-border: rgba(31, 136, 61, 0.4);
    --green-soft: rgba(31, 136, 61, 0.08);
    --orange: #fd8c73;
    --topic-bg: #ddf4ff;
    --topic-text: #0969da;
    --shadow: 0 1px 0 rgba(31, 35, 40, 0.04);
    --table-stripe: #f6f8fa;
  }
  .gh-root { min-height: calc(100vh - 46px); background: var(--bg); color: var(--text); font-size: 14px; line-height: 1.5; }

  /* top header */
  .gh-top { display: flex; align-items: center; gap: 16px; height: 62px; padding: 0 24px; background: var(--bg-inset); border-bottom: 1px solid var(--border); }
  .gh-menu-btn { display: grid; place-items: center; width: 32px; height: 32px; border: 1px solid var(--btn-border); border-radius: 6px; background: var(--btn-bg); color: var(--text); }
  .gh-logo { display: inline-flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 600; color: var(--text); }
  .gh-logo .icon { width: 30px; height: 30px; color: var(--text); }
  .gh-search { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: min(320px, 28vw); height: 32px; padding: 0 10px; border: 1px solid var(--btn-border); border-radius: 6px; background: var(--bg); color: var(--muted); font-size: 13px; }
  .gh-search kbd { padding: 1px 6px; border: 1px solid var(--btn-border); border-radius: 4px; font-size: 11px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .gh-top-right { margin-left: auto; display: flex; align-items: center; gap: 10px; font-size: 13.5px; }
  .gh-top-right .signin:hover { color: var(--muted); }
  .gh-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 30px; padding: 0 11px; border: 1px solid var(--btn-border); border-radius: 6px; background: var(--btn-bg); color: var(--text); font-size: 12.5px; font-weight: 500; white-space: nowrap; }
  .gh-btn:hover { background: var(--btn-hover); }
  .gh-btn-primary { border-color: var(--primary-border); background: var(--primary); color: #fff; }
  .gh-btn-primary:hover { background: var(--primary-hover); }
  .gh-btn .count { display: inline-flex; min-width: 20px; justify-content: center; padding: 1px 5px; border-radius: 10px; background: var(--bg); border: 1px solid var(--border); }
  .gh-btn-primary .icon { width: 14px; height: 14px; }

  /* repository header */
  .gh-repo-head { background: var(--bg); border-bottom: 1px solid var(--border); }
  .gh-container { max-width: 1280px; margin: 0 auto; padding: 0 24px; }
  .repo-title-row { display: flex; align-items: center; gap: 10px; min-height: 64px; padding-top: 8px; }
  .repo-title { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; min-width: 0; font-size: 20px; line-height: 1.2; }
  .repo-title .icon { width: 20px; height: 20px; color: var(--muted); }
  .repo-title .owner { color: var(--accent); font-weight: 400; }
  .repo-title .slash { color: var(--muted); font-weight: 300; }
  .repo-title .name { color: var(--accent); font-weight: 600; }
  .repo-title .owner:hover, .repo-title .name:hover { text-decoration: underline; }
  .public-pill { display: inline-flex; align-items: center; height: 22px; padding: 0 8px; border: 1px solid var(--border); border-radius: 2em; color: var(--muted); font-size: 12px; font-weight: 500; }
  .repo-actions { display: flex; align-items: center; gap: 6px; margin-left: auto; }
  .repo-tabs { display: flex; align-items: center; gap: 2px; margin-top: 4px; overflow-x: auto; }
  .repo-tab { display: inline-flex; align-items: center; gap: 7px; padding: 9px 12px; border-bottom: 2px solid transparent; color: var(--text); font-size: 14px; white-space: nowrap; }
  .repo-tab .icon { color: var(--muted); }
  .repo-tab:hover { background: var(--panel); border-radius: 6px 6px 0 0; }
  .repo-tab.active { border-bottom-color: var(--orange); font-weight: 600; }
  .repo-tab.active .icon { color: var(--text); }

  /* repo content grid */
  .repo-grid { display: grid; grid-template-columns: minmax(0, 1fr) 296px; gap: 24px; padding-top: 24px; padding-bottom: 48px; }
  .file-box { border: 1px solid var(--border); border-radius: 6px; background: var(--bg); overflow: hidden; }
  .file-box-head { display: flex; align-items: center; gap: 8px; padding: 10px 16px; background: var(--panel); border-bottom: 1px solid var(--border); }
  .branch-btn { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border: 1px solid var(--btn-border); border-radius: 6px; background: var(--btn-bg); font-size: 13px; font-weight: 500; }
  .branch-btn .icon { width: 14px; height: 14px; color: var(--muted); }
  .file-box-meta { color: var(--muted); font-size: 12.5px; }
  .file-box-actions { margin-left: auto; display: flex; align-items: center; gap: 8px; }
  .file-row { display: grid; grid-template-columns: 22px minmax(110px, 0.55fr) minmax(0, 1.4fr) 112px; align-items: center; gap: 10px; min-height: 40px; padding: 6px 16px; border-top: 1px solid var(--border-muted); font-size: 13.5px; }
  .file-row:first-child { border-top: 0; }
  .file-row:hover { background: var(--row-hover); }
  .file-icon { display: inline-grid; place-items: center; color: var(--muted); }
  .file-icon.folder .icon { color: #7d8590; fill: currentColor; fill-opacity: 0.35; }
  .file-name { color: var(--text); font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .file-name:hover { color: var(--accent); text-decoration: underline; }
  .file-msg { color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
  .file-time { color: var(--muted); text-align: right; font-size: 12.5px; white-space: nowrap; }

  /* README box */
  .readme-box { margin-top: 16px; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); overflow: hidden; }
  .readme-head { display: flex; align-items: center; gap: 4px; padding: 0 16px; border-bottom: 1px solid var(--border-muted); overflow-x: auto; }
  .readme-tab { display: inline-flex; align-items: center; gap: 7px; padding: 11px 10px; border-bottom: 2px solid transparent; color: var(--text); font-size: 13.5px; font-weight: 500; white-space: nowrap; }
  .readme-tab .icon { color: var(--muted); }
  .readme-tab.active { border-bottom-color: var(--orange); font-weight: 600; }
  .readme-tab:hover { background: var(--panel); }
  .readme-head-note { margin-left: auto; color: var(--muted); font-size: 12px; padding-left: 16px; white-space: nowrap; }

  /* GitHub markdown body */
  .markdown-body { padding: 32px; color: var(--text); font-size: 16px; line-height: 1.5; word-wrap: break-word; overflow-wrap: break-word; }
  .markdown-body > :first-child { margin-top: 0 !important; }
  .markdown-body > :last-child { margin-bottom: 0 !important; }
  .markdown-body h1, .markdown-body h2, .markdown-body h3, .markdown-body h4 { margin: 24px 0 16px; font-weight: 600; line-height: 1.25; }
  .markdown-body h1 { padding-bottom: .3em; font-size: 2em; border-bottom: 1px solid var(--border-muted); }
  .markdown-body h2 { padding-bottom: .3em; font-size: 1.5em; border-bottom: 1px solid var(--border-muted); }
  .markdown-body h3 { font-size: 1.25em; }
  .markdown-body h4 { font-size: 1em; }
  .markdown-body p { margin: 0 0 16px; }
  .markdown-body a { color: var(--accent); text-decoration: none; }
  .markdown-body a:hover { text-decoration: underline; }
  .markdown-body strong { font-weight: 600; }
  .markdown-body ul, .markdown-body ol { margin: 0 0 16px; padding-left: 2em; }
  .markdown-body li { margin: .25em 0; }
  .markdown-body li > p { margin: 0; }
  .markdown-body li > ul, .markdown-body li > ol { margin-top: .25em; margin-bottom: 0; }
  .markdown-body blockquote { margin: 0 0 16px; padding: 0 1em; color: var(--muted); border-left: .25em solid var(--border); }
  .markdown-body blockquote > :first-child { margin-top: 0; }
  .markdown-body blockquote > :last-child { margin-bottom: 0; }
  .markdown-body code { padding: .2em .4em; margin: 0; font-size: 85%; border-radius: 6px; background: var(--code-bg); font-family: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace; }
  .markdown-body pre { margin: 0 0 16px; padding: 16px; overflow: auto; border-radius: 6px; background: var(--pre-bg); font-size: 85%; line-height: 1.45; }
  .markdown-body pre code { padding: 0; margin: 0; font-size: 100%; background: transparent; border-radius: 0; white-space: pre; overflow-wrap: normal; display: inline; }
  .markdown-body .language-text code, .markdown-body .language-powershell code { color: var(--text); }
  .markdown-body hr { height: .25em; margin: 24px 0; padding: 0; border: 0; background: var(--border); }
  .markdown-body img { max-width: 100%; height: auto; border-radius: 6px; box-shadow: 0 0 0 1px var(--border-muted); }
  .markdown-body img.badge { display: inline-block; width: auto; height: auto; max-width: 100%; margin: 0 2px 3px; vertical-align: middle; border-radius: 0; box-shadow: none; }
  .markdown-body > div[align="center"], .markdown-body > p[align="center"], .markdown-body > h1[align="center"] { text-align: center; }
  .markdown-body > h1[align="center"] { margin-top: 4px; padding-bottom: 0; border-bottom: 0; font-size: 2.1em; }
  .markdown-body > p[align="center"] > img[width="120"] { width: 120px; height: 120px; border-radius: 22px; box-shadow: none; }
  .markdown-body > p[align="center"] > img[width="720"] { width: min(720px, 100%); height: auto; }
  .md-table-wrap { display: block; width: max-content; max-width: 100%; overflow: auto; margin: 0 0 16px; }
  .markdown-body table { border-spacing: 0; border-collapse: collapse; width: max-content; max-width: 100%; font-size: 14px; }
  .markdown-body th, .markdown-body td { padding: 6px 13px; border: 1px solid var(--border); }
  .markdown-body th { font-weight: 600; text-align: left; }
  .markdown-body tr:nth-child(2n) { background: var(--table-stripe); }

  /* sidebar */
  .sidebar section { padding-bottom: 24px; margin-bottom: 24px; border-bottom: 1px solid var(--border-muted); }
  .sidebar section:last-child { border-bottom: 0; }
  .sidebar h2 { margin: 0 0 10px; font-size: 16px; font-weight: 600; }
  .sidebar p { margin: 0 0 12px; color: var(--text); font-size: 14px; line-height: 1.55; }
  .sidebar .muted { color: var(--muted); }
  .topics { display: flex; flex-wrap: wrap; gap: 6px; margin: 12px 0 16px; }
  .topic { display: inline-flex; align-items: center; height: 24px; padding: 0 10px; border-radius: 2em; background: var(--topic-bg); color: var(--topic-text); font-size: 12px; font-weight: 500; }
  .topic:hover { background: var(--accent); color: #fff; }
  .side-meta { display: flex; flex-direction: column; gap: 9px; margin: 0; padding: 0; list-style: none; font-size: 13.5px; color: var(--muted); }
  .side-meta li { display: flex; align-items: center; gap: 8px; }
  .side-meta a { color: var(--muted); }
  .side-meta a:hover { color: var(--accent); }
  .side-meta .icon { width: 16px; height: 16px; }
  .side-stats { display: flex; flex-direction: column; gap: 8px; margin: 0 0 16px; padding: 0; list-style: none; font-size: 13.5px; }
  .side-stats a { color: var(--muted); display: inline-flex; align-items: center; gap: 8px; }
  .side-stats a:hover { color: var(--accent); }
  .side-stats .icon { width: 16px; height: 16px; }
  .release-link { display: flex; align-items: center; gap: 8px; margin-top: 8px; font-size: 13.5px; }
  .release-link .icon { color: var(--green); }
  .release-link .tag { color: var(--text); font-weight: 600; }
  .release-link .latest { padding: 1px 7px; border: 1px solid var(--green-border); border-radius: 2em; background: var(--green-soft); color: var(--green); font-size: 11px; font-weight: 600; }
  .release-link .date { margin-left: auto; color: var(--muted); font-size: 12px; }
  .lang-bar { display: flex; height: 8px; margin: 4px 0 10px; border-radius: 4px; overflow: hidden; background: var(--border-muted); }
  .lang-bar span { display: block; height: 100%; }
  .lang-list { display: flex; flex-wrap: wrap; gap: 6px 14px; margin: 0; padding: 0; list-style: none; font-size: 12px; color: var(--text); }
  .lang-list li { display: inline-flex; align-items: center; gap: 5px; }
  .lang-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
  .lang-pct { color: var(--muted); }

  /* release view */
  .release-wrap { max-width: 1012px; margin: 0 auto; padding: 24px 24px 64px; }
  .release-crumb { margin-bottom: 14px; color: var(--muted); font-size: 13px; }
  .release-crumb a { color: var(--accent); }
  .release-crumb a:hover { text-decoration: underline; }
  .release-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 20px; padding-bottom: 16px; border-bottom: 1px solid var(--border); }
  .release-heading h1 { margin: 0; font-size: 28px; font-weight: 600; line-height: 1.25; display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
  .latest-pill { display: inline-flex; align-items: center; height: 22px; padding: 0 10px; border: 1px solid var(--green-border); border-radius: 2em; background: var(--green-soft); color: var(--green); font-size: 12px; font-weight: 600; vertical-align: middle; }
  .release-heading-actions { display: flex; align-items: center; gap: 8px; flex: none; padding-top: 4px; }
  .release-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: -6px 0 24px; color: var(--muted); font-size: 13.5px; }
  .release-meta strong { color: var(--text); font-weight: 600; }
  .release-meta a { color: var(--accent); }
  .release-meta a:hover { text-decoration: underline; }
  .avatar { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: linear-gradient(135deg, #5b8cff, #2f6bdb); color: #07101f; font-size: 11px; font-weight: 700; margin-right: 2px; }
  .release-card { border: 1px solid var(--border); border-radius: 6px; background: var(--bg); overflow: hidden; }
  .release-body { padding: 28px 32px 8px; }
  .release-body .dl-buttons { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 0 0 18px; }
  .release-body .dl-buttons a { line-height: 0; }
  .release-body .dl-buttons img { display: block; margin: 0; border-radius: 0; box-shadow: none; }
  .release-body h3 { margin: 20px 0 8px; }
  .release-body > p:last-child { margin-top: 18px; color: var(--muted); font-size: 13px; }
  .assets { border-top: 1px solid var(--border-muted); margin-top: 12px; }
  .assets-head { display: flex; align-items: center; gap: 8px; padding: 10px 24px; background: var(--panel); border-bottom: 1px solid var(--border-muted); font-size: 14px; font-weight: 600; }
  .assets-head .count { padding: 1px 8px; border-radius: 10px; background: var(--bg); border: 1px solid var(--border); color: var(--muted); font-size: 11.5px; font-weight: 500; }
  .asset-list { margin: 0; padding: 0; list-style: none; }
  .asset-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 10px 24px; border-top: 1px solid var(--border-muted); font-size: 13.5px; }
  .asset-row:first-child { border-top: 0; }
  .asset-row:hover { background: var(--row-hover); }
  .asset-name { display: inline-flex; align-items: center; gap: 8px; color: var(--accent); font-weight: 500; min-width: 0; }
  .asset-name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .asset-name .icon { color: var(--muted); width: 16px; height: 16px; }
  .asset-name:hover { text-decoration: underline; }
  .asset-size { color: var(--muted); font-size: 12px; white-space: nowrap; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .release-footnote { display: flex; align-items: center; gap: 8px; margin-top: 18px; color: var(--muted); font-size: 12.5px; }
  .release-footnote .icon { width: 15px; height: 15px; color: var(--green); }

  /* footer */
  .gh-footer { border-top: 1px solid var(--border); background: var(--bg); color: var(--muted); font-size: 12px; }
  .gh-footer-inner { max-width: 1280px; margin: 0 auto; padding: 24px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
  .gh-footer .foot-links { display: flex; flex-wrap: wrap; gap: 16px; }
  .gh-footer a:hover { color: var(--accent); }

  .gh-view[hidden] { display: none; }
  @media (max-width: 1024px) {
    .repo-grid { grid-template-columns: minmax(0, 1fr); }
    .sidebar { order: 2; }
  }
  @media (max-width: 720px) {
    .gh-search { display: none; }
    .gh-top { padding: 0 14px; }
    .gh-container { padding: 0 14px; }
    .repo-title-row { flex-wrap: wrap; }
    .repo-actions { margin-left: 0; }
    .file-row { grid-template-columns: 22px minmax(90px, 0.7fr) minmax(0, 1fr); }
    .file-time { display: none; }
    .markdown-body { padding: 20px; font-size: 15px; }
    .release-wrap { padding: 16px 14px 48px; }
    .release-body { padding: 20px 18px 8px; }
    .pv-brand span.long { display: none; }
  }
</style>
</head>
<body>
  <div class="pv-bar" role="banner">
    <div class="pv-brand">
      <span class="pv-mark" aria-hidden="true">${icon("activity")}</span>
      <span>GitHub page preview</span>
    </div>
    <div class="pv-tabs" role="tablist" aria-label="Preview pages">
      <button type="button" class="pv-tab active" id="tab-repo" role="tab" aria-selected="true" data-view="repo">Repo · README (EN)</button>
      <button type="button" class="pv-tab" id="tab-repo-zh" role="tab" aria-selected="false" data-view="repo-zh">Repo · README (中文)</button>
      <button type="button" class="pv-tab" id="tab-release" role="tab" aria-selected="false" data-view="release">Release · ${RELEASE_TAG}</button>
    </div>
    <div class="pv-spacer"></div>
    <span class="pv-note">Local mock · not pushed yet</span>
    <button type="button" class="pv-theme" id="theme-toggle" aria-label="Toggle light or dark theme">
      ${icon("moon")}<span id="theme-label">Dark</span>
    </button>
  </div>

  <div class="gh-root" id="gh-root" data-theme="dark">
    <header class="gh-top">
      <button type="button" class="gh-menu-btn" aria-label="Open navigation menu">${icon("menu")}</button>
      <a class="gh-logo" href="${REPO_URL}" target="_blank" rel="noopener noreferrer">${icon("logo")}<span>GitHub</span></a>
      <div class="gh-search" role="search">
        <span>Search or jump to…</span>
        <kbd>/</kbd>
      </div>
      <div class="gh-top-right">
        <a class="signin" href="#">Sign in</a>
        <a class="gh-btn" href="#">Sign up</a>
      </div>
    </header>

    <div class="gh-repo-head">
      <div class="gh-container">
        <div class="repo-title-row">
          <div class="repo-title">
            ${icon("repo")}
            <a class="owner" href="${REPO_URL}" target="_blank" rel="noopener noreferrer">${REPO_OWNER}</a>
            <span class="slash">/</span>
            <a class="name" href="${REPO_URL}" target="_blank" rel="noopener noreferrer">${REPO_NAME}</a>
            <span class="public-pill">Public</span>
          </div>
          <div class="repo-actions">
            <a class="gh-btn" href="#">${icon("eye")}<span>Watch</span><span class="count">0</span></a>
            <a class="gh-btn" href="#">${icon("fork")}<span>Fork</span><span class="count">0</span></a>
            <a class="gh-btn" href="#">${icon("star")}<span>Star</span><span class="count">0</span></a>
          </div>
        </div>
        <nav class="repo-tabs" aria-label="Repository navigation">
          <a class="repo-tab active" href="#">${icon("code")}Code</a>
          <a class="repo-tab" href="#">${icon("issue")}Issues</a>
          <a class="repo-tab" href="#">${icon("pr")}Pull requests</a>
          <a class="repo-tab" href="#">${icon("play")}Actions</a>
          <a class="repo-tab" href="#">${icon("table")}Projects</a>
          <a class="repo-tab" href="#">${icon("book")}Wiki</a>
          <a class="repo-tab" href="#">${icon("shield")}Security</a>
          <a class="repo-tab" href="#">${icon("graph")}Insights</a>
        </nav>
      </div>
    </div>

    <div class="gh-view" id="view-repo">
      <div class="gh-container repo-grid">
        <main>
          <div class="file-box">
            <div class="file-box-head">
              <span class="branch-btn">${icon("fork")}main${icon("menu")}</span>
              <span class="file-box-meta">1 Branch · 1 Tag</span>
              <div class="file-box-actions">
                <a class="gh-btn" href="#">${icon("history")}Go to file</a>
                <a class="gh-btn gh-btn-primary" href="#">${icon("codeBtn")}Code</a>
              </div>
            </div>
            <div class="file-list">${fileRowsHtml}
            </div>
          </div>

          <div class="readme-box">
            <div class="readme-head">
              <a class="readme-tab active" href="#" data-view="repo">${icon("book")}README.md</a>
              <a class="readme-tab" href="#" data-view="repo-zh">${icon("book")}README.zh-CN.md</a>
              <a class="readme-tab" href="#">${icon("scale")}AGPL-3.0 license</a>
              <a class="readme-tab" href="#">${icon("heart")}Contributing</a>
              <span class="readme-head-note" id="readme-head-note">main · README.md</span>
            </div>
            <article class="markdown-body readme-body" id="readme-en">${readmeHtml}</article>
            <article class="markdown-body readme-body" id="readme-zh" hidden>${readmeZhHtml}</article>
          </div>
        </main>

        <aside class="sidebar">
          <section>
            <h2>About</h2>
            <p>Local-first per-word lyric editor: continuous timeline, three-line preview, local high-accuracy alignment and multi-format import/export.</p>
            <p class="muted">LyricMora · offline desktop and browser app</p>
            <div class="topics">${topicsHtml}</div>
            <ul class="side-meta">
              <li>${icon("book")}<a href="#">Readme</a></li>
              <li>${icon("scale")}<a href="#">AGPL-3.0 license</a></li>
              <li>${icon("heart")}<a href="#">Code of conduct</a></li>
              <li>${icon("users")}<a href="#">Contributing</a></li>
              <li>${icon("activity")}<a href="#">Activity</a></li>
            </ul>
          </section>
          <section>
            <ul class="side-stats">
              <li><a href="#">${icon("star")}0 stars</a></li>
              <li><a href="#">${icon("eye")}0 watching</a></li>
              <li><a href="#">${icon("fork")}0 forks</a></li>
            </ul>
            <h2>Releases <span class="muted" style="font-size:12px;font-weight:400">1</span></h2>
            <a class="release-link" href="#" data-view="release">${icon("tag")}<span class="tag">${RELEASE_TAG}</span><span class="latest">Latest</span><span class="date">2 minutes ago</span></a>
          </section>
          <section>
            <h2>Packages <span class="muted" style="font-size:12px;font-weight:400">0</span></h2>
            <p class="muted" style="font-size:13px">No packages published</p>
          </section>
          <section>
            <h2>Contributors <span class="muted" style="font-size:12px;font-weight:400">1</span></h2>
            <p style="font-size:13px;margin-bottom:0">${REPO_OWNER} · LyricMora contributors</p>
          </section>
          <section>
            <h2>Languages</h2>
            <div class="lang-bar">${languagesBarHtml}</div>
            <ul class="lang-list">${languagesLegendHtml}</ul>
          </section>
        </aside>
      </div>
    </div>

    <div class="gh-view" id="view-release" hidden>
      <div class="release-wrap">
        <div class="release-crumb"><a href="#" data-view="repo">${REPO_OWNER} / ${REPO_NAME}</a> · Releases · ${RELEASE_TAG}</div>
        <div class="release-heading">
          <h1>${RELEASE_TAG} <span class="latest-pill">Latest</span></h1>
          <div class="release-heading-actions">
            <a class="gh-btn" href="#">${icon("tag")}Tags</a>
            <a class="gh-btn" href="#">${icon("graph")}Compare</a>
          </div>
        </div>
        <div class="release-meta">
          <span class="avatar" aria-hidden="true">LM</span>
          <strong>${REPO_OWNER}</strong> released this Dec 26, 2026
          <span aria-hidden="true">·</span>
          <a href="#">1 commit</a> to main
        </div>
        <article class="release-card">
          <div class="markdown-body release-body">${releaseHtml}</div>
          <div class="assets">
            <div class="assets-head">${icon("package")}Assets <span class="count">${ASSETS.length}</span></div>
            <ul class="asset-list">${assetsHtml}
            </ul>
          </div>
        </article>
        <div class="release-footnote">${icon("check")}Release format: docs/RELEASE.md · notes from RELEASE_NOTES.md · rebuilt by npm run mock:github</div>
      </div>
    </div>

    <footer class="gh-footer">
      <div class="gh-footer-inner">
        <span>© 2026 GitHub, Inc. · local layout mock, not an official GitHub page</span>
        <span class="foot-links">
          <a href="#">Terms</a><a href="#">Privacy</a><a href="#">Security</a><a href="#">Status</a><a href="#">Docs</a><a href="#">Contact</a>
        </span>
      </div>
    </footer>
  </div>

  <script>
    (function () {
      var root = document.getElementById("gh-root");
      var tabs = Array.prototype.slice.call(document.querySelectorAll(".pv-tab"));
      var views = {
        repo: document.getElementById("view-repo"),
        release: document.getElementById("view-release")
      };
      var readmeEn = document.getElementById("readme-en");
      var readmeZh = document.getElementById("readme-zh");
      var readmeNote = document.getElementById("readme-head-note");
      var readmeTabs = Array.prototype.slice.call(document.querySelectorAll(".readme-tab[data-view]"));
      function setView(name) {
        if (name !== "repo" && name !== "repo-zh" && name !== "release") name = "repo";
        var viewKey = name === "release" ? "release" : "repo";
        Object.keys(views).forEach(function (key) {
          views[key].hidden = key !== viewKey;
        });
        readmeEn.hidden = name === "repo-zh";
        readmeZh.hidden = name !== "repo-zh";
        readmeNote.textContent = name === "repo-zh" ? "main · README.zh-CN.md" : "main · README.md";
        readmeTabs.forEach(function (tab) {
          tab.classList.toggle("active", tab.getAttribute("data-view") === name);
        });
        tabs.forEach(function (tab) {
          var active = tab.getAttribute("data-view") === name;
          tab.classList.toggle("active", active);
          tab.setAttribute("aria-selected", active ? "true" : "false");
        });
        window.scrollTo({ top: 0 });
      }
      document.addEventListener("click", function (event) {
        var trigger = event.target.closest("[data-view]");
        if (!trigger) return;
        event.preventDefault();
        setView(trigger.getAttribute("data-view"));
      });
      var toggle = document.getElementById("theme-toggle");
      var label = document.getElementById("theme-label");
      var mediaLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)");
      var userPickedTheme = false;
      function applyTheme(theme) {
        root.setAttribute("data-theme", theme);
        document.body.setAttribute("data-pv-theme", theme);
        document.body.style.background = theme === "light" ? "#ffffff" : "#0d1117";
        label.textContent = theme === "light" ? "Light" : "Dark";
      }
      applyTheme(mediaLight && mediaLight.matches ? "light" : "dark");
      toggle.addEventListener("click", function () {
        userPickedTheme = true;
        applyTheme(root.getAttribute("data-theme") === "light" ? "dark" : "light");
      });
      if (mediaLight) {
        var onSchemeChange = function (event) {
          if (!userPickedTheme) applyTheme(event.matches ? "light" : "dark");
        };
        if (mediaLight.addEventListener) mediaLight.addEventListener("change", onSchemeChange);
        else if (mediaLight.addListener) mediaLight.addListener(onSchemeChange);
      }
      if (location.hash === "#release") setView("release");
      if (location.hash === "#zh") setView("repo-zh");
      window.addEventListener("hashchange", function () {
        setView(location.hash === "#release" ? "release" : location.hash === "#zh" ? "repo-zh" : "repo");
      });
    })();
  </script>
</body>
</html>
`;

mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(outDir, "index.html"), html, "utf8");
console.log("GitHub preview written:", path.join(outDir, "index.html"), html.length, "bytes");
