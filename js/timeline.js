/* =========================================================
   LyricFlow · 连续时间轴
   所有行共享同一条时间轴；行与行之间用分割线衔接；
   字块可拖动位置、拖拽两端改变时长；字间允许留白。
   ========================================================= */
(function () {
  "use strict";

  var RULER_H = 30;
  var MARKER_H = 24;
  var ROW_H = 56;
  var WORD_H = 46;
  var LANE_PAD = 6;
  var MIN_DUR = 0.02;
  var EPS = 0.0015;

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function round3(v) { return Math.round(v * 1000) / 1000; }
  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  function rulerLabel(sec, step) {
    var m = Math.floor(sec / 60);
    if (step < 1) {
      var s1 = (sec % 60).toFixed(1);
      if (parseFloat(s1) < 10) s1 = "0" + s1;
      return m + ":" + s1;
    }
    var s = Math.round(sec % 60);
    if (s === 60) { m += 1; s = 0; }
    return m + ":" + pad2(s);
  }

  function needsLyricSpace(a, b) {
    var prev = String(a.text || "").slice(-1);
    var first = String(b.text || "").charAt(0);
    var cjk = /[぀-ヿ㐀-䶿一-鿿豈-﫿가-힯]/;
    var attach = /^[\p{P}\p{S}]/u.test(first) || /[\p{P}\p{S}]$/u.test(prev);
    return !(cjk.test(prev) || cjk.test(first) || attach);
  }

  class Timeline {
    constructor(opts) {
      this.root = document.getElementById("timeline");
      this.scroller = document.getElementById("scroller");
      this.content = document.getElementById("content");
      this.markers = document.getElementById("markers");
      this.guides = document.getElementById("guides");
      this.lane = document.getElementById("lane");
      this.bgCanvas = document.getElementById("bg-canvas");
      this.fxCanvas = document.getElementById("fx-canvas");
      this.playhead = document.getElementById("playhead");
      this.scanline = document.getElementById("scanline");
      this.lineProgress = document.getElementById("line-progress");
      this.lyricsHud = document.getElementById("lyrics-hud");
      this.lhScroll = document.getElementById("lh-scroll");
      this.lhList = document.getElementById("lh-list");
      this.lhLineLabel = document.getElementById("lh-line-label");
      this.lhProgressFill = document.getElementById("lh-progress-fill");
      this.lhPct = document.getElementById("lh-pct");

      this.getState = opts.getState;
      this.getPeaks = opts.getPeaks;
      this.onSeek = opts.onSeek || function () {};
      this.onSelectWord = opts.onSelectWord || function () {};
      this.onSelectLine = opts.onSelectLine || function () {};
      this.onPlayLine = opts.onPlayLine || function () {};
      this.onEditLineText = opts.onEditLineText || function () {};
      this.onWordTimeChange = opts.onWordTimeChange || function () {};
      this.onCommit = opts.onCommit || function () {};
      this.onZoomRequest = opts.onZoomRequest || function () {};
      this.onWordTextCommit = opts.onWordTextCommit || function () {};
      this.onManualTiming = opts.onManualTiming || function () {};

      this.wordEls = new Map();
      this.chipEls = new Map();
      this.dividerEls = new Map();
      this.flatItems = [];
      this.sortedLines = [];
      this.levels = [];
      this.laneTop = 58;
      this.markerTop = 26;
      this.laneH = 60;
      this.totalWidth = 800;
      this.following = true;
      this.drag = null;
      this._dragRaf = 0;
      this._dragPending = null;
      this._autoScrollDir = 0;
      this._scrollRaf = 0;
      this._scrollEndTimer = 0;
      this._editor = null;
      this._bgRaf = 0;
      this._autoScroll = false;
      this._scrollTarget = null;
      this._scrollAt = 0;
      this._activeLineId = undefined;
      this._paneW = 0;
      this._paneH = 0;
      this._scrollLeft = 0;
      this._maxScroll = 0;
      this.lyricsLineEls = new Map();
      this._lyricsSig = "";
      this._lyricsActiveId = null;
      this._lyricsShown = false;
      this._hatch = null;
      this._hatchCtx = null;

      this.boundMove = this.onDragMove.bind(this);
      this.boundUp = this.onDragUp.bind(this);
      this.boundScrubMove = this.onScrubMove.bind(this);
      this.boundScrubUp = this.onScrubUp.bind(this);

      this.bindEvents();
      this.drawBackground();

      if (window.ResizeObserver) {
        this._ro = new ResizeObserver(() => this.onResize());
        this._ro.observe(this.root);
      }
      window.addEventListener("resize", () => this.onResize());
    }

    /* ---------------- 事件绑定 ---------------- */

    bindEvents() {
      this.scroller.addEventListener("scroll", () => {
        this._scrollLeft = this.scroller.scrollLeft;
        var now = performance.now();
        var programmatic = this._scrollTarget != null &&
          Math.abs(this.scroller.scrollLeft - this._scrollTarget) < 8 &&
          now - this._scrollAt < 260;
        if (!programmatic) this.following = false;
        this._scrollTarget = null;
        this.markScrolling();
        this.requestBg();
        this.requestScrollSync();
      }, { passive: true });

      this.scroller.addEventListener("wheel", (e) => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          var st = this.getState();
          var factor = Math.exp(-e.deltaY * 0.0022);
          var next = clamp(st.zoom * factor, 30, 420);
          var rect = this._viewRect || this.scroller.getBoundingClientRect();
          var x = clamp(e.clientX - rect.left, 0, rect.right - rect.left);
          var time = (this.scroller.scrollLeft + x) / st.zoom;
          this.onZoomRequest(next, time, x);
          return;
        }
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          this._scrollLeft = Math.max(0, Math.min(this._scrollLeft + e.deltaY, this._maxScroll));
          this.scroller.scrollLeft = this._scrollLeft;
          this.following = false;
        } else {
          this.following = false;
        }
      }, { passive: false });

      this.markers.addEventListener("pointerdown", (e) => {
        if (e.target === this.markers) this.startScrub(e);
      });
      this.lane.addEventListener("pointerdown", (e) => {
        if (e.target === this.lane) this.startScrub(e);
      });
      this.content.addEventListener("pointerdown", (e) => {
        if (e.target === this.content) this.startScrub(e);
      });

      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && this._editor) this.closeEditor(false);
      });
    }

    onResize() {
      this.requestBg();
      this.render();
      this.updatePlayheadPosition(this.getState().playhead);
    }

    requestScrollSync() {
      if (this._scrollRaf) return;
      this._scrollRaf = requestAnimationFrame(() => {
        this._scrollRaf = 0;
        var st = this.getState();
        this.updatePlayheadPosition(st.playhead);
        this.updateScanline(st.playhead, this.findLineAt(st.playhead));
      });
    }

    markScrolling() {
      this.root.classList.add("is-scrolling");
      if (this._scrollEndTimer) clearTimeout(this._scrollEndTimer);
      this._scrollEndTimer = setTimeout(() => {
        this._scrollEndTimer = 0;
        if (!this.drag) this.root.classList.remove("is-scrolling");
      }, 160);
    }

    /* ---------------- 渲染 ---------------- */

    render() {
      this.closeEditor(false);
      var st = this.getState();
      var project = st.project;
      this._activeLineId = undefined;
      var zoom = st.zoom;
      var engineExtent = this.extent(project);
      var duration = Math.max(st.duration || 0, engineExtent, 12);
      var paneW = this.root.clientWidth;
      var paneH = this.root.clientHeight;
      this._paneW = paneW;
      this._paneH = paneH;
      var viewRect = this.scroller.getBoundingClientRect();
      this._viewRect = { left: viewRect.left, right: viewRect.right };
      this.totalWidth = Math.max(paneW, (duration + 3) * zoom);
      this._maxScroll = Math.max(0, this.totalWidth - paneW);
      if (this._scrollLeft > this._maxScroll) this._scrollLeft = this._maxScroll;
      this.content.style.width = this.totalWidth + "px";

      // 收集字块并按重叠情况分配子行
      var items = [];
      (project.lines || []).forEach((line, lineIdx) => {
        (line.words || []).forEach((word, wordIdx) => {
          items.push({ line: line, lineIdx: lineIdx, word: word, wordIdx: wordIdx });
        });
      });
      items.sort(function (a, b) {
        return (a.word.start - b.word.start) || (a.lineIdx - b.lineIdx) || (a.wordIdx - b.wordIdx);
      });
      this.flatItems = items;
      var rows = Math.max(1, this.assignRows(items, zoom));
      var laneH = rows * ROW_H + LANE_PAD * 2;
      var minTop = RULER_H + MARKER_H + 12;
      var centered = Math.round((paneH - laneH) / 2) - 4;
      this.laneH = laneH;
      this.laneTop = Math.max(minTop, centered);
      this.markerTop = this.laneTop - MARKER_H - 6;

      this.markers.style.top = this.markerTop + "px";
      this.guides.style.top = this.markerTop + "px";
      this.lane.style.top = this.laneTop + "px";
      this.lane.style.height = laneH + "px";

      this.lane.textContent = "";
      this.markers.textContent = "";
      this.guides.textContent = "";
      this.wordEls.clear();
      this.chipEls.clear();
      this.dividerEls.clear();
      this._editor = null;

      var zoomNow = zoom;
      var laneFrag = document.createDocumentFragment();

      // 字块
      items.forEach((it) => {
        var word = it.word;
        var el = document.createElement("div");
        el.className = "word";
        el.dataset.wordId = word.id;
        el.dataset.lineId = it.line.id;

        var label = document.createElement("div");
        label.className = "wtext";
        label.textContent = word.text || "空";
        el.appendChild(label);

        var romaji = "";
        if (st.romaji && window.JapaneseRomaji && String(word.text || "").trim()) {
          romaji = window.JapaneseRomaji.toRomaji(word.text);
        }
        if (romaji) {
          el.classList.add("has-romaji");
          var romajiEl = document.createElement("div");
          romajiEl.className = "wromaji";
          romajiEl.textContent = romaji;
          el.appendChild(romajiEl);
        }

        var dur = document.createElement("div");
        dur.className = "wdur";
        dur.textContent = (word.end - word.start).toFixed(2) + "s";
        el.appendChild(dur);

        if (!String(word.text || "").trim()) el.classList.add("ghost-word");
        if (word.locked) {
          el.classList.add("locked-word");
          var lock = document.createElement("span");
          lock.className = "wlock";
          lock.innerHTML = '<svg viewBox="0 0 24 24"><rect x="6" y="11" width="12" height="9" rx="2"/><path d="M9 11V8a3 3 0 0 1 6 0v3"/></svg>';
          el.appendChild(lock);
        } else if (word.manual) {
          el.classList.add("manual-word");
        }
        if (!word.locked && word.conf != null && word.conf < 0.5) {
          el.classList.add("uncertain-word");
        }

        var hl = document.createElement("span");
        hl.className = "w-handle l";
        hl.dataset.handle = "l";
        var hr = document.createElement("span");
        hr.className = "w-handle r";
        hr.dataset.handle = "r";
        el.appendChild(hl);
        el.appendChild(hr);

        var rec = { el: el, item: it, lastTap: 0, romaji: romaji, durEl: dur };
        this.positionWord(rec, zoomNow);

        el.addEventListener("pointerdown", (e) => this.onWordPointerDown(e, rec));

        laneFrag.appendChild(el);
        this.wordEls.set(word.id, rec);
      });
      this.lane.appendChild(laneFrag);

      // 行标记 / 分割线
      var orderedLines = (project.lines || []).slice().sort(function (a, b) {
        return this.lineStart(a) - this.lineStart(b);
      }.bind(this));
      this.sortedLines = orderedLines;
      var lineNoMap = new Map();
      orderedLines.forEach(function (l, idx) { lineNoMap.set(l.id, idx + 1); });

      var prevPart = null;
      var markersFrag = document.createDocumentFragment();
      var guidesFrag = document.createDocumentFragment();
      orderedLines.forEach((line) => {
        if (!line.words || !line.words.length) return;
        var start = this.lineStart(line);
        var number = lineNoMap.get(line.id) || 1;
        var showPart = !!line.part && line.part !== prevPart;
        prevPart = line.part || "";

        var chip = document.createElement("button");
        chip.type = "button";
        chip.className = "line-chip";
        chip.style.left = start * zoom + "px";
        chip.dataset.lineId = line.id;
        var play = document.createElement("span");
        play.className = "lplay";
        var ln = document.createElement("span");
        ln.className = "ln";
        ln.textContent = String(number);
        chip.appendChild(play);
        chip.appendChild(ln);
        if (showPart) {
          var lp = document.createElement("span");
          lp.className = "lp";
          lp.textContent = line.part;
          chip.appendChild(lp);
        }
        chip.title = "第 " + number + " 行 · " + this.timeLabel(start) + " · " + this.lineText(line) + "（点击从本行播放，双击编辑文本）";
        chip.addEventListener("click", (e) => {
          if (e.detail > 1) return;
          this.onSelectLine(line.id);
          this.onPlayLine(line.id);
        });
        chip.addEventListener("dblclick", (e) => {
          e.preventDefault();
          this.onEditLineText(line.id);
        });
        chip.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
        markersFrag.appendChild(chip);
        this.chipEls.set(line.id, chip);

        var divider = document.createElement("div");
        divider.className = "line-divider";
        divider.style.left = (start * zoom - 0.5) + "px";
        divider.title = "第 " + number + " 行分割线（点击选中整行）";
        divider.addEventListener("click", () => this.onSelectLine(line.id));
        divider.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
        guidesFrag.appendChild(divider);
        this.dividerEls.set(line.id, divider);
      });
      this.markers.appendChild(markersFrag);
      this.guides.appendChild(guidesFrag);

      // 起始时间相近的行标记自动分层，避免互相遮挡
      var chipRowEnds = [];
      var chipMaxRow = 0;
      var chipList = [];
      this.chipEls.forEach(function (chip) { chipList.push(chip); });
      chipList.sort(function (a, b) {
        return (parseFloat(a.style.left) || 0) - (parseFloat(b.style.left) || 0);
      });
      // 先量完宽度再写 top，避免每层都触发一次强制布局
      var chipWidths = chipList.map(function (chip) { return chip.offsetWidth || 84; });
      var chipRows = [];
      chipList.forEach(function (chip, i) {
        var startX = parseFloat(chip.style.left) || 0;
        var width = chipWidths[i];
        var row = -1;
        for (var r = 0; r < chipRowEnds.length; r++) {
          if (startX > chipRowEnds[r] + 6) { row = r; break; }
        }
        if (row === -1) { row = chipRowEnds.length; chipRowEnds.push(0); }
        chipRowEnds[row] = startX + width;
        chipRows.push(row);
        if (row > chipMaxRow) chipMaxRow = row;
      });
      chipList.forEach(function (chip, i) {
        chip.style.top = (chipRows[i] * 26) + "px";
      });
      if (chipMaxRow > 0) {
        // 行标记向上叠排，轨道整体下移，为多排行标记腾出空间
        var extra = chipMaxRow * 26;
        this.laneTop += extra;
        this.lane.style.top = this.laneTop + "px";
      }

      this.updateSelection();
      this.requestBg();
      this.updatePlayheadPosition(st.playhead);
      this.buildLyricsPanel();
      this.syncIndicators(st.playhead);
    }

    assignRows(items, zoom) {
      var rowEnds = [];
      var minAdvance = Math.max(0, (18 - 4) / zoom);
      items.forEach(function (it) {
        var visualEnd = Math.max(it.word.end, it.word.start + minAdvance);
        var row = -1;
        for (var r = 0; r < rowEnds.length; r++) {
          if (rowEnds[r] <= it.word.start + EPS) { row = r; break; }
        }
        if (row === -1) { row = rowEnds.length; rowEnds.push(0); }
        rowEnds[row] = Math.max(rowEnds[row], visualEnd);
        it.row = row;
      });
      return rowEnds.length;
    }

    positionWord(rec, zoom, skipTitle) {
      var word = rec.item.word;
      var exact = Math.max(0, (word.end - word.start) * zoom);
      var minW = 18;
      var width = Math.max(minW, exact);
      var left = word.start * zoom - (width - exact) / 2;
      if (left < 0) left = 0;
      rec.el.style.left = left + "px";
      rec.el.style.width = width + "px";
      rec.el.style.top = rec.item.row * ROW_H + LANE_PAD + "px";
      rec.el.style.height = WORD_H + "px";
      rec.el.classList.toggle("narrow", width < 48);
      rec.el.classList.toggle("tiny", width < 12);
      rec.el.classList.toggle("micro", exact < minW);
      var durEl = rec.durEl || rec.el.querySelector(".wdur");
      if (durEl) durEl.textContent = (word.end - word.start).toFixed(2) + "s";
      if (!skipTitle) this.updateWordTitle(rec);
    }

    updateWordTitle(rec) {
      var word = rec.item.word;
      var stateLabel = word.locked ? " · 已锁定" : (word.manual ? " · 手动校准" : "");
      var confLabel = "";
      if (!word.locked && !word.manual && word.conf != null) {
        confLabel = " · 置信度 " + Math.round(word.conf * 100) + "%" + (word.conf < 0.5 ? "（待确认）" : "");
      }
      rec.el.title = (word.text || "空") + (rec.romaji ? " · " + rec.romaji : "") + "\n" + this.timeLabel(word.start) + " → " + this.timeLabel(word.end) +
        " · " + (word.end - word.start).toFixed(2) + "s" + stateLabel + confLabel +
        "\n拖动边界改时长（相邻字默认联动），拖动中间移动，双击改文字\nAlt 拖动边界断开磁吸 · Shift 关闭吸附";
    }

    updateSelection() {
      var sel = this.getState().selection || {};
      this.wordEls.forEach((rec, id) => {
        var isSel = id === sel.wordId;
        rec.el.classList.toggle("selected", isSel);
        rec.el.classList.toggle("in-line", !isSel && rec.item.line.id === sel.lineId);
      });
      this.chipEls.forEach((chip, lineId) => {
        chip.classList.toggle("selected", lineId === sel.lineId);
      });
      this.dividerEls.forEach((divider, lineId) => {
        divider.classList.toggle("selected", lineId === sel.lineId);
      });
    }

    layoutLineMarkers(onlyLine) {
      var st = this.getState();
      var zoom = st.zoom;
      var lines = onlyLine ? [onlyLine] : st.project.lines;
      lines.forEach((line) => {
        if (!line.words || !line.words.length) return;
        var start = this.lineStart(line);
        var chip = this.chipEls.get(line.id);
        if (chip) chip.style.left = start * zoom + "px";
        var divider = this.dividerEls.get(line.id);
        if (divider) divider.style.left = (start * zoom - 0.5) + "px";
      });
      this.requestBg();
    }

    // 只重排已有 DOM，不重建字块，供拖拽结束后使用
    refreshAfterTimingChange() {
      var st = this.getState();
      var zoom = st.zoom;
      var project = st.project;

      var duration = Math.max(st.duration || 0, this.extent(project), 12);
      var paneW = this._paneW || this.root.clientWidth;
      this.totalWidth = Math.max(paneW, (duration + 3) * zoom);
      this._maxScroll = Math.max(0, this.totalWidth - paneW);
      if (this._scrollLeft > this._maxScroll) this._scrollLeft = this._maxScroll;
      this.content.style.width = this.totalWidth + "px";

      this.flatItems.sort(function (a, b) {
        return (a.word.start - b.word.start) || (a.lineIdx - b.lineIdx) || (a.wordIdx - b.wordIdx);
      });
      var rows = Math.max(1, this.assignRows(this.flatItems, zoom));
      this.laneH = rows * ROW_H + LANE_PAD * 2;
      this.lane.style.height = this.laneH + "px";

      this.flatItems.forEach((it) => {
        var rec = this.wordEls.get(it.word.id);
        if (rec) this.positionWord(rec, zoom, true);
      });

      this.sortedLines = (project.lines || []).slice().sort(function (a, b) {
        return this.lineStart(a) - this.lineStart(b);
      }.bind(this));
      this.layoutLineMarkers();
      this.buildLyricsPanel();
      this.updateSelection();
      this.updatePlayheadPosition(st.playhead);
      this.syncIndicators(st.playhead);
    }

    /* ---------------- 选择与滚动 ---------------- */

    scrollToTime(time, ratio) {
      ratio = ratio == null ? 0.34 : ratio;
      var st = this.getState();
      var x = time * st.zoom;
      this.setScroll(Math.max(0, x - this.paneWidth() * ratio));
      this.following = true;
      this.requestBg();
    }

    ensureVisible(time) {
      var st = this.getState();
      var x = time * st.zoom - this._scrollLeft;
      var w = this.paneWidth();
      if (x < 24 || x > w - 24) this.scrollToTime(time, 0.34);
    }

    paneWidth() {
      return this._paneW || this.scroller.clientWidth || 0;
    }

    setScroll(x) {
      var max = this._maxScroll || Math.max(0, this.scroller.scrollWidth - this.scroller.clientWidth);
      var target = Math.max(0, Math.min(x, max));
      this._scrollTarget = target;
      this._scrollAt = performance.now();
      this._scrollLeft = target;
      this.scroller.scrollLeft = target;
    }

    /* ---------------- 播放头 ---------------- */

    updatePlayhead(time) {
      var st = this.getState();
      if (st.playing && this.following) {
        var px = time * st.zoom;
        var left = this._scrollLeft;
        var w = this.paneWidth();
        // 页式切换：播放头走到右侧后，整页跳到左侧，而不是持续滚动
        if (px < left + w * 0.03 || px > left + w * 0.88) {
          this.setScroll(px - w * 0.12);
        }
      }
      this.updatePlayheadPosition(time);
      this.syncIndicators(time);
    }

    updatePlayheadPosition(time) {
      var st = this.getState();
      if (!st.showPlayhead) {
        this.playhead.style.opacity = "0";
        return;
      }
      var x = time * st.zoom - this._scrollLeft;
      var w = this.paneWidth();
      if (x < -8 || x > w + 8) {
        this.playhead.style.opacity = "0";
      } else {
        this.playhead.style.opacity = "1";
        this.playhead.style.transform = "translateX(" + x + "px)";
      }
    }

    findLineAt(time) {
      var arr = this.sortedLines || [];
      var found = null;
      for (var i = 0; i < arr.length; i++) {
        var line = arr[i];
        if (!line.words || !line.words.length) continue;
        if (time >= this.lineStart(line) - 0.02 && time <= this.lineEnd(line) + 0.02) found = line;
      }
      return found;
    }

    updateActiveLine(line) {
      var id = line ? line.id : null;
      if (id === this._activeLineId) return;
      this._activeLineId = id;
      this.chipEls.forEach(function (chip, lineId) {
        chip.classList.toggle("playing", lineId === id);
      });
      this.wordEls.forEach(function (rec) {
        rec.el.classList.toggle("playing-line", !!line && rec.item.line.id === id);
      });
    }

    syncIndicators(time) {
      var line = this.findLineAt(time);
      this.updateActiveLine(line);
      this.updateLyricsPanel(time);
      this.updateScanline(time, line);
      this.updateLineProgress(time, line);
    }

    buildLyricsPanel() {
      var st = this.getState();
      var lines = this.sortedLines || [];
      var sig = st.romaji ? "r|" : "n|";
      for (var i = 0; i < lines.length; i++) {
        sig += lines[i].id + "@" + this.lineStart(lines[i]).toFixed(3) + ":";
        for (var j = 0; j < lines[i].words.length; j++) {
          sig += lines[i].words[j].id + "\u0001" + lines[i].words[j].text + "@" + lines[i].words[j].start.toFixed(3) + "|";
        }
        sig += ";";
      }
      if (sig === this._lyricsSig) return;
      this._lyricsSig = sig;
      this._lyricsActiveId = null;
      this._lyricsShown = false;
      this.lhList.textContent = "";
      this.lyricsLineEls.clear();

      var self = this;
      lines.forEach(function (line) {
        var words = (line.words || []).filter(function (w) {
          return String(w.text || "").trim();
        }).slice().sort(function (a, b) { return a.start - b.start; });
        if (!words.length) return;

        var lineEl = document.createElement("div");
        lineEl.className = "lh-line";
        lineEl.dataset.lineId = line.id;

        var textEl = document.createElement("div");
        textEl.className = "lh-text";
        var recWords = [];
        var prev = null;
        words.forEach(function (w) {
          if (prev && needsLyricSpace(prev, w)) textEl.appendChild(document.createTextNode(" "));
          var span = document.createElement("span");
          span.className = "lh-word";
          span.textContent = w.text;
          span.style.setProperty("--p", "0");

          var romaji = st.romaji && window.JapaneseRomaji ? window.JapaneseRomaji.toRomaji(w.text) : "";
          var hasKana = /[ぁ-ゖァ-ヺ]/.test(w.text);
          if (romaji && hasKana) {
            var ruby = document.createElement("ruby");
            ruby.className = "lh-ruby";
            ruby.appendChild(span);
            var rt = document.createElement("rt");
            rt.textContent = romaji;
            ruby.appendChild(rt);
            textEl.appendChild(ruby);
          } else {
            textEl.appendChild(span);
          }

          recWords.push({ word: w, el: span });
          prev = w;
        });
        lineEl.appendChild(textEl);

        self.lhList.appendChild(lineEl);
        self.lyricsLineEls.set(line.id, { el: lineEl, words: recWords });
      });

      this.updateLyricsPanel(st.playhead);
    }

    updateLyricsPanel(time) {
      var st = this.getState();
      var show = !!st.showLyrics && this.lyricsLineEls.size > 0;
      var display = null;
      if (show) {
        var lines = this.sortedLines || [];
        for (var i = 0; i < lines.length; i++) {
          if (this.lineStart(lines[i]) <= time + 0.001) display = lines[i];
          else break;
        }
        if (!display) show = false;
      }
      this.lyricsHud.classList.toggle("hud-off", !show);
      if (!show) {
        this._lyricsShown = false;
        this._lyricsActiveId = null;
        return;
      }

      if (display.id !== this._lyricsActiveId) {
        this._lyricsActiveId = display.id;
        this.lyricsLineEls.forEach(function (rec, id) {
          rec.el.classList.toggle("active", id === display.id);
        });
        var n = this.sortedLines.indexOf(display) + 1;
        this.lhLineLabel.textContent = "第 " + (n || "?") + " 行" + (display.part ? " · " + display.part : "");
        this.scrollLyricsTo(display);
      }

      var rec = this.lyricsLineEls.get(display.id);
      if (!rec) return;
      for (var k = 0; k < rec.words.length; k++) {
        var item = rec.words[k];
        var w = item.word;
        var dur = w.end - w.start;
        var p = dur > 0 ? clamp((time - w.start) / dur, 0, 1) : (time >= w.start ? 1 : 0);
        item.el.style.setProperty("--p", p.toFixed(3));
      }

      var s = this.lineStart(display);
      var e = this.lineEnd(display);
      var pct = e > s ? clamp((time - s) / (e - s), 0, 1) : (time >= s ? 1 : 0);
      this.lhProgressFill.style.transform = "scaleX(" + Math.max(0, Math.min(1, pct)).toFixed(4) + ")";
      this.lhPct.textContent = Math.round(pct * 100) + "%";
    }

    scrollLyricsTo(line) {
      var rec = this.lyricsLineEls.get(line.id);
      if (!rec) return;
      var container = this.lhScroll;
      var target = rec.el.offsetTop - (container.clientHeight - rec.el.offsetHeight) / 2;
      if (!this._lyricsShown) {
        container.scrollTop = target;
        this._lyricsShown = true;
      } else {
        try {
          container.scrollTo({ top: target, behavior: "smooth" });
        } catch (e) {
          container.scrollTop = target;
        }
      }
    }

    findItemAt(time, line) {
      var T_EPS = 0.0001;
      if (line) {
        var prevEnd = this.lineStart(line);
        var nextStart = this.lineEnd(line);
        var found = null;
        (line.words || []).forEach(function (w) {
          if (time >= w.start && time < w.end) found = w;
          if (w.end <= time + T_EPS && w.end > prevEnd) prevEnd = w.end;
          if (w.start > time + T_EPS && w.start < nextStart) nextStart = w.start;
        });
        if (found) {
          if (String(found.text || "").trim()) return { word: found, line: line };
          return { gapStart: found.start, gapEnd: found.end, line: line };
        }
        if (nextStart > prevEnd + 0.01) return { gapStart: prevEnd, gapEnd: nextStart, line: line };
        return null;
      }

      var st = this.getState();
      var duration = Math.max(st.duration || 0, this.extent(st.project));
      var prev = 0;
      var next = duration;
      this.flatItems.forEach(function (it) {
        var w = it.word;
        if (w.end <= time + T_EPS && w.end > prev) prev = w.end;
        if (w.start > time + T_EPS && w.start < next) next = w.start;
      });
      if (next > prev + 0.01) return { gapStart: prev, gapEnd: next, line: null };
      return null;
    }

    updateScanline(time, line) {
      var st = this.getState();
      if (!line) {
        this.scanline.style.opacity = "0";
        return;
      }
      var x = time * st.zoom - this._scrollLeft;
      var w = this.paneWidth();
      if (x < -6 || x > w + 6) {
        this.scanline.style.opacity = "0";
        return;
      }
      this.scanline.style.opacity = "1";
      this.scanline.style.transform = "translateX(" + (x - 1) + "px)";
      var top = this.laneTop + this.laneH / 2 - 14;
      var item = this.findItemAt(time, line);
      if (item && item.word) {
        var rec = this.wordEls.get(item.word.id);
        if (rec) top = this.laneTop + rec.item.row * ROW_H + LANE_PAD + WORD_H / 2 - 13;
      }
      this.scanline.style.top = top + "px";
    }

    updateLineProgress(time, line) {
      var st = this.getState();
      if (!line) {
        this.lineProgress.style.opacity = "0";
        return;
      }
      var s = this.lineStart(line);
      var e = this.lineEnd(line);
      var t = clamp(time, s, e);
      var w = Math.max(0, (t - s) * st.zoom);
      this.lineProgress.style.left = (s * st.zoom) + "px";
      this.lineProgress.style.width = Math.max(2, w) + "px";
      this.lineProgress.style.top = (this.laneTop + this.laneH - 5) + "px";
      this.lineProgress.style.opacity = "1";
    }

    /* ---------------- 拖拽 ---------------- */

    onWordPointerDown(e, rec) {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      var target = e.target;
      var mode = "move";
      if (target && target.dataset && target.dataset.handle === "l") mode = "resize-l";
      else if (target && target.dataset && target.dataset.handle === "r") mode = "resize-r";

      // 双击（两次轻点）进入文字编辑；拖边界不算双击
      var now = Date.now();
      if (mode === "move" && rec.lastTap && now - rec.lastTap < 360) {
        rec.lastTap = 0;
        this.onSelectWord(rec.item.line.id, rec.item.word.id);
        this.editWordInline(rec.item.word.id);
        return;
      }

      var st = this.getState();
      if (st.selection.wordId !== rec.item.word.id || st.selection.lineId !== rec.item.line.id) {
        this.onSelectWord(rec.item.line.id, rec.item.word.id);
      }
      var viewRect = this._viewRect || this.scroller.getBoundingClientRect();

      this.drag = {
        rec: rec,
        mode: mode,
        startX: e.clientX,
        scrollStart: this._scrollLeft,
        viewLeft: viewRect.left,
        viewRight: viewRect.right,
        origStart: rec.item.word.start,
        origEnd: rec.item.word.end,
        moved: false,
        last: null
      };
      this._autoScrollDir = 0;
      rec.el.classList.add("dragging");
      this.markScrolling();
      window.addEventListener("pointermove", this.boundMove, { passive: false });
      window.addEventListener("pointerup", this.boundUp);
      window.addEventListener("pointercancel", this.boundUp);
      document.body.style.cursor = mode === "move" ? "grabbing" : "ew-resize";
    }

    onDragMove(e) {
      if (!this.drag) return;
      e.preventDefault();
      this._dragPending = { clientX: e.clientX, clientY: e.clientY, shiftKey: e.shiftKey, altKey: e.altKey };
      this.requestDragFrame();
    }

    requestDragFrame() {
      if (this._dragRaf) return;
      this._dragRaf = requestAnimationFrame(() => {
        this._dragRaf = 0;
        var d = this.drag;
        if (!d) return;
        if (this._dragPending) {
          var pending = this._dragPending;
          this._dragPending = null;
          d.last = pending;
          this.applyDrag(pending);
        } else if (this._autoScrollDir && d.last) {
          this.applyDrag(d.last);
        }
        if (this.drag && this._autoScrollDir) {
          this._scrollLeft = Math.max(0, Math.min(this._scrollLeft + this._autoScrollDir * 14, this._maxScroll));
          this.scroller.scrollLeft = this._scrollLeft;
          this.requestDragFrame();
        }
      });
    }

    applyDrag(e) {
      var d = this.drag;
      if (!d) return;
      var st = this.getState();
      var zoom = st.zoom;
      var dx = (e.clientX - d.startX) + (this._scrollLeft - d.scrollStart);
      if (!d.moved && Math.abs(dx) < 2) return;
      d.moved = true;

      var word = d.rec.item.word;
      var line = d.rec.item.line;
      var origDur = d.origEnd - d.origStart;
      var ns = d.origStart;
      var ne = d.origEnd;
      var noSnap = e.shiftKey;
      var detach = e.altKey;

      var sorted = line.words.slice().sort(function (a, b) { return a.start - b.start; });
      var idx = sorted.indexOf(word);
      var prev = idx > 0 ? sorted[idx - 1] : null;
      var next = idx >= 0 && idx < sorted.length - 1 ? sorted[idx + 1] : null;
      var linkedPrev = prev && Math.abs(prev.end - d.origStart) <= 0.02 && (d.origEnd - prev.start) > MIN_DUR * 2.2;
      var linkedNext = next && Math.abs(next.start - d.origEnd) <= 0.02 && (next.end - d.origStart) > MIN_DUR * 2.2;
      var movedNeighbor = null;

      if (d.mode === "move") {
        ns = d.origStart + dx / zoom;
        ne = ns + origDur;
        if (!noSnap) {
          var snapped = this.snapTime(ns, word.id);
          var delta = snapped - ns;
          ns += delta;
          ne += delta;
        }
        ns = Math.max(0, ns);
        ne = ns + origDur;
      } else if (d.mode === "resize-l") {
        if (!detach && linkedPrev) {
          // 磁吸：只移动两个字共享的分割点
          var tLeft = d.origStart + dx / zoom;
          if (!noSnap) tLeft = this.snapTime(tLeft, word.id, prev.id, line.id);
          tLeft = clamp(tLeft, prev.start + MIN_DUR, d.origEnd - MIN_DUR);
          ns = tLeft;
          ne = d.origEnd;
          prev.end = round3(tLeft);
          movedNeighbor = prev;
        } else {
          ns = Math.min(d.origEnd - MIN_DUR, d.origStart + dx / zoom);
          if (!noSnap) ns = this.snapTime(ns, word.id, detach && prev ? prev.id : null);
          ns = Math.max(0, Math.min(ns, d.origEnd - MIN_DUR));
          ne = d.origEnd;
        }
      } else {
        if (!detach && linkedNext) {
          // 磁吸：只移动两个字共享的分割点
          var tRight = d.origEnd + dx / zoom;
          if (!noSnap) tRight = this.snapTime(tRight, word.id, next.id, line.id);
          tRight = clamp(tRight, d.origStart + MIN_DUR, next.end - MIN_DUR);
          ns = d.origStart;
          ne = tRight;
          next.start = round3(tRight);
          movedNeighbor = next;
        } else {
          ne = Math.max(d.origStart + MIN_DUR, d.origEnd + dx / zoom);
          if (!noSnap) ne = this.snapTime(ne, word.id, detach && next ? next.id : null);
          ne = Math.max(ns + MIN_DUR, ne);
        }
      }

      word.start = round3(ns);
      word.end = round3(ne);
      d.movedNeighbor = movedNeighbor;
      d.rec.el.classList.add("dragging");
      this.positionWord(d.rec, zoom, true);
      var nrec = movedNeighbor ? this.wordEls.get(movedNeighbor.id) : null;
      if (nrec) this.positionWord(nrec, zoom, true);
      this.layoutLineMarkers(line);
      this.onWordTimeChange(word, line);

      // 到达视口边缘时按帧自动滚动（视口矩形在拖拽开始时缓存，避免每帧强制布局）
      if (e.clientX > d.viewRight - 26) this._autoScrollDir = 1;
      else if (e.clientX < d.viewLeft + 26) this._autoScrollDir = -1;
      else this._autoScrollDir = 0;
    }

    onDragUp() {
      if (!this.drag) return;
      if (this._dragPending) {
        var pending = this._dragPending;
        this._dragPending = null;
        this.applyDrag(pending);
      }
      if (this._dragRaf) {
        cancelAnimationFrame(this._dragRaf);
        this._dragRaf = 0;
      }
      this._autoScrollDir = 0;
      var d = this.drag;
      this.drag = null;
      window.removeEventListener("pointermove", this.boundMove);
      window.removeEventListener("pointerup", this.boundUp);
      window.removeEventListener("pointercancel", this.boundUp);
      d.rec.el.classList.remove("dragging");
      document.body.style.cursor = "";
      if (d.moved) {
        d.rec.lastTap = 0;
        var touched = [d.rec.item.word];
        if (d.movedNeighbor) touched.push(d.movedNeighbor);
        this.updateWordTitle(d.rec);
        if (d.movedNeighbor) {
          var nrec = this.wordEls.get(d.movedNeighbor.id);
          if (nrec) this.updateWordTitle(nrec);
        }
        this.onManualTiming(touched);
        this.onCommit();
        this.following = true;
      } else {
        d.rec.lastTap = Date.now();
      }
      this.markScrolling();
      this.requestBg();
    }

    snapTime(t, excludeId, excludeId2, excludeLineId) {
      var st = this.getState();
      var zoom = st.zoom;
      var tol = 7 / zoom;
      var best = null;
      var bestDist = tol;
      var consider = (v) => {
        if (!isFinite(v)) return;
        var dist = Math.abs(v - t);
        if (dist < bestDist) { bestDist = dist; best = v; }
      };
      st.project.lines.forEach((line) => {
        if (excludeLineId && line.id === excludeLineId) return;
        (line.words || []).forEach((w) => {
          if (w.id === excludeId || w.id === excludeId2) return;
          consider(w.start);
          consider(w.end);
        });
      });
      consider(st.playhead);
      if (best != null) return best;
      return Math.round(t * 100) / 100;
    }

    /* ---------------- 空白区点击 / 拖拽定位 ---------------- */

    timeAtClientX(clientX) {
      var st = this.getState();
      var rect = this._scrubRect || this.scroller.getBoundingClientRect();
      var x = clientX - rect.left + this._scrollLeft;
      var max = Math.max(0, st.duration || 0);
      return clamp(x / st.zoom, 0, max);
    }

    startScrub(e) {
      if (e.button !== 0) return;
      e.preventDefault();
      this._scrubRect = this._viewRect || this.scroller.getBoundingClientRect();
      this.onSeek(this.timeAtClientX(e.clientX));
      window.addEventListener("pointermove", this.boundScrubMove, { passive: false });
      window.addEventListener("pointerup", this.boundScrubUp);
    }

    onScrubMove(e) {
      e.preventDefault();
      this.onSeek(this.timeAtClientX(e.clientX));
    }

    onScrubUp() {
      this._scrubRect = null;
      window.removeEventListener("pointermove", this.boundScrubMove);
      window.removeEventListener("pointerup", this.boundScrubUp);
    }

    /* ---------------- 行内文字编辑 ---------------- */

    editWordInline(wordId) {
      this.closeEditor(false);
      var rec = this.wordEls.get(wordId);
      if (!rec) return;
      var st = this.getState();
      var word = rec.item.word;
      var input = document.createElement("input");
      input.type = "text";
      input.className = "word-editor";
      input.value = word.text || "";
      input.maxLength = 120;
      var w = Math.max(112, Math.min(300, (word.end - word.start) * st.zoom + 32));
      input.style.width = w + "px";
      input.style.left = word.start * st.zoom + "px";
      input.style.top = Math.max(2, this.laneTop + rec.item.row * ROW_H + LANE_PAD - 40) + "px";
      this.content.appendChild(input);
      this._editor = input;
      var self = this;
      var done = false;
      var commit = function () {
        if (done) return;
        done = true;
        var value = input.value;
        self.closeEditor(false);
        self.onWordTextCommit(rec.item.line.id, word.id, value);
      };
      input.addEventListener("keydown", function (e) {
        e.stopPropagation();
        if (e.key === "Enter") { e.preventDefault(); commit(); }
        else if (e.key === "Escape") { e.preventDefault(); done = true; self.closeEditor(false); }
      });
      input.addEventListener("blur", commit);
      requestAnimationFrame(function () {
        input.focus();
        input.select();
      });
    }

    closeEditor(commit) {
      if (!this._editor) return;
      var input = this._editor;
      this._editor = null;
      input.remove();
    }

    /* ---------------- 背景绘制 ---------------- */

    requestBg() {
      if (this._bgRaf) return;
      this._bgRaf = requestAnimationFrame(() => {
        this._bgRaf = 0;
        this.drawBackground();
      });
    }

    drawBackground() {
      var w = this.root.clientWidth;
      var h = this.root.clientHeight;
      if (!w || !h) return;
      var dpr = window.devicePixelRatio || 1;
      var canvas = this.bgCanvas;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      var ctx = canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      var st = this.getState();
      var zoom = st.zoom;
      var scroll = this._scrollLeft;
      var project = st.project;
      var duration = Math.max(st.duration || 0, this.extent(project) + 2, 12);

      // ----- 标尺背景 -----
      var rulerGrad = ctx.createLinearGradient(0, 0, 0, RULER_H);
      rulerGrad.addColorStop(0, "rgba(14, 24, 28, 0.98)");
      rulerGrad.addColorStop(1, "rgba(10, 18, 21, 0.82)");
      ctx.fillStyle = rulerGrad;
      ctx.fillRect(0, 0, w, RULER_H);
      ctx.strokeStyle = "rgba(255,255,255,0.1)";
      ctx.beginPath();
      ctx.moveTo(0, RULER_H - 0.5);
      ctx.lineTo(w, RULER_H - 0.5);
      ctx.stroke();

      // ----- 时间刻度 -----
      var steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 20, 30, 60, 120];
      var step = steps[steps.length - 1];
      for (var si = 0; si < steps.length; si++) {
        if (steps[si] * zoom >= 88) { step = steps[si]; break; }
      }
      var t0 = scroll / zoom;
      var t1 = (scroll + w) / zoom;
      var minor = step / 5;

      ctx.font = "12px \"Cascadia Mono\", ui-monospace, SFMono-Regular, Consolas, monospace";
      ctx.textBaseline = "alphabetic";

      var firstMinor = Math.floor(t0 / minor) * minor;
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var mt = firstMinor; mt <= t1; mt += minor) {
        var mx = Math.round(mt * zoom - scroll) + 0.5;
        if (mx < -2 || mx > w + 2) continue;
        ctx.moveTo(mx, RULER_H - 5);
        ctx.lineTo(mx, RULER_H);
      }
      ctx.stroke();

      var firstMajor = Math.ceil(t0 / step) * step;
      for (var tt = firstMajor; tt <= t1 + step; tt += step) {
        var x = tt * zoom - scroll;
        if (x < -30 || x > w + 30) continue;
        var px = Math.round(x) + 0.5;
        ctx.strokeStyle = "rgba(255,255,255,0.17)";
        ctx.beginPath();
        ctx.moveTo(px, RULER_H - 10);
        ctx.lineTo(px, RULER_H);
        ctx.stroke();

        ctx.strokeStyle = "rgba(255,255,255,0.05)";
        ctx.beginPath();
        ctx.moveTo(px, RULER_H);
        ctx.lineTo(px, h);
        ctx.stroke();

        ctx.fillStyle = "rgba(226, 234, 231, 0.84)";
        ctx.fillText(rulerLabel(tt, step), x + 6, 18);
      }

      // 节拍网格
      var bpm = Number(st.bpm) || 0;
      if (st.showGrid && bpm > 0) {
        var beatPeriod = 60 / bpm;
        var beatOffset = Number(st.beatOffset) || 0;
        beatOffset = beatOffset % beatPeriod;
        if (beatOffset < 0) beatOffset += beatPeriod;
        var firstBeat = Math.ceil((t0 - beatOffset) / beatPeriod);
        var lastBeat = Math.floor((t1 - beatOffset) / beatPeriod);
        ctx.save();
        for (var bi = firstBeat; bi <= lastBeat; bi++) {
          var bt = beatOffset + bi * beatPeriod;
          var bx = Math.round(bt * zoom - scroll) + 0.5;
          if (bx < -2 || bx > w + 2) continue;
          var isBar = ((bi % 4) + 4) % 4 === 0;
          ctx.strokeStyle = isBar ? "rgba(46, 196, 182, 0.22)" : "rgba(46, 196, 182, 0.085)";
          ctx.lineWidth = isBar ? 1.5 : 1;
          ctx.beginPath();
          ctx.moveTo(bx, RULER_H);
          ctx.lineTo(bx, h);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 轨道区域
      var laneY = this.laneTop;
      var laneH = this.laneH;
      ctx.fillStyle = "rgba(255,255,255,0.022)";
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      roundRect(ctx, 0, laneY, w, laneH, 10);
      ctx.fill();
      ctx.stroke();

      // ----- 幽灵空白 -----
      var gaps = this.computeGaps(project, duration);
      if (gaps.length) {
        this.ensureHatch(ctx);
        for (var g = 0; g < gaps.length; g++) {
          var gap = gaps[g];
          var gx0 = gap[0] * zoom - scroll;
          var gx1 = gap[1] * zoom - scroll;
          if (gx1 < 0 || gx0 > w) continue;
          var x0 = Math.max(0, gx0);
          var x1 = Math.min(w, gx1);
          ctx.save();
          ctx.beginPath();
          roundRect(ctx, x0, laneY + 4, Math.max(1, x1 - x0), laneH - 8, 7);
          ctx.clip();
          ctx.fillStyle = this._hatch;
          ctx.fillRect(x0, laneY + 4, x1 - x0, laneH - 8);
          ctx.restore();

          ctx.save();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
          ctx.setLineDash([4, 4]);
          roundRect(ctx, x0 + 0.5, laneY + 4.5, Math.max(1, x1 - x0 - 1), laneH - 9, 7);
          ctx.stroke();
          ctx.restore();

          if (x1 - x0 > 72) {
            var gd = gap[1] - gap[0];
            var label = (gap[0] <= 0.01 ? "前奏留白 " : "留白 ") + gd.toFixed(2) + "s";
            ctx.font = "10.5px ui-monospace, SFMono-Regular, Consolas, monospace";
            ctx.fillStyle = "rgba(196, 210, 207, 0.55)";
            ctx.textAlign = "center";
            ctx.fillText(label, (x0 + x1) / 2, laneY + laneH / 2 + 3);
            ctx.textAlign = "start";
          }
        }
      }

      // ----- 波形 -----
      var peaks = this.getPeaks ? this.getPeaks() : null;
      if (peaks && peaks.data && peaks.data.length) {
        // 静态波形作为更大的背景层，不再被单行字块高度压扁
        var waveCenter = laneY + laneH / 2;
        var maxUp = Math.max(20, waveCenter - RULER_H - 10);
        var maxDown = Math.max(20, h - waveCenter - 10);
        var waveAmp = Math.min(h * 0.36, 240, maxUp, maxDown);
        this.drawWaveform(ctx, w, waveCenter - waveAmp, waveAmp * 2, scroll, zoom, peaks.data, peaks.rate);
      } else {
        ctx.strokeStyle = "rgba(46, 196, 182, 0.14)";
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.moveTo(0, laneY + laneH / 2 + 0.5);
        ctx.lineTo(w, laneY + laneH / 2 + 0.5);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    drawWaveform(ctx, w, top, h, scroll, zoom, data, rate) {
      var center = top + h / 2;
      var amp = Math.min(h / 2 - 8, 220);
      if (amp < 4) amp = 4;
      var grad = ctx.createLinearGradient(0, center - amp, 0, center + amp);
      grad.addColorStop(0, "rgba(46, 196, 182, 0.085)");
      grad.addColorStop(0.5, "rgba(46, 196, 182, 0.17)");
      grad.addColorStop(1, "rgba(46, 196, 182, 0.085)");
      ctx.fillStyle = grad;
      for (var x = 0; x < w; x++) {
        var ta = (scroll + x) / zoom;
        var tb = (scroll + x + 1) / zoom;
        var i0 = Math.floor(ta * rate);
        var i1 = Math.max(i0 + 1, Math.ceil(tb * rate));
        var m = 0;
        if (i1 > 0 && i0 < data.length) {
          var from = Math.max(0, i0);
          var to = Math.min(data.length, i1);
          for (var i = from; i < to; i++) if (data[i] > m) m = data[i];
        }
        var hh = Math.max(0.6, m * amp);
        ctx.fillRect(x, center - hh, 1, hh * 2);
      }
      ctx.strokeStyle = "rgba(46, 196, 182, 0.17)";
      ctx.beginPath();
      ctx.moveTo(0, center + 0.5);
      ctx.lineTo(w, center + 0.5);
      ctx.stroke();
    }

    ensureHatch(ctx) {
      if (this._hatch) return;
      var c = document.createElement("canvas");
      c.width = 10;
      c.height = 10;
      var hc = c.getContext("2d");
      hc.strokeStyle = "rgba(255,255,255,0.08)";
      hc.lineWidth = 1;
      hc.beginPath();
      hc.moveTo(-2, 8);
      hc.lineTo(8, -2);
      hc.moveTo(2, 12);
      hc.lineTo(12, 2);
      hc.stroke();
      this._hatch = ctx.createPattern(c, "repeat");
    }

    computeGaps(project, duration) {
      var words = [];
      (project.lines || []).forEach(function (line) {
        (line.words || []).forEach(function (w) { words.push(w); });
      });
      if (!words.length) return [];
      words.sort(function (a, b) { return a.start - b.start; });
      var gaps = [];
      var prevEnd = 0;
      for (var i = 0; i < words.length; i++) {
        var w = words[i];
        if (w.start - prevEnd > 0.06) gaps.push([prevEnd, w.start]);
        if (w.end > prevEnd) prevEnd = w.end;
      }
      if (duration > 1 && duration - prevEnd > 0.1) gaps.push([prevEnd, duration]);
      return gaps;
    }

    /* ---------------- 频谱背景 ---------------- */

    drawSpectrum(data) {
      var w = this.root.clientWidth;
      var h = this.root.clientHeight;
      if (!w || !h) return;
      var dpr = window.devicePixelRatio || 1;
      var canvas = this.fxCanvas;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      var ctx = canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (!data || !data.length) {
        this.levels = [];
        return;
      }

      var laneTop = this.laneTop;
      var laneH = this.laneH;
      var center = laneTop + laneH / 2;
      var maxH = Math.min(132, Math.max(76, laneH * 0.5 + 48));
      var bars = Math.max(26, Math.floor(w / 22));
      if (this.levels.length !== bars) {
        this.levels = new Array(bars).fill(0);
      }

      var n = data.length;
      var grad = ctx.createLinearGradient(0, center - maxH, 0, center + maxH);
      grad.addColorStop(0, "rgba(46, 196, 182, 0.2)");
      grad.addColorStop(0.5, "rgba(46, 196, 182, 0.28)");
      grad.addColorStop(1, "rgba(46, 196, 182, 0.2)");
      ctx.fillStyle = grad;

      for (var i = 0; i < bars; i++) {
        var idx = Math.floor(Math.pow(i / bars, 1.7) * (n * 0.72));
        var v = (data[idx] || 0) / 255;
        this.levels[i] += (v - this.levels[i]) * 0.32;
        var bh = Math.max(1, this.levels[i] * maxH);
        var bw = Math.max(2, w / bars - 5);
        var bx = i * (w / bars) + 2;
        roundRect(ctx, bx, center - bh, bw, bh * 2, 2);
        ctx.fill();
      }
    }

    clearSpectrum() {
      if (!this.fxCanvas) return;
      var ctx = this.fxCanvas.getContext("2d");
      var dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, this.root.clientWidth, this.root.clientHeight);
      this.levels = [];
    }

    /* ---------------- 工具 ---------------- */

    lineStart(line) {
      var min = Infinity;
      (line.words || []).forEach(function (w) { if (w.start < min) min = w.start; });
      if (!isFinite(min)) return line.anchor != null ? line.anchor : 0;
      return min;
    }

    lineEnd(line) {
      var max = 0;
      (line.words || []).forEach(function (w) { if (w.end > max) max = w.end; });
      return max;
    }

    lineText(line) {
      return window.LyricFormats.joinWords(line.words || []);
    }

    extent(project) {
      var max = 0;
      (project.lines || []).forEach(function (line) {
        (line.words || []).forEach(function (w) {
          if (w.end > max) max = w.end;
        });
      });
      return max;
    }

    timeLabel(sec) {
      var m = Math.floor(sec / 60);
      var s = sec % 60;
      var ss = s.toFixed(2);
      if (s < 10) ss = "0" + ss;
      return m + ":" + ss;
    }

    getWordRect(wordId) {
      var rec = this.wordEls.get(wordId);
      if (!rec) return null;
      return rec.el.getBoundingClientRect();
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  window.Timeline = Timeline;
})();
