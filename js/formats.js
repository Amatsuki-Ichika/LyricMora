/* =========================================================
   LyricMora · Lyric Format Engine
   Unified internal model:
     line = { part: string, words: [{ text, start, end }] }
     time = seconds (float)
   ========================================================= */
(function () {
  "use strict";

  function tr(key, vars) {
    var i18n = window.LyricMoraI18n;
    return i18n && typeof i18n.t === "function" ? i18n.t(key, vars) : key;
  }

  var CJK_RE = /[぀-ヿ㐀-䶿一-鿿豈-﫿가-힯]/;
  var PUNCT_ONLY_RE = /^[\s\p{P}\p{S}]+$/u;

  /* ---------------- Time helpers ---------------- */

  function timeToSec(value) {
    if (typeof value === "number" && isFinite(value)) return value;
    if (value === null || value === undefined) return NaN;
    var s = String(value).trim();
    if (!s) return NaN;
    s = s.replace(",", ".");
    if (/^-?\d+(\.\d+)?s$/i.test(s)) return parseFloat(s);
    var parts = s.split(":");
    if (parts.length === 4) {
      // TTML frame time hh:mm:ss:ff (approximated at 25fps)
      return num(parts[0]) * 3600 + num(parts[1]) * 60 + num(parts[2]) + num(parts[3]) / 25;
    }
    if (parts.length === 3) {
      return num(parts[0]) * 3600 + num(parts[1]) * 60 + num(parts[2]);
    }
    if (parts.length === 2) {
      return num(parts[0]) * 60 + num(parts[1]);
    }
    var f = parseFloat(s);
    return isFinite(f) ? f : NaN;
  }

  function num(v) {
    var n = parseFloat(v);
    return isFinite(n) ? n : 0;
  }

  function pad2(n) {
    n = Math.floor(Math.abs(n));
    return n < 10 ? "0" + n : String(n);
  }

  function pad3(n) {
    n = Math.floor(Math.abs(n));
    if (n < 10) return "00" + n;
    if (n < 100) return "0" + n;
    return String(n);
  }

  function fmtLrc(sec) {
    sec = Math.max(0, sec);
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    var cs = Math.floor((sec - Math.floor(sec)) * 100);
    return pad2(m) + ":" + pad2(s) + "." + pad2(cs);
  }

  function fmtSrt(sec) {
    sec = Math.max(0, sec);
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = Math.floor(sec % 60);
    var ms = Math.round((sec - Math.floor(sec)) * 1000);
    if (ms === 1000) { s += 1; ms = 0; }
    return pad2(h) + ":" + pad2(m) + ":" + pad2(s) + "," + pad3(ms);
  }

  function fmtVtt(sec) {
    return fmtSrt(sec).replace(",", ".");
  }

  function fmtTtml(sec) {
    return fmtVtt(Math.max(0, sec));
  }

  /* ---------------- Tokenization and joining ---------------- */

  var segmenter = null;
  try {
    if (typeof Intl !== "undefined" && Intl.Segmenter) {
      segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
    }
  } catch (e) { segmenter = null; }

  function tokenize(text) {
    text = String(text == null ? "" : text).replace(/\s+/g, " ").trim();
    if (!text) return [];
    var raw = [];
    if (segmenter) {
      try {
        var it = segmenter.segment(text);
        var arr = [];
        for (var item of it) {
          var seg = String(item.segment || "").trim();
          if (!seg) continue;
          // Single punctuation in CJK text becomes its own segment and is merged below
          arr.push(seg);
        }
        raw = arr;
      } catch (e) {
        raw = fallbackSplit(text);
      }
    } else {
      raw = fallbackSplit(text);
    }
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var tok = raw[i].trim();
      if (!tok) continue;
      if (PUNCT_ONLY_RE.test(tok)) {
        if (out.length && !/\s$/.test(out[out.length - 1])) out[out.length - 1] += tok;
        continue;
      }
      out.push(tok);
    }
    if (!out.length) out = fallbackSplit(text);
    return out;
  }

  function fallbackSplit(text) {
    if (/\s/.test(text)) return text.split(/\s+/).filter(Boolean);
    var chars = Array.from(text);
    if (chars.some(function (c) { return CJK_RE.test(c); })) return chars;
    return [text];
  }

  function isCjk(ch) {
    return !!ch && CJK_RE.test(ch);
  }

  function joinWords(words) {
    var out = "";
    for (var i = 0; i < words.length; i++) {
      var t = String(words[i].text || "").trim();
      if (!t) continue;
      if (!out) { out = t; continue; }
      var prev = out.slice(-1);
      var first = t[0];
      var attach = /^[\p{P}\p{S}]/u.test(first) || /^[\p{P}\p{S}]$/u.test(prev);
      // CJK and punctuation join directly; Latin words get spaces between them
      if (isCjk(first) || isCjk(prev) || attach) out += t;
      else out += " " + t;
    }
    return out;
  }

  function distribute(tokens, start, end) {
    var list = [];
    if (!tokens.length) return list;
    start = Math.max(0, num(start));
    if (!(end > start)) end = start + Math.max(0.6, tokens.length * 0.3);
    var span = end - start;
    for (var i = 0; i < tokens.length; i++) {
      list.push({
        text: tokens[i],
        start: round3(start + (span * i) / tokens.length),
        end: round3(start + (span * (i + 1)) / tokens.length)
      });
    }
    return list;
  }

  function round3(n) {
    return Math.round(n * 1000) / 1000;
  }

  function finalizeWords(words, lineStart, lineEnd) {
    var list = [];
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (!w || !String(w.text || "").trim()) continue;
      var st = Number(w.start);
      if (!isFinite(st)) st = lineStart;
      var en = Number(w.end);
      var item = { text: String(w.text).trim(), start: Math.max(0, st), end: isFinite(en) ? en : 0 };
      if (w.locked) item.locked = true;
      if (w.manual) item.manual = true;
      var c = Number(w.conf != null ? w.conf : w.confidence);
      if (isFinite(c)) item.conf = Math.max(0, Math.min(1, c));
      list.push(item);
    }
    list.sort(function (a, b) { return a.start - b.start; });
    for (var j = 0; j < list.length; j++) {
      var cur = list[j];
      var next = list[j + 1];
      if (!(cur.end > cur.start + 0.005)) {
        cur.end = next ? next.start : Math.max(cur.start + 0.35, Number(lineEnd) || cur.start + 0.8);
      }
      if (cur.end <= cur.start) cur.end = cur.start + 0.12;
    }
    return list;
  }

  function ensureLineWindow(words, fallbackStart, fallbackEnd) {
    if (!words.length) return { start: fallbackStart, end: fallbackEnd };
    var start = words[0].start;
    var end = words[words.length - 1].end;
    if (!(end > start)) end = start + 0.5;
    return { start: Math.max(0, start), end: end };
  }

  /* ---------------- LRC / ELRC ---------------- */

  function isTimeTag(inner) {
    return /^\d{1,3}:\d{2}(?:[.:]\d{1,3})?$/.test(String(inner).trim());
  }

  function cleanInlineText(text) {
    return String(text)
      .replace(/<[^>]*>/g, "")
      .replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g, "")
      .replace(/\[?(?:v\d+|bg|ch):/gi, "")
      .replace(/[\[\]]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function parseWordTagged(text, lineStart) {
    var re = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;
    var matches = [];
    var m;
    while ((m = re.exec(text))) {
      matches.push({ index: m.index, length: m[0].length, time: m[1] * 60 + num(m[2]) + subSec(m[3]) });
    }
    if (!matches.length) return null;
    var words = [];

    // Text before the first timestamp: belongs to the first word, starting at line time
    var leadingClean = cleanInlineText(text.slice(0, matches[0].index));
    if (leadingClean) {
      var leadStart = lineStart != null ? lineStart : Math.max(0, matches[0].time - 0.3);
      var leadEnd = matches[0].time;
      if (!(leadEnd > leadStart + 0.005)) leadEnd = leadStart + 0.05;
      words.push({ text: leadingClean, start: leadStart, end: leadEnd });
    }

    for (var i = 0; i < matches.length; i++) {
      var start = matches[i].time;
      var endIdx = i < matches.length - 1 ? matches[i + 1].index : text.length;
      var segment = text.slice(matches[i].index + matches[i].length, endIdx);
      var clean = cleanInlineText(segment);
      if (!clean) {
        // Closing timestamp: close the previous word
        if (words.length && !(words[words.length - 1].end > words[words.length - 1].start)) {
          words[words.length - 1].end = start;
        }
        continue;
      }
      words.push({ text: clean, start: start, end: 0 });
    }
    return words;
  }

  function subSec(raw) {
    if (raw === undefined) return 0;
    var s = String(raw);
    if (s.length === 1) return parseInt(s, 10) / 10;
    if (s.length === 2) return parseInt(s, 10) / 100;
    return parseInt(s, 10) / 1000;
  }

  function parseLRC(content, opts) {
    opts = opts || {};
    var rawLines = String(content).replace(/\r\n?/g, "\n").split("\n");
    var entries = [];
    var currentPart = "";
    var title = "";
    var artist = "";
    var offset = 0;

    for (var li = 0; li < rawLines.length; li++) {
      var line = rawLines[li].trim();
      if (!line) continue;

      var meta = line.match(/^\[(ti|ar|al|by|offset|length|au|re|ve):\s*([^\]]*)\]\s*$/i);
      if (meta) {
        var key = meta[1].toLowerCase();
        var val = meta[2].trim();
        if (key === "ti") title = val;
        else if (key === "ar") artist = val;
        else if (key === "offset") offset = num(val) / 1000;
        continue;
      }

      var partOnly = line.match(/^\[([^\]]+)\]\s*$/);
      if (partOnly && !isTimeTag(partOnly[1])) {
        var pv = partOnly[1].trim();
        if (!/^(v\d+|bg|ch)$/i.test(pv)) currentPart = pv;
        continue;
      }

      var times = [];
      var rest = line;
      var mt;
      while ((mt = rest.match(/^\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]\s*/))) {
        times.push(mt[1] * 60 + num(mt[2]) + subSec(mt[3]));
        rest = rest.slice(mt[0].length);
      }
      if (!times.length) {
        var firstTag = rest.match(/^<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>\s*/);
        if (firstTag) {
          times.push(firstTag[1] * 60 + num(firstTag[2]) + subSec(firstTag[3]));
          rest = rest.slice(firstTag[0].length);
        } else {
          continue;
        }
      }

      var part = currentPart;
      var innerPart = rest.match(/^\[([^\]]+)\]\s*(.*)$/);
      if (innerPart && !isTimeTag(innerPart[1])) {
        var ipv = innerPart[1].trim();
        if (!/^(v\d+|bg|ch)$/i.test(ipv)) { part = ipv; rest = innerPart[2]; }
        else { rest = innerPart[2]; }
      }

      var clean = cleanInlineText(rest);
      for (var t = 0; t < times.length; t++) {
        var tagged = parseWordTagged(rest, times[t]);
        entries.push({
          start: Math.max(0, times[t] + offset),
          part: part,
          clean: clean,
          tagged: tagged ? tagged.map(function (w) {
            return { text: w.text, start: w.start + offset, end: w.end > 0 ? w.end + offset : 0 };
          }) : null
        });
      }
    }

    entries.sort(function (a, b) { return a.start - b.start; });

    var fallbackTail = opts.duration && opts.duration > 0 ? opts.duration : null;
    var lines = [];
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      var next = entries[i + 1];
      var lineEnd;
      if (next) lineEnd = next.start;
      else lineEnd = fallbackTail ? Math.max(e.start + 1, fallbackTail) : e.start + 4;
      if (!(lineEnd > e.start + 0.05)) lineEnd = e.start + Math.max(0.3, (lineEnd || 0) - e.start);

      var words;
      if (e.tagged && e.tagged.length) {
        words = finalizeWords(e.tagged, e.start, lineEnd);
        if (words.length) {
          var last = words[words.length - 1];
          if (last.start >= lineEnd) lineEnd = last.start + Math.max(0.3, last.end - last.start);
          if (last.end > lineEnd) lineEnd = last.end;
        }
      } else {
        words = distribute(tokenize(e.clean), e.start, lineEnd);
      }
      lines.push({ part: e.part || "", words: words });
    }

    return { title: title, artist: artist, lines: lines };
  }

  /* ---------------- SRT / VTT ---------------- */

  function parseSRT(content) {
    var text = String(content).replace(/\r\n?/g, "\n").trim();
    var blocks = text.split(/\n{2,}/);
    var lines = [];
    for (var i = 0; i < blocks.length; i++) {
      var rows = blocks[i].split("\n");
      var idx = 0;
      if (/^\d+$/.test((rows[0] || "").trim())) idx = 1;
      var timing = (rows[idx] || "").trim();
      var m = timing.match(/^(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})/);
      if (!m) {
        m = timing.match(/^(\d{1,2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}[,.]\d{1,3})/);
      }
      if (!m) continue;
      var start = timeToSec(m[1]);
      var end = timeToSec(m[2]);
      var body = rows.slice(idx + 1).join(" ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
      if (!body) continue;
      lines.push({ part: "", words: distribute(tokenize(body), start, end > start ? end : start + 1.2) });
    }
    return { title: "", artist: "", lines: lines };
  }

  function parseVTT(content) {
    var text = String(content).replace(/\r\n?/g, "\n");
    var blocks = text.split(/\n{2,}/);
    var lines = [];
    for (var i = 0; i < blocks.length; i++) {
      var block = blocks[i].trim();
      if (!block || /^WEBVTT/.test(block) || /^NOTE\b/.test(block) || /^STYLE\b/.test(block) || /^REGION\b/.test(block)) continue;
      var rows = block.split("\n");
      var ti = -1;
      for (var r = 0; r < rows.length; r++) {
        if (rows[r].indexOf("-->") !== -1) { ti = r; break; }
      }
      if (ti === -1) continue;
      var timing = rows[ti];
      var m = timing.match(/(\d{1,2}:)?\d{2}:\d{2}\.\d{3}\s*-->\s*(\d{1,2}:)?\d{2}:\d{2}\.\d{3}/);
      if (!m) continue;
      var arrow = timing.split("-->");
      var start = timeToSec(arrow[0].trim().split(/\s+/)[0]);
      var end = timeToSec(arrow[1].trim().split(/\s+/)[0]);
      var body = rows.slice(ti + 1).join(" ").trim();
      if (!body) continue;
      var words;
      var tagged = parseWordTagged(body);
      if (tagged && tagged.length) {
        words = finalizeWords(tagged, start, end);
      } else {
        var clean = body.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
        words = distribute(tokenize(clean), start, end > start ? end : start + 1.2);
      }
      if (words.length) lines.push({ part: "", words: words });
    }
    return { title: "", artist: "", lines: lines };
  }

  /* ---------------- TTML ---------------- */

  function localName(el) {
    return String((el && (el.localName || el.tagName)) || "").toLowerCase();
  }

  function attrAny(el, names) {
    if (!el || !el.attributes) return "";
    for (var i = 0; i < el.attributes.length; i++) {
      var a = el.attributes[i];
      var n = String(a.name || "").toLowerCase();
      var ln = String(a.localName || "").toLowerCase();
      for (var j = 0; j < names.length; j++) {
        var target = names[j].toLowerCase();
        if (n === target || ln === target || n.endsWith(":" + target)) return a.value;
      }
    }
    return "";
  }

  function readTiming(el) {
    if (!el || el.nodeType !== 1) return null;
    var begin = attrAny(el, ["begin"]);
    var end = attrAny(el, ["end"]);
    var dur = attrAny(el, ["dur"]);
    if (!begin && !end && !dur) return null;
    var start = begin ? timeToSec(begin) : null;
    var stop = end ? timeToSec(end) : null;
    if (stop == null && dur) {
      var d = timeToSec(dur);
      if (isFinite(d) && start != null) stop = start + d;
    }
    if (start != null && !isFinite(start)) start = null;
    if (stop != null && !isFinite(stop)) stop = null;
    return { start: start, end: stop };
  }

  function roleIsBackground(el) {
    var role = attrAny(el, ["role"]);
    return /(^|[^a-z])x?-?bg|background/i.test(role);
  }

  function collectTtmlTokens(node, inheritedRole, inheritedTiming, out) {
    if (!node) return;
    if (node.nodeType === 3) {
      var t = String(node.nodeValue || "");
      if (!t.trim()) return;
      var toks = tokenize(t);
      for (var i = 0; i < toks.length; i++) {
        out.push({ text: toks[i], start: null, end: null, bg: inheritedRole, span: inheritedTiming || null });
      }
      return;
    }
    if (node.nodeType !== 1) return;
    var tag = localName(node);
    if (tag === "br") return;

    var role = inheritedRole || roleIsBackground(node);
    var ownTiming = readTiming(node);
    var timing = ownTiming || inheritedTiming || null;

    if (ownTiming && !hasTimedDescendant(node)) {
      var toks2 = [];
      collectTextOnly(node, toks2);
      for (var k = 0; k < toks2.length; k++) {
        out.push({ text: toks2[k], start: null, end: null, bg: role, span: ownTiming });
      }
      return;
    }

    for (var c = node.firstChild; c; c = c.nextSibling) {
      collectTtmlTokens(c, role, timing, out);
    }
  }

  function hasTimedDescendant(node) {
    for (var i = 0; i < node.childNodes.length; i++) {
      var c = node.childNodes[i];
      if (c.nodeType === 1) {
        if (readTiming(c) || hasTimedDescendant(c)) return true;
      }
    }
    return false;
  }

  function collectTextOnly(node, out) {
    if (!node) return;
    if (node.nodeType === 3) {
      var toks = tokenize(node.nodeValue || "");
      for (var i = 0; i < toks.length; i++) out.push(toks[i]);
      return;
    }
    if (node.nodeType !== 1) return;
    if (localName(node) === "br") return;
    for (var c = node.firstChild; c; c = c.nextSibling) collectTextOnly(c, out);
  }

  function findSongPart(el) {
    var cur = el;
    while (cur && cur.nodeType === 1) {
      var v = attrAny(cur, ["song-part", "songpart", "song_part"]);
      if (v) return String(v).trim();
      cur = cur.parentNode;
    }
    return "";
  }

  function parseTTML(content) {
    var doc;
    try {
      doc = new DOMParser().parseFromString(String(content), "text/xml");
    } catch (e) {
      throw new Error(tr("Failed to parse XML/TTML"));
    }
    if (!doc || !doc.documentElement || doc.getElementsByTagName("parsererror").length) {
      throw new Error(tr("Malformed XML structure — check the TTML file"));
    }

    var title = "";
    var titleEls = doc.getElementsByTagName("*");
    for (var ti = 0; ti < titleEls.length; ti++) {
      if (localName(titleEls[ti]) === "title" && titleEls[ti].textContent.trim()) {
        title = titleEls[ti].textContent.trim();
        break;
      }
    }

    var ps = doc.getElementsByTagName("p");
    var lines = [];
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      var pTiming = readTiming(p) || {};
      var tokens = [];
      for (var c = p.firstChild; c; c = c.nextSibling) {
        collectTtmlTokens(c, roleIsBackground(p), null, tokens);
      }
      if (!tokens.length) continue;

      // Determine the section window
      var timedStarts = tokens.map(function (t) { return t.span && t.span.start; }).filter(function (v) { return v != null; });
      var timedEnds = tokens.map(function (t) { return t.span && t.span.end; }).filter(function (v) { return v != null; });
      var pStart = pTiming.start != null ? pTiming.start : (timedStarts.length ? Math.min.apply(null, timedStarts) : 0);
      var pEnd = pTiming.end != null ? pTiming.end : (timedEnds.length ? Math.max.apply(null, timedEnds) : null);
      if (pEnd == null || !(pEnd > pStart)) pEnd = pStart + Math.max(1.2, tokens.length * 0.35);

      // Distribute segments without timing information
      fillTtmlTokenTimes(tokens, pStart, pEnd);

      var words = [];
      for (var k = 0; k < tokens.length; k++) {
        var tok = tokens[k];
        if (!tok.text) continue;
        var wStart = tok.start != null ? tok.start : pStart;
        var wEnd = tok.end != null ? tok.end : wStart + 0.2;
        if (wEnd <= wStart) wEnd = wStart + 0.12;
        words.push({ text: tok.text, start: Math.max(0, wStart), end: Math.max(wStart + 0.05, wEnd) });
      }
      words = finalizeWords(words, pStart, pEnd);
      if (!words.length) continue;
      var lb = ensureLineWindow(words, pStart, pEnd);
      lines.push({ part: findSongPart(p), words: words, start: lb.start, end: lb.end });
    }

    return { title: title, artist: "", lines: lines };
  }

  function fillTtmlTokenTimes(tokens, pStart, pEnd) {
    var i = 0;
    while (i < tokens.length) {
      if (tokens[i].span) {
        // Evenly divide within the same time window
        var j = i;
        while (j < tokens.length && tokens[j].span === tokens[i].span) j++;
        var span = tokens[i].span;
        var s0 = span.start != null ? span.start : pStart;
        var e0 = span.end != null ? span.end : pEnd;
        if (!(e0 > s0)) e0 = s0 + 0.4;
        var n = j - i;
        for (var q = i; q < j; q++) {
          tokens[q].start = s0 + ((e0 - s0) * (q - i)) / n;
          tokens[q].end = s0 + ((e0 - s0) * (q - i + 1)) / n;
        }
        i = j;
        continue;
      }
      i++;
    }

    // Remaining tokens with no timing: interpolate between known neighbors
    var idx = 0;
    while (idx < tokens.length) {
      if (tokens[idx].start != null) { idx++; continue; }
      var a = idx;
      while (a < tokens.length && tokens[a].start == null) a++;
      var prevEnd = idx > 0 ? tokens[idx - 1].end : null;
      var nextStart = a < tokens.length ? tokens[a].start : null;
      var from = prevEnd != null ? prevEnd : pStart;
      var to = nextStart != null ? nextStart : pEnd;
      if (!(to > from)) to = from + 0.4;
      var count = a - idx;
      for (var r = idx; r < a; r++) {
        tokens[r].start = from + ((to - from) * (r - idx)) / count;
        tokens[r].end = from + ((to - from) * (r - idx + 1)) / count;
      }
      idx = a;
    }
  }

  /* ---------------- JSON ---------------- */

  function pickTime(obj, base) {
    if (!obj) return NaN;
    var msKey = base + "Ms";
    if (obj[msKey] != null) return num(obj[msKey]) / 1000;
    var timeKey = base + "Time";
    if (obj[timeKey] != null) return timeToSec(obj[timeKey]);
    if (obj[base] != null) {
      if (typeof obj[base] === "string") return timeToSec(obj[base]);
      return num(obj[base]);
    }
    return NaN;
  }

  function parseJSONLines(content) {
    var data;
    try {
      data = JSON.parse(String(content));
    } catch (e) {
      throw new Error(tr("Malformed JSON"));
    }
    var title = "";
    var artist = "";
    var rawLines = null;

    if (Array.isArray(data)) {
      rawLines = data;
    } else if (data && typeof data === "object") {
      title = data.title || data.songTitle || data.name || "";
      artist = data.artist || data.artistName || data.singer || "";
      if (Array.isArray(data.lines)) rawLines = data.lines;
      else if (Array.isArray(data.lyrics)) rawLines = data.lyrics;
      else if (Array.isArray(data.cues)) rawLines = data.cues;
      else if (Array.isArray(data.sections)) {
        rawLines = [];
        data.sections.forEach(function (sec) {
          var arr = sec.lines || sec.cues || sec.lyrics || [];
          arr.forEach(function (l) {
            rawLines.push(Object.assign({}, l, { part: l.part || sec.part || sec.name || sec.type || "" }));
          });
        });
      }
    }
    if (!rawLines) throw new Error(tr("No lyric lines found in JSON (lines / cues)"));

    var lines = [];
    rawLines.forEach(function (raw) {
      if (!raw || typeof raw !== "object") return;
      var part = raw.part || raw.songPart || raw.section || "";
      var lineText = raw.text != null ? String(raw.text) : (raw.value != null ? String(raw.value) : "");
      var rawWords = raw.words || raw.syllables || raw.tokens;
      var words = [];
      var start = pickTime(raw, "start");
      var end = pickTime(raw, "end");
      if (!isFinite(start)) start = NaN;
      if (!isFinite(end)) end = NaN;

      if (Array.isArray(rawWords) && rawWords.length) {
        rawWords.forEach(function (rw) {
          if (!rw || typeof rw !== "object") return;
          var text = String(rw.text != null ? rw.text : (rw.value != null ? rw.value : (rw.word != null ? rw.word : ""))).trim();
          if (!text) return;
          var ws = pickTime(rw, "start");
          var we = pickTime(rw, "end");
          if (!isFinite(ws)) ws = NaN;
          if (!isFinite(we)) we = NaN;
          var wordItem = { text: text, start: ws, end: we };
          if (rw.locked === true) wordItem.locked = true;
          if (rw.manual === true) wordItem.manual = true;
          var wc = Number(rw.conf != null ? rw.conf : rw.confidence);
          if (isFinite(wc)) wordItem.conf = Math.max(0, Math.min(1, wc));
          words.push(wordItem);
        });
      }

      if (words.length) {
        var knownStarts = words.map(function (w) { return w.start; }).filter(isFinite);
        if (!isFinite(start) && knownStarts.length) start = Math.min.apply(null, knownStarts);
        if (!isFinite(end)) {
          var knownEnds = words.map(function (w) { return w.end; }).filter(isFinite);
          end = knownEnds.length ? Math.max.apply(null, knownEnds) : NaN;
        }
        if (!isFinite(start)) start = 0;
        if (!isFinite(end) || end <= start) end = start + Math.max(1, words.length * 0.35);

        // Interpolate words with missing timing
        var prev = start;
        words.forEach(function (w, i) {
          if (!isFinite(w.start)) w.start = prev;
          var nextKnown = null;
          for (var j = i + 1; j < words.length; j++) {
            if (isFinite(words[j].start)) { nextKnown = words[j].start; break; }
          }
          if (!isFinite(w.end)) w.end = nextKnown != null ? nextKnown : end;
          prev = w.end;
        });
        words = finalizeWords(words, start, end);
      } else if (lineText.trim()) {
        if (!isFinite(start)) start = 0;
        if (!isFinite(end) || end <= start) end = start + Math.max(1.2, tokenize(lineText).length * 0.35);
        words = distribute(tokenize(lineText), start, end);
      }
      if (!words.length) return;
      var lb = ensureLineWindow(words, isFinite(start) ? start : 0, isFinite(end) ? end : 0);
      lines.push({ part: String(part || ""), words: words, start: lb.start, end: lb.end });
    });

    return { title: String(title), artist: String(artist), lines: lines };
  }

  /* ---------------- Plain text ---------------- */

  var PART_KEYWORDS = /^(verse|chorus|bridge|intro|outro|pre[-\s]?chorus|hook|refrain|interlude|instrumental|solo|主歌|副歌|导歌|预副歌|桥段|前奏|间奏|尾奏|尾声|高潮|说唱|rap)\s*\d*\s*[:：]?$/i;

  function isPartHeader(line) {
    var trimmed = line.trim();
    if (!trimmed) return false;
    var br = trimmed.match(/^[\[【]([^\]】]{1,40})[\]】]\s*$/);
    if (br && !isTimeTag(br[1]) && !/^\d+$/.test(br[1])) return br[1].trim();
    if (PART_KEYWORDS.test(trimmed)) return trimmed.replace(/[:：]\s*$/, "").trim();
    return false;
  }

  function parsePlainText(content, opts) {
    opts = opts || {};
    var rows = String(content).replace(/\r\n?/g, "\n").split("\n");
    var parsed = [];
    var part = "";
    for (var i = 0; i < rows.length; i++) {
      var raw = rows[i];
      var trimmed = raw.trim();
      if (!trimmed) continue;
      var header = isPartHeader(trimmed);
      if (header) { part = header; continue; }
      // Strip a leading section tag [Verse] followed by lyrics
      var inline = trimmed.match(/^[\[【]([^\]】]{1,40})[\]】]\s*(.+)$/);
      var linePart = part;
      if (inline && !isTimeTag(inline[1])) {
        linePart = inline[1].trim();
        trimmed = inline[2].trim();
      }
      var tokens = tokenize(trimmed);
      if (!tokens.length) continue;
      parsed.push({ part: linePart, tokens: tokens });
    }
    if (!parsed.length) return { title: "", artist: "", lines: [] };

    var duration = opts.duration && opts.duration > 4 ? opts.duration : 0;
    var startPad = 0.5;
    var gap = 0.35;
    var windows = [];

    if (duration) {
      var endPad = Math.min(1.5, duration * 0.04);
      var usable = Math.max(4, duration - startPad - endPad);
      var totalWeight = parsed.reduce(function (s, l) { return s + l.tokens.length; }, 0) || 1;
      var gapTotal = gap * Math.max(0, parsed.length - 1);
      var singable = Math.max(usable * 0.45, usable - gapTotal);
      var cursor = startPad;
      parsed.forEach(function (l) {
        var w = Math.max(1.6, (singable * l.tokens.length) / totalWeight);
        windows.push({ start: cursor, end: cursor + w });
        cursor += w + gap;
      });
    } else {
      var cur = startPad;
      parsed.forEach(function (l) {
        var w = Math.max(2.2, Math.min(5.5, l.tokens.length * 0.55 + 0.8));
        windows.push({ start: cur, end: cur + w });
        cur += w + 0.4;
      });
    }

    var lines = parsed.map(function (l, idx) {
      var win = windows[idx];
      return { part: l.part || "", words: distribute(l.tokens, win.start, win.end) };
    });
    return { title: "", artist: "", lines: lines };
  }

  /* ---------------- Format detection and entry points ---------------- */

  function extOf(name) {
    var m = String(name || "").toLowerCase().match(/\.([a-z0-9]+)$/);
    return m ? m[1] : "";
  }

  function detectFormat(name, content) {
    var ext = extOf(name);
    var text = String(content || "").trim();

    if (ext === "lrc" || ext === "elrc") {
      return /<[0-9]{1,3}:[0-9]{2}/.test(text) ? "elrc" : "lrc";
    }
    if (ext === "srt") return "srt";
    if (ext === "vtt") return "vtt";
    if (ext === "ttml" || ext === "xml") return "ttml";
    if (ext === "json" || ext === "applejson") return "json";
    if (ext === "txt") return "txt";
    if (ext === "yaml" || ext === "yml" || ext === "lyricsfile") return "txt";
    if (ext === "ass" || ext === "ssa") return "txt";

    if (/^WEBVTT/.test(text)) return "vtt";
    if (/^\s*<\?xml|^\s*<tt[\s>]/i.test(text) || /<tt[\s>][\s\S]*xmlns/.test(text)) return "ttml";
    if (/^\s*[{[]/.test(text)) return "json";
    if (/-->/.test(text) && /\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}/.test(text)) return "srt";
    if (/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/.test(text)) {
      return /<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/.test(text) ? "elrc" : "lrc";
    }
    return "txt";
  }

  function parseFile(name, content, opts) {
    opts = opts || {};
    var format = detectFormat(name, content);
    var result;
    switch (format) {
      case "lrc":
      case "elrc":
        result = parseLRC(content, opts);
        break;
      case "srt":
        result = parseSRT(content);
        break;
      case "vtt":
        result = parseVTT(content);
        break;
      case "ttml":
        result = parseTTML(content);
        break;
      case "json":
        result = parseJSONLines(content);
        break;
      default:
        result = parsePlainText(content, opts);
        if (format === "txt") format = "txt";
        break;
    }
    result.format = format;
    result.lines = (result.lines || []).filter(function (l) { return l.words && l.words.length; });
    result.lines.forEach(function (line) {
      line.words = line.words.filter(function (w) { return String(w.text || "").trim(); });
    });
    result.lines = result.lines.filter(function (l) { return l.words.length; });
    return result;
  }

  /* ---------------- Export ---------------- */

  function cleanLines(project) {
    var out = [];
    ((project && project.lines) || []).forEach(function (line) {
      var words = (line.words || []).filter(function (w) {
        return w && String(w.text || "").trim() && isFinite(w.start) && isFinite(w.end) && w.end > w.start;
      }).slice().sort(function (a, b) { return a.start - b.start; });
      if (!words.length) return;
      out.push({ part: line.part || "", words: words });
    });
    out.sort(function (a, b) { return a.words[0].start - b.words[0].start; });
    return out;
  }

  function lineStart(line) { return line.words[0].start; }
  function lineEnd(line) { return line.words[line.words.length - 1].end; }
  function lineText(line) { return joinWords(line.words); }

  function metaHeader(project) {
    var rows = [];
    if (project && project.title) rows.push("[ti:" + project.title + "]");
    if (project && project.artist) rows.push("[ar:" + project.artist + "]");
    rows.push("[by:LyricMora]");
    return rows;
  }

  function exportLRC(project) {
    var rows = metaHeader(project);
    cleanLines(project).forEach(function (line) {
      rows.push("[" + fmtLrc(lineStart(line)) + "]" + lineText(line));
    });
    return rows.join("\n") + "\n";
  }

  function exportELRC(project) {
    var rows = metaHeader(project);
    cleanLines(project).forEach(function (line) {
      var body = line.words.map(function (w) {
        return "<" + fmtLrc(w.start) + ">" + String(w.text).replace(/[<>]/g, "");
      }).join(" ");
      var endTag = "<" + fmtLrc(lineEnd(line)) + ">";
      rows.push("[" + fmtLrc(lineStart(line)) + "]" + body + " " + endTag);
    });
    return rows.join("\n") + "\n";
  }

  function exportSRT(project) {
    var rows = [];
    cleanLines(project).forEach(function (line, i) {
      rows.push(String(i + 1));
      rows.push(fmtSrt(lineStart(line)) + " --> " + fmtSrt(Math.max(lineEnd(line), lineStart(line) + 0.1)));
      rows.push(lineText(line));
      rows.push("");
    });
    return rows.join("\n");
  }

  function exportVTT(project) {
    var rows = ["WEBVTT", ""];
    cleanLines(project).forEach(function (line) {
      rows.push(fmtVtt(lineStart(line)) + " --> " + fmtVtt(Math.max(lineEnd(line), lineStart(line) + 0.1)));
      rows.push(lineText(line));
      rows.push("");
    });
    return rows.join("\n");
  }

  function xmlEscape(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function exportTTML(project) {
    var lang = "zh";
    var rows = [];
    rows.push('<?xml version="1.0" encoding="UTF-8"?>');
    rows.push('<tt xmlns="http://www.w3.org/ns/ttml" xmlns:itunes="http://music.apple.com/lyric-ttml-internal" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" xmlns:tts="http://www.w3.org/ns/ttml#styling" itunes:timing="Word" xml:lang="' + lang + '">');
    rows.push("  <head>");
    rows.push("    <metadata>");
    if (project && project.title) rows.push("      <ttm:title>" + xmlEscape(project.title) + "</ttm:title>");
    if (project && project.artist) rows.push("      <ttm:copyright>" + xmlEscape(project.artist) + "</ttm:copyright>");
    rows.push("    </metadata>");
    rows.push("  </head>");
    rows.push("  <body>");
    rows.push("    <div>");
    cleanLines(project).forEach(function (line) {
      var attrs = 'begin="' + fmtTtml(lineStart(line)) + '" end="' + fmtTtml(lineEnd(line)) + '"';
      if (line.part) attrs += ' itunes:song-part="' + xmlEscape(line.part) + '"';
      rows.push("      <p " + attrs + ">");
      line.words.forEach(function (w) {
        rows.push('        <span begin="' + fmtTtml(w.start) + '" end="' + fmtTtml(w.end) + '">' + xmlEscape(w.text) + "</span>");
      });
      rows.push("      </p>");
    });
    rows.push("    </div>");
    rows.push("  </body>");
    rows.push("</tt>");
    return rows.join("\n") + "\n";
  }

  function exportJSON(project) {
    var data = {
      version: 1,
      title: (project && project.title) || "",
      artist: (project && project.artist) || "",
      lines: cleanLines(project).map(function (line) {
        return {
          part: line.part || "",
          start: round3(lineStart(line)),
          end: round3(lineEnd(line)),
          words: line.words.map(function (w) {
            var item = { text: w.text, start: round3(w.start), end: round3(w.end) };
            if (w.locked) item.locked = true;
            if (w.manual) item.manual = true;
            if (isFinite(w.conf)) item.confidence = round3(w.conf);
            return item;
          })
        };
      })
    };
    return JSON.stringify(data, null, 2) + "\n";
  }

  function exportTXT(project) {
    var rows = [];
    var lastPart = null;
    cleanLines(project).forEach(function (line) {
      if (line.part && line.part !== lastPart) {
        if (rows.length) rows.push("");
        rows.push("[" + line.part + "]");
        lastPart = line.part;
      } else if (!line.part && lastPart) {
        lastPart = null;
      }
      rows.push(lineText(line));
      if (!line.part) rows.push("");
    });
    return rows.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  }

  var EXPORTS = {
    lrc: { fn: exportLRC, ext: "lrc", mime: "text/plain;charset=utf-8", label: "LRC" },
    elrc: { fn: exportELRC, ext: "lrc", mime: "text/plain;charset=utf-8", label: "Enhanced LRC" },
    srt: { fn: exportSRT, ext: "srt", mime: "text/plain;charset=utf-8", label: "SRT" },
    vtt: { fn: exportVTT, ext: "vtt", mime: "text/vtt;charset=utf-8", label: "WebVTT" },
    ttml: { fn: exportTTML, ext: "ttml", mime: "application/ttml+xml;charset=utf-8", label: "TTML" },
    json: { fn: exportJSON, ext: "json", mime: "application/json;charset=utf-8", label: "JSON" },
    txt: { fn: exportTXT, ext: "txt", mime: "text/plain;charset=utf-8", label: "Plain text" }
  };

  function exportProject(project, format) {
    var spec = EXPORTS[format];
    if (!spec) throw new Error(tr("Unsupported export format: {format}", { format: format }));
    return { text: spec.fn(project), extension: spec.ext, mime: spec.mime, label: tr(spec.label) };
  }

  window.LyricFormats = {
    timeToSec: timeToSec,
    fmtLrc: fmtLrc,
    fmtSrt: fmtSrt,
    fmtVtt: fmtVtt,
    tokenize: tokenize,
    joinWords: joinWords,
    distribute: distribute,
    detectFormat: detectFormat,
    parseFile: parseFile,
    parseLRC: parseLRC,
    parseSRT: parseSRT,
    parseVTT: parseVTT,
    parseTTML: parseTTML,
    parseJSON: parseJSONLines,
    parsePlainText: parsePlainText,
    cleanLines: cleanLines,
    exportProject: exportProject
  };
})();
