/* =========================================================
   LyricFlow · 应用逻辑
   ========================================================= */
(function () {
  "use strict";

  var F = window.LyricFormats;
  var engine = new window.AudioEngine();
  var timeline = null;

  var $ = function (id) { return document.getElementById(id); };
  var state = {
    project: { title: "", artist: "", lines: [] },
    zoom: 90,
    playhead: 0,
    selection: { lineId: null, wordId: null },
    playing: false,
    spectrum: true,
    showPlayhead: true,
    showLyrics: true,
    romaji: false,
    bpm: 0,
    beatOffset: 0,
    showGrid: true,
    detecting: false,
    loopLine: false,
    volume: 0.85,
    muted: false,
    metronome: false,
    metronomeVolume: 0.5,
    audioName: "",
    lyricsName: ""
  };

  var idSeq = 1;
  var history = [];
  var histIdx = -1;
  var saveTimer = null;
  var rafId = 0;
  var clickTimesCache = null;
  var clickScheduledKeys = new Set();
  var clickNodes = [];
  var toastTimer = null;
  var progressDrag = null;
  var progressRect = null;
  var progressPending = null;
  var progressRaf = 0;
  var dragDepth = 0;
  var restoredFromSession = false;
  var alignCache = null;
  var corrRunning = false;
  var corrCancel = false;
  var reviewList = [];
  var modalReturnFocus = null;
  var modalSeq = 0;
  var modalCloseTimer = 0;
  var menuCloseTimer = 0;
  var ICON_CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
  var hqBase = ((location.protocol === "http:" || location.protocol === "https:") && location.port === "8765")
    ? ""
    : "http://127.0.0.1:8765";
  var hqReady = false;
  var hqInfo = null;
  var hqChecking = null;
  var hqCheckedAt = 0;

  var els = {};

  /* =========================================================
     基础工具
     ========================================================= */

  function setTip(target, text) {
    if (!target) return;
    if (window.LyricUI && window.LyricUI.setTip) window.LyricUI.setTip(target, text);
    else target.title = text;
  }

  function paintRange(input) {
    if (input && window.LyricUI && window.LyricUI.paintRange) window.LyricUI.paintRange(input);
  }

  function makeCloseBtn() {
    var btn = document.createElement("button");
    btn.className = "icon-btn small";
    btn.title = "关闭";
    btn.setAttribute("aria-label", "关闭");
    btn.innerHTML = ICON_CLOSE;
    return btn;
  }

  function uid(prefix) {
    idSeq += 1;
    return prefix + "_" + Date.now().toString(36).slice(-4) + idSeq.toString(36);
  }

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function round3(v) { return Math.round(v * 1000) / 1000; }
  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  function formatClock(sec) {
    sec = Math.max(0, Number(sec) || 0);
    var m = Math.floor(sec / 60);
    var s = sec - m * 60;
    var ss = s.toFixed(2);
    if (s < 10) ss = "0" + ss;
    return pad2(m) + ":" + ss;
  }

  function formatDurationText(sec) {
    sec = Math.max(0, Number(sec) || 0);
    var m = Math.floor(sec / 60);
    var s = Math.round(sec % 60);
    return m + " 分 " + pad2(s) + " 秒";
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function allWords() {
    var out = [];
    (state.project.lines || []).forEach(function (line) {
      (line.words || []).forEach(function (w) { out.push(w); });
    });
    return out;
  }

  function extent(project) {
    var max = 0;
    (project.lines || []).forEach(function (line) {
      (line.words || []).forEach(function (w) {
        if (w.end > max) max = w.end;
      });
    });
    return max;
  }

  function songEnd() {
    return Math.max(engine.ready ? engine.duration : 0, extent(state.project));
  }

  function progressDuration() {
    return engine.ready ? engine.duration : extent(state.project);
  }

  function lineStart(line) {
    var min = Infinity;
    (line.words || []).forEach(function (w) { if (w.start < min) min = w.start; });
    if (!isFinite(min)) return line.anchor != null ? line.anchor : 0;
    return min;
  }

  function lineEnd(line) {
    var max = 0;
    (line.words || []).forEach(function (w) { if (w.end > max) max = w.end; });
    return max;
  }

  function lineText(line) {
    return F.joinWords((line.words || []).filter(function (w) { return String(w.text || "").trim(); }));
  }

  function orderedLines() {
    return state.project.lines.slice().sort(function (a, b) {
      return lineStart(a) - lineStart(b);
    });
  }

  function lineNumber(line) {
    if (!line) return 0;
    var arr = orderedLines();
    for (var i = 0; i < arr.length; i++) if (arr[i].id === line.id) return i + 1;
    return 0;
  }

  function findLine(lineId) {
    for (var i = 0; i < state.project.lines.length; i++) {
      if (state.project.lines[i].id === lineId) return state.project.lines[i];
    }
    return null;
  }

  function findWord(wordId) {
    for (var i = 0; i < state.project.lines.length; i++) {
      var line = state.project.lines[i];
      for (var j = 0; j < line.words.length; j++) {
        if (line.words[j].id === wordId) {
          return { line: line, word: line.words[j], index: j };
        }
      }
    }
    return null;
  }

  function currentWord() {
    if (!state.selection.wordId) return null;
    return findWord(state.selection.wordId);
  }

  function currentLine() {
    if (state.selection.lineId) {
      var byId = findLine(state.selection.lineId);
      if (byId) return byId;
    }
    var rec = currentWord();
    return rec ? rec.line : null;
  }

  function lineAt(time) {
    var found = null;
    orderedLines().forEach(function (line) {
      var s = lineStart(line);
      var e = lineEnd(line);
      if (time >= s - 0.02 && time <= e + 0.02) found = line;
    });
    return found;
  }

  function sanitizeProject(raw) {
    var out = {
      title: String(raw && raw.title ? raw.title : ""),
      artist: String(raw && raw.artist ? raw.artist : ""),
      lines: []
    };
    var lines = raw && Array.isArray(raw.lines) ? raw.lines : [];
    lines.forEach(function (line) {
      if (!line || typeof line !== "object") return;
      var words = [];
      var rawWords = Array.isArray(line.words) ? line.words : [];
      rawWords.forEach(function (w) {
        if (!w || typeof w !== "object") return;
        var s = Number(w.start);
        var e = Number(w.end);
        if (!isFinite(s)) s = 0;
        if (!isFinite(e) || e <= s + 0.005) e = s + 0.2;
        var item = {
          id: w.id || uid("w"),
          text: String(w.text == null ? "" : w.text),
          start: Math.max(0, round3(s)),
          end: Math.max(0.02, round3(e))
        };
        if (w.locked) item.locked = true;
        if (w.manual) item.manual = true;
        var c = Number(w.conf != null ? w.conf : w.confidence);
        if (isFinite(c)) item.conf = round3(clamp(c, 0, 1));
        words.push(item);
      });
      words.sort(function (a, b) { return a.start - b.start; });
      if (!words.length) return;
      out.lines.push({
        id: line.id || uid("l"),
        part: String(line.part || ""),
        words: words
      });
    });
    return out;
  }

  /* =========================================================
     历史
     ========================================================= */

  function snapshot() {
    return JSON.stringify(state.project);
  }

  function pushHistory() {
    clickTimesCache = null;
    var snap = snapshot();
    if (histIdx >= 0 && history[histIdx] === snap) {
      updateHistoryButtons();
      scheduleSave();
      return;
    }
    history = history.slice(0, histIdx + 1);
    history.push(snap);
    if (history.length > 100) history.shift();
    histIdx = history.length - 1;
    updateHistoryButtons();
    scheduleSave();
  }

  function resetHistory() {
    clickTimesCache = null;
    history = [snapshot()];
    histIdx = 0;
    updateHistoryButtons();
  }

  function applyHistory(index) {
    var parsed;
    try { parsed = JSON.parse(history[index]); } catch (e) { return; }
    state.project = sanitizeProject(parsed);
    if (!findLine(state.selection.lineId)) state.selection = { lineId: null, wordId: null };
    if (state.selection.wordId && !findWord(state.selection.wordId)) state.selection.wordId = null;
    histIdx = index;
    updateHistoryButtons();
    renderAll();
    scheduleSave();
  }

  function undo() {
    if (histIdx > 0) applyHistory(histIdx - 1);
    else toast("没有可撤销的操作");
  }

  function redo() {
    if (histIdx < history.length - 1) applyHistory(histIdx + 1);
    else toast("没有可重做的操作");
  }

  function updateHistoryButtons() {
    els.btnUndo.disabled = histIdx <= 0;
    els.btnRedo.disabled = histIdx >= history.length - 1;
  }

  function commit() {
    pushHistory();
    updateStatsUI();
  }

  /* =========================================================
     渲染与 UI 同步
     ========================================================= */

  function renderAll() {
    timeline.render();
    updateEmptyState();
    updateProjectMeta();
    updateProgressUI(state.playhead);
    refreshInspector();
    updateZoomUI();
    updateBpmUI();
    updatePlaybackUI();
    updateMuteUI();
    updateSettingsUI();
    updateDocumentTitle();
    updateReviewUI();
  }

  function updateEmptyState() {
    var empty = state.project.lines.length === 0 && !engine.ready;
    els.emptyState.classList.toggle("hidden", !empty);
  }

  function updateProjectMeta() {
    if (document.activeElement !== els.projectTitle) {
      els.projectTitle.value = state.project.title || "";
    }
    els.projectAudio.textContent = engine.ready
      ? (state.audioName || engine.name || "已载入音频")
      : "未载入音频";
    var lines = state.project.lines.length;
    var words = allWords().filter(function (w) { return String(w.text || "").trim(); }).length;
    els.projectCount.textContent = lines + " 行 · " + words + " 字";
  }

  function updateDocumentTitle() {
    var t = state.project.title || (state.audioName ? state.audioName.replace(/\.[^.]+$/, "") : "") || "逐字歌词工作台";
    document.title = "LyricFlow · " + t;
  }

  function updateZoomUI() {
    els.zoom.value = String(Math.round(state.zoom));
    els.zoomLabel.textContent = String(Math.round(state.zoom));
    paintRange(els.zoom);
  }

  function updateBpmUI() {
    if (document.activeElement !== els.bpmInput) {
      els.bpmInput.value = state.bpm > 0 ? state.bpm.toFixed(1) : "";
    }
    els.btnDetect.disabled = !engine.ready || state.detecting;
    els.btnGrid.disabled = !(state.bpm > 0);
  }

  function detectBeats(manual) {
    if (state.detecting) return;
    if (!engine.ready) {
      if (manual) toast("请先载入音频，或手动输入 BPM");
      return;
    }
    state.detecting = true;
    updateBpmUI();
    if (manual) toast("正在识别节拍…", null, 1500);
    setTimeout(function () {
      var result = null;
      try {
        result = window.BeatDetect ? window.BeatDetect.detect(engine.buffer) : null;
      } catch (e) {
        result = null;
      }
      state.detecting = false;
      if (result && result.bpm > 0) {
        state.bpm = result.bpm;
        state.beatOffset = result.offset;
        state.showGrid = true;
        updateSettingsUI();
        updateBpmUI();
        timeline.render();
        scheduleSave();
        toast("识别到 " + result.bpm.toFixed(1) + " BPM", "success", 2200);
      } else {
        updateBpmUI();
        if (manual) toast("未能识别节拍，可手动输入 BPM", "error", 3000);
      }
    }, 30);
  }

  function applyManualBpm() {
    var v = Number(els.bpmInput.value);
    if (!isFinite(v) || v <= 0) {
      state.bpm = 0;
      state.beatOffset = 0;
      updateSettingsUI();
      updateBpmUI();
      timeline.render();
      scheduleSave();
      return;
    }
    v = clamp(v, 40, 240);
    state.bpm = Math.round(v * 10) / 10;
    state.beatOffset = state.beatOffset % (60 / state.bpm);
    state.showGrid = true;
    updateSettingsUI();
    updateBpmUI();
    timeline.render();
    scheduleSave();
    toast("BPM 已设置为 " + state.bpm.toFixed(1), null, 1600);
  }

  function updateSettingsUI() {
    els.btnSpectrum.classList.toggle("active", state.spectrum);
    setTip(els.btnSpectrum, state.spectrum ? "关闭频谱背景" : "开启频谱背景");
    els.btnSpectrum.setAttribute("aria-pressed", String(state.spectrum));
    els.btnPlayhead.classList.toggle("active", state.showPlayhead);
    setTip(els.btnPlayhead, state.showPlayhead ? "隐藏大播放头" : "显示大播放头");
    els.btnPlayhead.setAttribute("aria-pressed", String(state.showPlayhead));
    els.btnLyrics.classList.toggle("active", state.showLyrics);
    setTip(els.btnLyrics, state.showLyrics ? "隐藏滚动歌词" : "显示滚动歌词");
    els.btnLyrics.setAttribute("aria-pressed", String(state.showLyrics));
    els.btnRomaji.classList.toggle("active", state.romaji);
    setTip(els.btnRomaji, "显示 / 隐藏罗马音（含汉字的词读音不唯一，默认不显示）");
    els.btnRomaji.setAttribute("aria-pressed", String(state.romaji));
    els.btnGrid.classList.toggle("active", state.showGrid);
    setTip(els.btnGrid, state.showGrid ? "隐藏节拍网格" : "显示节拍网格");
    els.btnGrid.setAttribute("aria-pressed", String(state.showGrid));
    els.btnMetronome.classList.toggle("active", state.metronome);
    setTip(els.btnMetronome, state.metronome ? "关闭逐字节拍器" : "开启逐字节拍器");
    els.btnMetronome.setAttribute("aria-pressed", String(state.metronome));
    els.metronomeVolume.value = String(Math.round(state.metronomeVolume * 100));
    els.metronomeLabel.textContent = String(Math.round(state.metronomeVolume * 100));
    paintRange(els.metronomeVolume);
    document.querySelectorAll("#btn-loop-line, #btn-loop-line-insp").forEach(function (btn) {
      btn.classList.toggle("active", state.loopLine);
      btn.setAttribute("aria-pressed", String(state.loopLine));
    });
  }

  function updatePlaybackUI() {
    var playIco = els.btnPlay.querySelector(".ico-play");
    var pauseIco = els.btnPlay.querySelector(".ico-pause");
    playIco.classList.toggle("hidden", state.playing);
    pauseIco.classList.toggle("hidden", !state.playing);
    setTip(els.btnPlay, state.playing ? "暂停 (Space)" : "播放 (Space)");
    els.btnPlay.setAttribute("aria-label", state.playing ? "暂停" : "播放");
  }

  function updateMuteUI() {
    var muteIco = els.btnMute.querySelector(".ico-vol");
    var mutedIco = els.btnMute.querySelector(".ico-muted");
    var muted = state.muted || state.volume <= 0.001;
    muteIco.classList.toggle("hidden", muted);
    mutedIco.classList.toggle("hidden", !muted);
    setTip(els.btnMute, muted ? "取消静音 (M)" : "静音 (M)");
    els.btnMute.setAttribute("aria-label", muted ? "取消静音" : "静音");
    els.btnMute.setAttribute("aria-pressed", String(state.muted));
    els.volume.value = String(Math.round(state.volume * 100));
    paintRange(els.volume);
    els.volume.disabled = false;
    els.volLabel.textContent = String(Math.round(state.volume * 100));
    els.btnMute.classList.toggle("active", state.muted);
  }

  function updateStatsUI() {
    updateProjectMeta();
  }

  function updateProgressUI(time) {
    var pd = progressDuration();
    var ratio = pd > 0 ? clamp(time / pd, 0, 1) : 0;
    els.progressFill.style.width = (ratio * 100).toFixed(3) + "%";
    els.progressKnob.style.left = (ratio * 100).toFixed(3) + "%";
    els.progress.setAttribute("aria-valuenow", String(Math.round(ratio * 100)));
    els.progress.setAttribute("aria-valuetext", formatClock(time) + " / " + formatClock(pd));
    els.timeCurrent.textContent = formatClock(time);
    els.timeTotal.textContent = pd > 0 ? formatClock(pd) : "00:00.00";
  }

  /* =========================================================
     播放
     ========================================================= */

  function startTicker() {
    if (rafId) return;
    rafId = requestAnimationFrame(tick);
  }

  function stopTicker() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function tick() {
    rafId = 0;
    if (!state.playing) return;
    var t = engine.getTime();

    if (state.loopLine) {
      var loopLine = lineAt(t) || currentLine();
      if (loopLine) {
        var s = lineStart(loopLine);
        var e = lineEnd(loopLine);
        if (e > s + 0.08 && t >= e - 0.02) {
          state.playhead = s;
          engine.seek(s);
          resetClickTrack(s);
          timeline.updatePlayhead(s);
          updateProgressUI(s);
          if (state.spectrum) timeline.drawSpectrum(engine.getSpectrum());
          rafId = requestAnimationFrame(tick);
          return;
        }
      }
    }

    state.playhead = t;
    scheduleClickTrack(t, t + 1.0);
    timeline.updatePlayhead(t);
    updateProgressUI(t);

    if (state.spectrum) {
      var data = engine.getSpectrum();
      if (data) timeline.drawSpectrum(data);
    }

    if (engine.ready && t >= engine.duration - 0.015) {
      pausePlayback();
      state.playhead = engine.duration;
      timeline.updatePlayhead(state.playhead);
      updateProgressUI(state.playhead);
      return;
    }
    rafId = requestAnimationFrame(tick);
  }

  function startPlayback() {
    if (!engine.ready) {
      toast("请先载入音频，或点击「示例」体验");
      return;
    }
    if (state.playhead >= engine.duration - 0.03) state.playhead = 0;
    engine.play(state.playhead);
    state.playing = true;
    timeline.following = true;
    updatePlaybackUI();
    startTicker();
    resetClickTrack(state.playhead);
  }

  function pausePlayback() {
    if (!state.playing) return;
    engine.pause();
    state.playhead = engine.getTime();
    state.playing = false;
    stopClickNodes();
    stopTicker();
    timeline.updatePlayhead(state.playhead);
    timeline.clearSpectrum();
    updatePlaybackUI();
    updateProgressUI(state.playhead);
    scheduleSave();
  }

  function togglePlayback() {
    if (state.playing) pausePlayback();
    else startPlayback();
  }

  function stopPlayback() {
    engine.stop();
    state.playing = false;
    state.playhead = 0;
    stopClickNodes();
    stopTicker();
    timeline.updatePlayhead(0);
    timeline.clearSpectrum();
    updatePlaybackUI();
    updateProgressUI(0);
    timeline.following = true;
  }

  function collectClickTimes() {
    var arr = [];
    (state.project.lines || []).forEach(function (line) {
      (line.words || []).forEach(function (w) {
        var t = Number(w.start);
        if (isFinite(t) && t >= 0) arr.push(t);
      });
    });
    arr.sort(function (a, b) { return a - b; });
    var out = [];
    arr.forEach(function (t) {
      if (!out.length || t - out[out.length - 1] > 0.008) out.push(t);
    });
    return out;
  }

  function stopClickNodes() {
    clickNodes.forEach(function (n) {
      try { n.osc.onended = null; n.osc.stop(); } catch (e) { /* already stopped */ }
      try { n.osc.disconnect(); } catch (e) { /* noop */ }
      try { n.gain.disconnect(); } catch (e) { /* noop */ }
    });
    clickNodes = [];
  }

  function resetClickTrack(from) {
    stopClickNodes();
    clickTimesCache = collectClickTimes();
    clickScheduledKeys = new Set();
    if (state.playing && state.metronome) scheduleClickTrack(from, Number(from) + 1.0);
  }

  function scheduleClickTrack(from, to) {
    if (!state.metronome || state.metronomeVolume <= 0.001 || !state.playing || !engine.ready || !engine.ctx) return;
    if (!clickTimesCache) clickTimesCache = collectClickTimes();
    var nowSong = engine.getTime();
    var ctxNow = engine.ctx.currentTime;
    var lo = 0, hi = clickTimesCache.length;
    var lowTime = Number(from) - 0.04;
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      if (clickTimesCache[mid] < lowTime) lo = mid + 1;
      else hi = mid;
    }
    for (var i = lo; i < clickTimesCache.length; i++) {
      var t = clickTimesCache[i];
      if (t > to) break;
      var key = t.toFixed(3);
      if (clickScheduledKeys.has(key)) continue;
      clickScheduledKeys.add(key);
      var when = ctxNow + (t - nowSong);
      if (when < ctxNow + 0.003) when = ctxNow + 0.003;
      var node = engine.click(when);
      if (node) {
        clickNodes.push(node);
        node.osc.onended = function () {
          var idx = clickNodes.indexOf(node);
          if (idx >= 0) clickNodes.splice(idx, 1);
        };
      }
    }
    if (clickScheduledKeys.size > 2000) {
      clickScheduledKeys.forEach(function (k) {
        if (Number(k) < nowSong - 2) clickScheduledKeys.delete(k);
      });
    }
  }

  function toggleMetronome() {
    state.metronome = !state.metronome;
    if (!state.metronome) stopClickNodes();
    else if (state.playing) resetClickTrack(engine.getTime());
    updateSettingsUI();
    scheduleSave();
    toast(state.metronome ? "逐字节拍器：开" : "逐字节拍器：关");
  }

  function setMetronomeVolume(v) {
    state.metronomeVolume = clamp(Number(v) || 0, 0, 1);
    engine.setClickVolume(state.metronomeVolume);
    updateSettingsUI();
    scheduleSave();
  }

  function seekTo(time) {
    var max = engine.ready ? engine.duration : Math.max(extent(state.project), 0);
    var clamped = clamp(Number(time) || 0, 0, max || 0);
    state.playhead = clamped;
    if (engine.ready) engine.seek(clamped);
    if (state.playing) resetClickTrack(clamped);
    else stopClickNodes();
    timeline.updatePlayhead(clamped);
    updateProgressUI(clamped);
    if (state.playing) timeline.following = true;
  }

  function playLine(lineId) {
    var line = findLine(lineId);
    if (!line) return;
    var start = lineStart(line);
    seekTo(start);
    if (!engine.ready) {
      toast("载入音频后即可从本行开始播放");
      return;
    }
    if (state.playing) {
      engine.seek(start);
      timeline.following = true;
    } else {
      startPlayback();
    }
  }

  /* =========================================================
     选择
     ========================================================= */

  function selectWord(lineId, wordId) {
    state.selection = { lineId: lineId, wordId: wordId };
    timeline.updateSelection();
    refreshInspector();
    var rec = findWord(wordId);
    if (rec) timeline.ensureVisible(rec.word.start);
  }

  function selectLine(lineId) {
    var line = findLine(lineId);
    if (!line) return;
    state.selection = { lineId: lineId, wordId: null };
    timeline.updateSelection();
    refreshInspector();
    timeline.ensureVisible(lineStart(line));
  }

  function clearSelection() {
    state.selection = { lineId: null, wordId: null };
    timeline.updateSelection();
    refreshInspector();
  }

  function selectAdjacentLine(dir) {
    var arr = orderedLines();
    if (!arr.length) return;
    var cur = currentLine();
    var idx = cur ? arr.indexOf(cur) : -1;
    var next = idx === -1 ? (dir > 0 ? 0 : arr.length - 1) : clamp(idx + dir, 0, arr.length - 1);
    var line = arr[next];
    selectLine(line.id);
    seekTo(lineStart(line));
  }

  /* =========================================================
     编辑操作
     ========================================================= */

  function applyWordText(lineId, wordId, raw) {
    var rec = findWord(wordId);
    if (!rec) return;
    var line = rec.line;
    var word = rec.word;
    var index = rec.index;
    var tokens = F.tokenize(String(raw || ""));

    if (tokens.length === 0) {
      word.text = "";
      pushHistory();
      timeline.render();
      updateStatsUI();
      refreshInspector();
      return;
    }
    if (tokens.length === 1) {
      word.text = tokens[0];
      pushHistory();
      timeline.render();
      updateStatsUI();
      refreshInspector();
      return;
    }

    var dur = Math.max(0.05, word.end - word.start);
    var n = tokens.length;
    var replacement = tokens.map(function (tok, i) {
      return copyWordMeta(word, {
        id: i === 0 ? word.id : uid("w"),
        text: tok,
        start: round3(word.start + (dur * i) / n),
        end: round3(word.start + (dur * (i + 1)) / n)
      });
    });
    line.words.splice(index, 1, ...replacement);
    state.selection = { lineId: line.id, wordId: replacement[0].id };
    pushHistory();
    timeline.render();
    updateStatsUI();
    refreshInspector();
  }

  function splitSelectedWord() {
    var rec = currentWord();
    if (!rec) {
      toast("先选中一个字块");
      return;
    }
    var line = rec.line;
    var word = rec.word;
    var at = state.playhead;
    if (!(at > word.start + 0.04 && at < word.end - 0.04)) {
      at = (word.start + word.end) / 2;
    }
    at = round3(at);
    var nw = copyWordMeta(word, { id: uid("w"), text: "", start: at, end: word.end });
    word.end = at;
    line.words.splice(rec.index + 1, 0, nw);
    state.selection = { lineId: line.id, wordId: nw.id };
    pushHistory();
    timeline.render();
    updateStatsUI();
    refreshInspector();
    timeline.editWordInline(nw.id);
  }

  function insertWord(before) {
    var rec = currentWord();
    if (!rec) return;
    var line = rec.line;
    var word = rec.word;
    var mid = round3((word.start + word.end) / 2);
    var nw = copyWordMeta(word, { id: uid("w"), text: "", start: mid, end: word.end });
    if (before) {
      nw.start = word.start;
      nw.end = mid;
      word.start = mid;
      line.words.splice(rec.index, 0, nw);
    } else {
      word.end = mid;
      line.words.splice(rec.index + 1, 0, nw);
    }
    state.selection = { lineId: line.id, wordId: nw.id };
    pushHistory();
    timeline.render();
    updateStatsUI();
    refreshInspector();
    timeline.editWordInline(nw.id);
  }

  function nextWordInLine(line, word) {
    var sorted = line.words.slice().sort(function (a, b) { return a.start - b.start; });
    var idx = sorted.indexOf(word);
    return idx >= 0 && idx < sorted.length - 1 ? sorted[idx + 1] : null;
  }

  function toggleJoinNext() {
    var rec = currentWord();
    if (!rec) return;
    var line = rec.line;
    var word = rec.word;
    var sorted = line.words.slice().sort(function (a, b) { return a.start - b.start; });
    var idx = sorted.indexOf(word);
    var next = sorted[idx + 1];
    if (!next) return;
    var joined = Math.abs(word.end - next.start) <= 0.02;
    if (joined) {
      for (var i = idx + 1; i < sorted.length; i++) {
        sorted[i].start = round3(sorted[i].start + 0.1);
        sorted[i].end = round3(sorted[i].end + 0.1);
      }
      markManual(sorted.slice(idx + 1));
      toast("已在两个字之间留出 0.1s", null, 1600);
    } else {
      var gap = next.start - word.end;
      for (var j = idx + 1; j < sorted.length; j++) {
        sorted[j].start = round3(sorted[j].start - gap);
        sorted[j].end = round3(sorted[j].end - gap);
      }
      markManual(sorted.slice(idx + 1));
      toast("已吸附下一字", null, 1600);
    }
    pushHistory();
    timeline.render();
    updateStatsUI();
    refreshInspector();
  }

  function deleteWord(mode) {    var rec = currentWord();
    if (!rec) return;
    var line = rec.line;
    var word = rec.word;
    var index = rec.index;
    var byTime = line.words.slice().sort(function (a, b) { return a.start - b.start; });
    var timeIdx = byTime.indexOf(word);
    var prev = timeIdx > 0 ? byTime[timeIdx - 1] : null;
    var next = timeIdx >= 0 && timeIdx < byTime.length - 1 ? byTime[timeIdx + 1] : null;

    line.words.splice(index, 1);
    if (mode === "merge") {
      if (prev) prev.end = Math.max(prev.end, word.end);
      else if (next) next.start = Math.min(next.start, word.start);
      markManual([prev || next]);
    }

    if (!line.words.length) {
      var lineIdx = state.project.lines.indexOf(line);
      if (lineIdx >= 0) state.project.lines.splice(lineIdx, 1);
      state.selection = { lineId: null, wordId: null };
    } else {
      var target = prev || next || line.words[Math.min(index, line.words.length - 1)];
      state.selection = { lineId: line.id, wordId: target.id };
    }
    pushHistory();
    timeline.render();
    updateStatsUI();
    refreshInspector();
  }

  function deleteLine(lineId) {
    var line = findLine(lineId);
    if (!line) return;
    var idx = state.project.lines.indexOf(line);
    state.project.lines.splice(idx, 1);
    state.selection = { lineId: null, wordId: null };
    pushHistory();
    timeline.render();
    updateStatsUI();
    refreshInspector();
  }

  function deleteSelection() {
    if (currentWord()) deleteWord("merge");
    else if (state.selection.lineId) deleteLine(state.selection.lineId);
  }

  function nudgeSelected(delta) {
    var rec = currentWord();
    if (rec) {
      var word = rec.word;
      var d = Math.max(delta, -word.start);
      word.start = round3(word.start + d);
      word.end = round3(word.end + d);
      markManual([word]);
    } else {
      var line = currentLine();
      if (!line || !line.words.length) return;
      var min = Math.min.apply(null, line.words.map(function (w) { return w.start; }));
      var dl = Math.max(delta, -min);
      line.words.forEach(function (w) {
        w.start = round3(w.start + dl);
        w.end = round3(w.end + dl);
      });
      markManual(line.words);
    }
    pushHistory();
    timeline.render();
    updateStatsUI();
    refreshInspector();
  }

  function alignTokens(tokens, words, winStart, winEnd) {
    if (!words.length) {
      return F.distribute(tokens, winStart, Math.max(winStart + 0.5, winEnd)).map(function (w) {
        return { id: uid("w"), text: w.text, start: w.start, end: w.end };
      });
    }
    var oldTexts = words.map(function (w) { return w.text; });
    var pairs = lcsPairs(oldTexts, tokens);
    var slots = new Array(tokens.length).fill(null);
    var idByToken = new Array(tokens.length).fill(null);
    var metaByToken = new Array(tokens.length).fill(null);

    pairs.forEach(function (pair) {
      var w = words[pair[0]];
      slots[pair[1]] = { start: w.start, end: w.end };
      idByToken[pair[1]] = w.id;
      metaByToken[pair[1]] = { locked: !!w.locked, manual: !!w.manual, conf: isFinite(w.conf) ? w.conf : null };
    });

    if (!pairs.length) {
      return F.distribute(tokens, winStart, Math.max(winStart + 0.5, winEnd)).map(function (w) {
        return { id: uid("w"), text: w.text, start: w.start, end: w.end };
      });
    }

    var i = 0;
    while (i < tokens.length) {
      if (slots[i]) { i++; continue; }
      var a = i;
      while (a < tokens.length && !slots[a]) a++;
      var from = i === 0 ? winStart : slots[i - 1].end;
      var to = a < tokens.length ? slots[a].start : winEnd;
      var count = a - i;
      if (!(to > from + 0.01)) {
        // 没有现成空隙时，从相邻已匹配字块借用一小段时间
        var need = count * 0.1;
        if (a < tokens.length && slots[a]) {
          var nextSlot = slots[a];
          var nextDur = Math.max(0.05, nextSlot.end - nextSlot.start);
          var takeNext = Math.min(need, nextDur * 0.45);
          nextSlot.start = round3(nextSlot.start + takeNext);
          to = nextSlot.start;
          if (to <= from + 0.005) from = Math.max(0, to - Math.max(0.05, need));
        } else if (i > 0 && slots[i - 1]) {
          var prevSlot = slots[i - 1];
          var prevDur = Math.max(0.05, prevSlot.end - prevSlot.start);
          var takePrev = Math.min(need, prevDur * 0.45);
          prevSlot.end = round3(prevSlot.end - takePrev);
          from = prevSlot.end;
          if (to <= from + 0.005) to = from + Math.max(0.05, need);
        } else {
          to = from + Math.max(0.05, need);
        }
      }
      for (var k = i; k < a; k++) {
        slots[k] = {
          start: round3(from + ((to - from) * (k - i)) / count),
          end: round3(from + ((to - from) * (k - i + 1)) / count)
        };
      }
      i = a;
    }

    return tokens.map(function (tok, idx) {
      var s = slots[idx] || { start: winStart, end: winStart + 0.3 };
      var out = {
        id: idByToken[idx] || uid("w"),
        text: tok,
        start: round3(s.start),
        end: round3(Math.max(s.start + 0.02, s.end))
      };
      var meta = metaByToken[idx];
      if (meta) {
        if (meta.locked) out.locked = true;
        if (meta.manual) out.manual = true;
        if (meta.conf != null) out.conf = meta.conf;
      }
      return out;
    });
  }

  function lcsPairs(a, b) {
    var n = a.length, m = b.length;
    if (!n || !m) return [];
    var dp = [];
    for (var i = 0; i <= n; i++) dp.push(new Uint16Array(m + 1));
    for (i = n - 1; i >= 0; i--) {
      for (var j = m - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    var pairs = [];
    i = 0; j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) { pairs.push([i, j]); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
      else j++;
    }
    return pairs;
  }

  function applyLineText(line, text) {
    var tokens = F.tokenize(text);
    var words = line.words.slice().sort(function (a, b) { return a.start - b.start; });
    var winStart = words.length ? words[0].start : (line.anchor != null ? line.anchor : state.playhead);
    var winEnd = words.length ? words[words.length - 1].end : winStart + 2;

    if (!tokens.length) {
      line.words = [{ id: words[0] ? words[0].id : uid("w"), text: "", start: winStart, end: Math.max(winStart + 0.4, winEnd) }];
      state.selection = { lineId: line.id, wordId: line.words[0].id };
      return;
    }
    var aligned = alignTokens(tokens, words, winStart, Math.max(winStart + 0.4, winEnd));
    line.words = aligned;
    state.selection = { lineId: line.id, wordId: aligned[0].id };
  }

  function addLineAtPlayhead() {
    var t = clamp(state.playhead, 0, Math.max(0, songEnd()));
    var nextStart = Infinity;
    allWords().forEach(function (w) {
      if (w.start > t + 0.05 && w.start < nextStart) nextStart = w.start;
    });
    var end = Math.min(t + 2, nextStart - 0.02);
    if (!(end > t + 0.25)) end = t + Math.max(0.8, Math.min(2, songEnd() - t || 2));
    var line = {
      id: uid("l"),
      part: "",
      words: [{ id: uid("w"), text: "", start: round3(t), end: round3(end) }]
    };
    state.project.lines.push(line);
    state.selection = { lineId: line.id, wordId: line.words[0].id };
    pushHistory();
    timeline.render();
    updateStatsUI();
    refreshInspector();
    timeline.scrollToTime(t, 0.3);
    openLineEditor(line.id);
  }

  /* =========================================================
     智能修正
     ========================================================= */

  function copyWordMeta(from, to) {
    if (!from || !to) return to;
    if (from.locked) to.locked = true;
    if (from.manual) to.manual = true;
    if (isFinite(from.conf)) to.conf = from.conf;
    return to;
  }

  function markManual(words) {
    var touched = false;
    (words || []).forEach(function (w) {
      if (!w) return;
      if (w.locked) {
        if (w.conf !== 1) { w.conf = 1; touched = true; }
        return;
      }
      if (!w.manual) { w.manual = true; touched = true; }
      if (w.conf !== 1) { w.conf = 1; touched = true; }
    });
    if (!touched) return;
    refreshInspector();
    updateReviewUI();
    scheduleSave();
  }

  function reviewWords() {
    var out = [];
    (state.project.lines || []).forEach(function (line) {
      (line.words || []).forEach(function (w) {
        if (!String(w.text || "").trim()) return;
        if (w.locked || w.manual) return;
        if (w.conf != null && isFinite(w.conf) && w.conf < 0.5) {
          out.push({ line: line, word: w });
        }
      });
    });
    out.sort(function (a, b) { return a.word.start - b.word.start; });
    return out;
  }

  function updateReviewUI() {
    reviewList = reviewWords();
    if (!els.btnReview) return;
    els.btnReview.hidden = reviewList.length === 0;
    els.reviewCount.textContent = String(reviewList.length);
    setTip(els.btnReview, reviewList.length
      ? "跳到下一个待确认的字（共 " + reviewList.length + " 个）"
      : "没有待确认的字");
  }

  function reviewNext() {
    if (!reviewList.length) return;
    var rec = currentWord();
    var idx = -1;
    if (rec) {
      for (var i = 0; i < reviewList.length; i++) {
        if (reviewList[i].word.id === rec.word.id) { idx = i; break; }
      }
    }
    var next = reviewList[(idx + 1) % reviewList.length];
    selectWord(next.line.id, next.word.id);
    seekTo(next.word.start);
    timeline.scrollToTime(next.word.start, 0.34);
    var pos = ((idx + 1) % reviewList.length) + 1;
    toast("待确认 " + pos + "/" + reviewList.length + " · 拖动微调，或按 K 锁定为锚点", null, 2800);
  }

  function toggleWordLock() {
    var rec = currentWord();
    if (!rec) return;
    var w = rec.word;
    if (w.locked) {
      w.locked = false;
      w.manual = false;
      w.conf = null;
      toast("已解锁，可被智能修正改动", null, 1700);
    } else {
      w.locked = true;
      w.conf = 1;
      toast("已锁定为锚点，智能修正不会改动", "success", 2000);
    }
    commit();
    timeline.render();
    refreshInspector();
    updateReviewUI();
  }

  function toggleLineLock() {
    var line = currentLine();
    if (!line) return;
    var words = (line.words || []).filter(function (w) { return String(w.text || "").trim(); });
    if (!words.length) return;
    var allLocked = words.every(function (w) { return w.locked; });
    words.forEach(function (w) {
      if (allLocked) {
        w.locked = false;
        w.manual = false;
        w.conf = null;
      } else {
        w.locked = true;
        w.conf = 1;
      }
    });
    commit();
    timeline.render();
    refreshInspector();
    updateReviewUI();
    toast(allLocked ? "已解锁本行" : "已锁定本行 " + words.length + " 字为锚点", "success", 2200);
  }

  function anchorCounts() {
    var locked = 0, manual = 0;
    allWords().forEach(function (w) {
      if (!String(w.text || "").trim()) return;
      if (w.locked) locked++;
      else if (w.manual) manual++;
    });
    return { locked: locked, manual: manual };
  }

  function updateLockReadout(word) {
    if (!els.inspConf) return;
    if (word.locked) {
      els.btnLockWord.textContent = "已锁定";
      els.btnLockWord.classList.add("active");
      setTip(els.btnLockWord, "点击解锁（解锁后可被智能修正改动）");
      els.inspConf.textContent = "锚点 · 修正时保持不动";
      els.inspConf.className = "conf-readout anchor";
    } else {
      els.btnLockWord.textContent = "锁定时间";
      els.btnLockWord.classList.remove("active");
      setTip(els.btnLockWord, "锁定后智能修正不会改动这个字的时间 (K)");
      if (word.manual) {
        els.inspConf.textContent = "手动校准 · 作为锚点";
        els.inspConf.className = "conf-readout anchor";
      } else if (word.conf != null && isFinite(word.conf)) {
        var pct = Math.round(word.conf * 100);
        els.inspConf.textContent = (word.conf < 0.5 ? "待确认 " : "置信度 ") + pct + "%";
        els.inspConf.className = "conf-readout " + (word.conf < 0.5 ? "low" : (word.conf < 0.7 ? "mid" : "high"));
      } else {
        els.inspConf.textContent = "未智能修正";
        els.inspConf.className = "conf-readout";
      }
    }
  }

  function checkHQ(force) {
    if (!force && hqCheckedAt && Date.now() - hqCheckedAt < 8000) return Promise.resolve(hqReady);
    if (hqChecking) return hqChecking;
    hqChecking = new Promise(function (resolve) {
      var ctrl = window.AbortController ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 1200);
      fetch(hqBase + "/api/ping", { cache: "no-store", signal: ctrl ? ctrl.signal : undefined })
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (info) {
          hqReady = !!(info && info.ok);
          hqInfo = info;
        })
        .catch(function (err) {
          hqReady = false;
          hqInfo = { error: err && err.message ? err.message : String(err) };
        })
        .then(function () {
          clearTimeout(timer);
          hqCheckedAt = Date.now();
          hqChecking = null;
          if (els.btnCorrect) {
            setTip(els.btnCorrect, hqReady
              ? "智能修正逐字时间（本地高精度引擎已连接）"
              : "智能修正逐字时间（未连接本地引擎，可使用浏览器快速版）");
            els.btnCorrect.classList.toggle("hq-online", hqReady);
            els.btnCorrect.classList.toggle("hq-offline", !hqReady);
          }
          resolve(hqReady);
        });
    });
    return hqChecking;
  }

  function openCorrectionModal(scope) {
    if (corrRunning) return;
    if (!engine.ready) {
      toast("智能修正需要音频：请先载入歌曲", "error", 3200);
      return;
    }
    if (!state.project.lines.length) {
      toast("还没有歌词，先载入或新增一行", "error", 2600);
      return;
    }
    var line = currentLine();
    var useLine = scope === "line";
    if (useLine && !line) {
      toast("先在时间轴上选中一行", "error", 2200);
      return;
    }
    var counts = anchorCounts();

    var modal = el("div", "modal corr-modal");
    var head = el("div", "modal-head");
    var titles = el("div");
    titles.appendChild(el("h2", null, useLine ? "智能修正第 " + lineNumber(line) + " 行" : "智能修正逐字时间"));
    titles.appendChild(el("div", "sub", "按人声起音校准每个字的起点，保持你已校准的部分"));
    head.appendChild(titles);
    var closeBtn = makeCloseBtn();
    closeBtn.title = "关闭";
    closeBtn.addEventListener("click", closeModal);
    head.appendChild(closeBtn);

    var body = el("div", "modal-body");
    var lead = el("p", "corr-lead");
    lead.innerHTML = "用逐行音频证据校准每个字的起点。支持<b>浏览器快速分析</b>与<b>本地高精度 CTC</b>；修正结果会先显示<b>逐行预览</b>，勾选后再应用。锁定或手动校准过的字会作为锚点保持不动。";
    body.appendChild(lead);

    var anchorRow = el("div", "corr-anchors");
    anchorRow.innerHTML =
      "<span>锁定 <b>" + counts.locked + "</b> 字</span>" +
      "<span>手动校准 <b>" + counts.manual + "</b> 字</span>" +
      (counts.locked + counts.manual === 0 ? "<span><em>建议先锁定你已经对好的行</em></span>" : "");
    body.appendChild(anchorRow);

    if (state.lyricsName === "示例歌词" || /示例音轨/.test(state.audioName || "")) {
      body.appendChild(el("p", "corr-note warn", "当前是合成的示例音轨，没有真实人声；这里的修正只用于演示流程，实际效果请用你的歌曲测试。"));
    }

    var scopeGroup = el("div", "corr-group");
    scopeGroup.appendChild(el("span", "corr-label", "修正范围"));
    var scopeSeg = el("div", "seg");
    var scopeValue = useLine ? "line" : "all";
    [
      { v: "all", label: "全曲", hint: "修正所有未锁定的字" },
      { v: "line", label: "当前行", hint: line ? ("第 " + lineNumber(line) + " 行") : "需要先选中一行", disabled: !line }
    ].forEach(function (item) {
      var lab = el("label", "seg-item");
      var input = document.createElement("input");
      input.type = "radio";
      input.name = "corr-scope";
      input.value = item.v;
      input.checked = item.v === scopeValue;
      input.disabled = !!item.disabled;
      var span = document.createElement("span");
      span.appendChild(document.createTextNode(item.label));
      span.appendChild(el("small", null, item.hint));
      lab.appendChild(input);
      lab.appendChild(span);
      scopeSeg.appendChild(lab);
    });
    scopeGroup.appendChild(scopeSeg);
    body.appendChild(scopeGroup);

    var engineValue = hqReady ? "hq" : "browser";
    var engineGroup = el("div", "corr-group");
    engineGroup.appendChild(el("span", "corr-label", "修正引擎"));
    var engineSeg = el("div", "seg");
    [
      { v: "hq", label: "本地高精度", hint: hqReady ? "人声分离 + 多语种 CTC · 推荐" : "未连接本地服务", disabled: !hqReady },
      { v: "browser", label: "浏览器快速", hint: "无需本地服务 · 更保守" }
    ].forEach(function (item) {
      var lab = el("label", "seg-item");
      var input = document.createElement("input");
      input.type = "radio";
      input.name = "corr-engine";
      input.value = item.v;
      input.checked = item.v === engineValue;
      input.disabled = !!item.disabled;
      var span = document.createElement("span");
      span.appendChild(document.createTextNode(item.label));
      span.appendChild(el("small", null, item.hint));
      lab.appendChild(input);
      lab.appendChild(span);
      engineSeg.appendChild(lab);
    });
    engineGroup.appendChild(engineSeg);
    body.appendChild(engineGroup);
    if (!hqReady) {
      body.appendChild(el("p", "corr-note warn", "未检测到本地高精度服务。双击项目里的“启动高精度修正.bat”后刷新页面，即可用 CTC 模型逐字修正。浏览器快速版仍可直接使用。"));
    }

    var strengthGroup = el("div", "corr-group");
    strengthGroup.appendChild(el("span", "corr-label", "修正力度"));
    var strengthSeg = el("div", "seg");
    var strengthValue = "normal";
    [
      { v: "soft", label: "保守", hint: "只修 0.08s 内的小偏差" },
      { v: "normal", label: "标准", hint: "适合已大致对齐的工程" },
      { v: "strong", label: "强力", hint: "允许更大范围搜索" }
    ].forEach(function (item) {
      var lab = el("label", "seg-item");
      var input = document.createElement("input");
      input.type = "radio";
      input.name = "corr-strength";
      input.value = item.v;
      input.checked = item.v === strengthValue;
      var span = document.createElement("span");
      span.appendChild(document.createTextNode(item.label));
      span.appendChild(el("small", null, item.hint));
      lab.appendChild(input);
      lab.appendChild(span);
      strengthSeg.appendChild(lab);
    });
    strengthGroup.appendChild(strengthSeg);
    body.appendChild(strengthGroup);
    engineGroup.querySelectorAll('input[name="corr-engine"]').forEach(function (input) {
      input.addEventListener("change", function () {
        strengthGroup.style.display = input.value === "hq" ? "none" : "";
      });
    });
    if (engineValue === "hq") strengthGroup.style.display = "none";

    var check = el("label", "corr-check");
    var cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = true;
    check.appendChild(cb);
    var checkText = document.createElement("span");
    checkText.innerHTML = "把<b>手动校准过</b>的字也当作锚点（推荐）。之后你在时间轴上拖动或用检查器改时间，都会自动记为手动校准。";
    check.appendChild(checkText);
    body.appendChild(check);

    body.appendChild(el("p", "corr-note", "浏览器快速版完全在本页分析；本地高精度版连接 127.0.0.1 的本地服务，先分离人声再逐字对齐，首次约 10–30 秒，同一首歌会缓存。两种方式都不会把音频上传到互联网。"));

    var foot = el("div", "modal-foot");
    foot.appendChild(el("span", "hint", "Ctrl+Z 可整体撤销本次修正"));
    var cancelBtn = el("button", "btn", "取消");
    cancelBtn.addEventListener("click", closeModal);
    var runBtn = el("button", "btn primary", "开始修正");
    runBtn.addEventListener("click", function () {
      var scopeInput = body.querySelector('input[name="corr-scope"]:checked');
      var strengthInput = body.querySelector('input[name="corr-strength"]:checked');
      var engineInput = body.querySelector('input[name="corr-engine"]:checked');
      var engineKind = engineInput ? engineInput.value : engineValue;
      var opts = {
        scope: scopeInput ? scopeInput.value : scopeValue,
        strength: strengthInput ? strengthInput.value : strengthValue,
        anchorManual: cb.checked,
        lineId: line ? line.id : null
      };
      if (engineKind === "hq") {
        if (!hqReady) {
          toast("本地高精度服务未连接：先运行 启动高精度修正.bat", "error", 4200);
          return;
        }
        runHQCorrection(body, foot, opts);
      } else {
        runCorrectionFlow(body, foot, opts);
      }
    });
    foot.appendChild(cancelBtn);
    foot.appendChild(runBtn);

    modal.appendChild(head);
    modal.appendChild(body);
    modal.appendChild(foot);
    showModal(modal);
  }

  function applyCorrectionPlan(result, opts) {
    var map = new Map();
    (result.updates || []).forEach(function (u) { map.set(u.id, u); });
    var repeatMap = new Map();
    (result.repeats || []).forEach(function (r) {
      if (r && r.lineId && r.words && r.words.length) repeatMap.set(r.lineId, r);
    });
    var allowed = opts && opts.allowedLineIds ? new Set(opts.allowedLineIds) : null;
    var repeatIds = opts && opts.repeatLineIds ? new Set(opts.repeatLineIds) : null;
    var applied = 0;
    var changed = 0;
    (state.project.lines || []).forEach(function (line) {
      var wantRepeat = repeatIds && repeatIds.has(line.id) && repeatMap.has(line.id);
      if (!wantRepeat && allowed && !allowed.has(line.id)) return;
      if (wantRepeat) {
        var rep = repeatMap.get(line.id);
        var oldById = new Map();
        (line.words || []).forEach(function (w) { oldById.set(w.id, w); });
        var expanded = rep.words.map(function (w) {
          var old = w.id ? oldById.get(w.id) : null;
          return {
            id: old ? old.id : uid("w"),
            text: w.text,
            start: w.start,
            end: w.end,
            conf: w.conf,
            locked: old ? !!old.locked : false,
            manual: old ? !!old.manual : false
          };
        });
        line.words = expanded;
        applied += expanded.length;
        changed += expanded.length;
        line.words.sort(function (a, b) {
          return (a.start - b.start) || (a.end - b.end);
        });
        return;
      }
      (line.words || []).forEach(function (w) {
        var u = map.get(w.id);
        if (!u) return;
        applied += 1;
        if (Math.abs(u.start - w.start) >= 0.0005 || Math.abs(u.end - w.end) >= 0.0005) changed += 1;
        w.start = u.start;
        w.end = u.end;
        w.conf = u.conf;
        if (opts && opts.anchorManual === false && w.manual && !w.locked) {
          w.manual = false;
        }
      });
      line.words.sort(function (a, b) {
        return (a.start - b.start) || (a.end - b.end);
      });
    });
    if (applied) {
      pushHistory();
      timeline.render();
      updateStatsUI();
      refreshInspector();
      updateReviewUI();
      scheduleSave();
    }
    return changed;
  }

  async function runHQCorrection(body, foot, opts) {
    corrRunning = true;
    corrCancel = false;
    els.btnCorrect.disabled = true;
    var runBtn = foot.querySelector(".btn.primary");
    if (runBtn) { runBtn.disabled = true; runBtn.textContent = "对齐中…"; }
    var ctrl = window.AbortController ? new AbortController() : null;
    var oldCancel = foot.querySelector(".btn:not(.primary)");
    if (oldCancel) {
      var cancelBtn = oldCancel.cloneNode(true);
      cancelBtn.textContent = "取消";
      cancelBtn.addEventListener("click", function () {
        corrCancel = true;
        cancelBtn.disabled = true;
        cancelBtn.textContent = "正在取消…";
        if (ctrl) ctrl.abort();
      });
      oldCancel.parentNode.replaceChild(cancelBtn, oldCancel);
    }

    body.textContent = "";
    var prog = el("div", "corr-progress");
    var stage = el("div", "corr-stage");
    var stageText = el("span", null, "准备音频…");
    var pct = el("span", null, "0%");
    stage.appendChild(stageText);
    stage.appendChild(pct);
    var bar = el("div", "corr-bar");
    var fill = el("div", "corr-bar-fill");
    bar.appendChild(fill);
    prog.appendChild(stage);
    prog.appendChild(bar);
    prog.appendChild(el("div", "corr-hint", "本地高精度引擎会先分离人声，再用日语和多语种声学模型逐字对齐；短句在音频里唱了多遍时会自动检测。首次运行需要十几秒，之后同一首歌会直接复用。音频不会离开本机。"));
    body.appendChild(prog);

    function setProgress(p, text) {
      var v = clamp(Number(p) || 0, 0, 1);
      fill.style.transform = "scaleX(" + v.toFixed(3) + ")";
      pct.textContent = Math.round(v * 100) + "%";
      if (text) stageText.textContent = text;
    }

    try {
      setProgress(0.08, "准备音频…");
      var file = engine.bufferToWavFile("lyricflow-hq.wav");
      if (!file) throw new Error("没有可用的音频");
      var project = {
        title: state.project.title,
        lines: (state.project.lines || []).map(function (line) {
          return {
            id: line.id,
            words: (line.words || []).map(function (w) {
              return {
                id: w.id,
                text: w.text,
                start: w.start,
                end: w.end,
                locked: !!w.locked,
                manual: !!w.manual
              };
            })
          };
        })
      };
      var form = new FormData();
      form.append("audio", file, file.name);
      form.append("project", JSON.stringify(project));
      setProgress(0.22, "发送到本地高精度引擎…");
      var timer = setTimeout(function () {
        setProgress(0.55, "分离人声并逐字对齐（首次约 10–30 秒）…");
      }, 800);
      var res = await fetch(hqBase + "/api/align", {
        method: "POST",
        body: form,
        signal: ctrl ? ctrl.signal : undefined
      });
      clearTimeout(timer);
      if (!res.ok) {
        var errJson = null;
        try { errJson = await res.json(); } catch (e) { /* noop */ }
        throw new Error((errJson && errJson.error) || ("本地服务返回 " + res.status));
      }
      var result = await res.json();
      if (!result || !result.updates) throw new Error("没有生成对齐结果");
      if (opts.scope === "line" && opts.lineId) {
        result.updates = result.updates.filter(function (u) { return u.lineId === opts.lineId; });
        result.repeats = (result.repeats || []).filter(function (r) { return r.lineId === opts.lineId; });
        result.stats = Object.assign({}, result.stats, {engine: "ctc"});
      }
      if (corrCancel) { closeModal(); return; }
      setProgress(1, "完成");
      corrRunning = false;
      els.btnCorrect.disabled = false;
      previewCorrection(result, opts);
    } catch (err) {
      corrRunning = false;
      els.btnCorrect.disabled = false;
      closeModal();
      if (err && err.name === "AbortError") {
        toast("已取消高精度修正", null, 1800);
      } else {
        toast("高精度修正失败：" + (err && err.message ? err.message : err), "error", 5200);
      }
    }
  }

  function fmtShift(v) {
    var ms = Math.round((Number(v) || 0) * 1000);
    return (ms > 0 ? "+" : "") + ms + "ms";
  }

  function previewCorrection(result, opts) {
    var byLine = new Map();
    var recById = new Map();
    var repeatByLine = new Map();
    (result.repeats || []).forEach(function (r) {
      if (r && r.lineId && r.words && r.words.length) repeatByLine.set(r.lineId, r);
    });
    (state.project.lines || []).forEach(function (line) {
      (line.words || []).forEach(function (w) { recById.set(w.id, { word: w, line: line }); });
    });
    (result.updates || []).forEach(function (u) {
      var rec = recById.get(u.id);
      if (!rec) return;
      if (Math.abs(u.start - rec.word.start) < 0.0005 && Math.abs(u.end - rec.word.end) < 0.0005) return;
      var lineId = u.lineId || rec.line.id;
      if (repeatByLine.has(lineId)) return;
      if (!byLine.has(lineId)) byLine.set(lineId, []);
      byLine.get(lineId).push({ u: u, w: rec.word });
    });
    if (!byLine.size && !repeatByLine.size) {
      closeModal();
      toast("没有检测到需要改动的字", null, 2600);
      return;
    }

    var modal = el("div", "modal corr-modal corr-preview-modal");
    var head = el("div", "modal-head");
    var titles = el("div");
    var changedWords = 0;
    byLine.forEach(function (list) { changedWords += list.length; });
    repeatByLine.forEach(function (rep) { changedWords += rep.words.length; });
    var rowCount = byLine.size + repeatByLine.size;
    titles.appendChild(el("h2", null, "修正预览"));
    titles.appendChild(el("div", "sub", "建议改动 " + changedWords + " 字 · " + rowCount + " 行；勾选要应用的行"));
    head.appendChild(titles);
    var closeBtn = makeCloseBtn();
    closeBtn.title = "关闭";
    closeBtn.addEventListener("click", closeModal);
    head.appendChild(closeBtn);

    var body = el("div", "modal-body");
    var summary = el("div", "corr-preview-summary");
    var sourceLabel = (result.stats && result.stats.engine === "ctc")
      ? ("本地高精度" + (result.stats.mms ? " · 日语 CTC + 多语种" : " CTC"))
      : "浏览器快速分析";
    summary.innerHTML = "来源：<b>" + sourceLabel +
      "</b> · 总改动 <b>" + changedWords + "</b> 字" +
      (result.stats && result.stats.uncertain ? " · 低置信 <b>" + result.stats.uncertain + "</b> 字" : "") +
      (repeatByLine.size ? " · 重复句 <b>" + repeatByLine.size + "</b> 行" : "");
    body.appendChild(summary);
    body.appendChild(el("p", "corr-preview-tip", "默认只勾选证据较强的行；重复句会展开成实际唱出的多遍。整行统一后移的行请先试听再勾选。应用后可用 Ctrl+Z 整体撤销。"));

    var selected = new Set();
    var rows = [];
    var order = new Map();
    var projectLines = state.project.lines || [];
    projectLines.forEach(function (l, i) { order.set(l.id, i); });
    var lineIds = Array.from(new Set(Array.from(byLine.keys()).concat(Array.from(repeatByLine.keys())))).sort(function (a, b) {
      return (order.get(a) || 0) - (order.get(b) || 0);
    });

    function refreshCount() {
      var n = 0;
      rows.forEach(function (r) {
        if (selected.has(r.key)) n += r.count;
      });
      applyBtn.textContent = n ? ("应用选中（" + n + " 字）") : "应用选中";
      applyBtn.disabled = !n;
    }

    lineIds.forEach(function (lineId) {
      var list = byLine.get(lineId);
      var line = null;
      for (var i = 0; i < projectLines.length; i++) {
        if (projectLines[i].id === lineId) { line = projectLines[i]; break; }
      }
      if (!line) return;
      var rep = repeatByLine.get(lineId);
      if (rep) {
        var repeatKey = "repeat:" + lineId;
        var repeatOn = (rep.conf || 0) >= 0.6 && rep.count >= 2;
        if (repeatOn) selected.add(repeatKey);
        var repeatRow = el("div", "corr-preview-line corr-preview-repeat" + (repeatOn ? "" : " off"));
        var repeatLab = el("label", "corr-preview-head");
        var repeatCb = document.createElement("input");
        repeatCb.type = "checkbox";
        repeatCb.checked = repeatOn;
        repeatCb.addEventListener("change", function () {
          if (repeatCb.checked) selected.add(repeatKey); else selected.delete(repeatKey);
          repeatRow.classList.toggle("off", !repeatCb.checked);
          refreshCount();
        });
        repeatLab.appendChild(repeatCb);
        var repeatTitle = el("div", "corr-preview-title");
        repeatTitle.appendChild(el("b", null, "第 " + lineNumber(line) + " 行"));
        repeatTitle.appendChild(el("span", "corr-preview-text", lineText(line) || "（空行）"));
        repeatLab.appendChild(repeatTitle);
        var tokenRepeat = rep.kind === "tokens";
        var repeatMeta;
        if (tokenRepeat) {
          var groupBits = (rep.groups || []).map(function (g) { return g.text + "×" + g.count; }).join(" · ");
          repeatMeta = "单字重复展开" + (groupBits ? " · " + groupBits : "") + " · 共 " + rep.words.length + " 字 · 置信 " +
            Math.round((rep.conf || 0) * 100) + "%";
        } else {
          repeatMeta = "检测到 " + rep.count + " 次重复 · 展开 " + rep.words.length + " 字 · 置信 " +
            Math.round((rep.conf || 0) * 100) + "%";
        }
        repeatLab.appendChild(el("span", "corr-preview-meta", repeatMeta));
        repeatRow.appendChild(repeatLab);
        var repeatPlay = el("button", "corr-preview-play", "试听本行");
        repeatPlay.title = "播放整段重复，按当前时间听一遍";
        repeatPlay.addEventListener("click", function (e) {
          e.stopPropagation();
          playLine(lineId);
        });
        repeatRow.appendChild(repeatPlay);

        var repeatDetails = document.createElement("details");
        repeatDetails.className = "corr-preview-diffs";
        var repeatSummary = document.createElement("summary");
        repeatSummary.textContent = "查看重复展开";
        repeatDetails.appendChild(repeatSummary);
        if (tokenRepeat) {
          (rep.groups || []).forEach(function (g) {
            var rtag = el("div", "corr-diff corr-repeat-diff");
            rtag.appendChild(el("span", "corr-diff-char", g.text + " ×" + g.count));
            rtag.appendChild(el("span", "corr-diff-time", g.start.toFixed(2) + "–" + g.end.toFixed(2)));
            rtag.appendChild(el("span", "corr-diff-meta", "展开为 " + g.count + " 个「" + g.text + "」"));
            repeatDetails.appendChild(rtag);
          });
        } else {
          var baseCount = Math.max(1, Math.round(rep.words.length / rep.count));
          for (var gi = 0; gi < rep.count; gi++) {
            var ws = rep.words.slice(gi * baseCount, (gi + 1) * baseCount);
            if (!ws.length) break;
            var rtag = el("div", "corr-diff corr-repeat-diff");
            rtag.appendChild(el("span", "corr-diff-char", "第 " + (gi + 1) + " 遍"));
            rtag.appendChild(el("span", "corr-diff-time", ws[0].start.toFixed(2) + "–" + ws[ws.length - 1].end.toFixed(2)));
            rtag.appendChild(el("span", "corr-diff-meta", ws.map(function (w) {
              return w.text + " " + w.start.toFixed(2);
            }).join(" · ")));
            repeatDetails.appendChild(rtag);
          }
        }
        repeatRow.appendChild(repeatDetails);
        rows.push({ key: repeatKey, lineId: lineId, kind: "repeat", row: repeatRow, cb: repeatCb, count: rep.words.length });
        body.appendChild(repeatRow);
        return;
      }
      var maxShift = 0, minConf = 1, sum = 0, ctcCount = 0, uniCount = 0;
      list.forEach(function (it) {
        var sh = Math.abs(it.u.shift != null ? it.u.shift : it.u.start - it.w.start);
        if (sh > maxShift) maxShift = sh;
        var c = isFinite(it.u.conf) ? it.u.conf : 0.6;
        if (c < minConf) minConf = c;
        sum += c;
        if (it.u.source === "ctc") ctcCount++;
        if (it.u.source === "uniform") uniCount++;
      });
      var avgConf = sum / list.length;
      var defaultOn = (result.stats && result.stats.engine === "ctc")
        ? (uniCount === 0 && avgConf >= 0.6 && maxShift <= 0.3)
        : (minConf >= 0.55 && maxShift <= 0.3);
      var rowKey = "line:" + lineId;
      if (defaultOn) selected.add(rowKey);

      var row = el("div", "corr-preview-line" + (defaultOn ? "" : " off"));
      var lab = el("label", "corr-preview-head");
      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = defaultOn;
      cb.addEventListener("change", function () {
        if (cb.checked) selected.add(rowKey); else selected.delete(rowKey);
        row.classList.toggle("off", !cb.checked);
        refreshCount();
      });
      lab.appendChild(cb);
      var title = el("div", "corr-preview-title");
      title.appendChild(el("b", null, "第 " + lineNumber(line) + " 行"));
      title.appendChild(el("span", "corr-preview-text", lineText(line) || "（空行）"));
      lab.appendChild(title);
      var metaBits = [list.length + " 字", "最大 " + fmtShift(maxShift)];
      if (uniCount) metaBits.push("整行后移");
      else if (ctcCount) metaBits.push("逐字 CTC");
      metaBits.push("置信 " + Math.round(avgConf * 100) + "%");
      lab.appendChild(el("span", "corr-preview-meta", metaBits.join(" · ")));
      row.appendChild(lab);
      var playBtn = el("button", "corr-preview-play", "试听本行");
      playBtn.title = "播放这一行，按当前时间听一遍";
      playBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        playLine(lineId);
      });
      row.appendChild(playBtn);

      var details = document.createElement("details");
      details.className = "corr-preview-diffs";
      var sumText = document.createElement("summary");
      sumText.textContent = "查看逐字改动";
      details.appendChild(sumText);
      list.slice(0, 20).forEach(function (it) {
        var d = it.u.start - it.w.start;
        var tag = el("div", "corr-diff");
        tag.appendChild(el("span", "corr-diff-char", it.w.text));
        tag.appendChild(el("span", "corr-diff-time", it.w.start.toFixed(2) + " → " + it.u.start.toFixed(2)));
        tag.appendChild(el("span", "corr-diff-delta " + (d >= 0 ? "later" : "earlier"), fmtShift(d)));
        if (it.u.conf != null && it.u.conf < 0.5) tag.appendChild(el("span", "corr-diff-low", "待确认"));
        details.appendChild(tag);
      });
      if (list.length > 20) details.appendChild(el("div", "corr-diff-more", "…另有 " + (list.length - 20) + " 字"));
      row.appendChild(details);
      rows.push({ key: rowKey, lineId: lineId, kind: "line", row: row, cb: cb, count: list.length });
      body.appendChild(row);
    });

    var foot = el("div", "modal-foot");
    var allBtn = el("button", "btn", "全选");
    allBtn.addEventListener("click", function () {
      rows.forEach(function (r) { r.cb.checked = true; r.row.classList.remove("off"); selected.add(r.key); });
      refreshCount();
    });
    var noneBtn = el("button", "btn", "全不选");
    noneBtn.addEventListener("click", function () {
      rows.forEach(function (r) { r.cb.checked = false; r.row.classList.add("off"); selected.delete(r.key); });
      refreshCount();
    });
    var cancelBtn = el("button", "btn", "取消");
    cancelBtn.addEventListener("click", closeModal);
    var applyBtn = el("button", "btn primary", "应用选中");
    applyBtn.addEventListener("click", function () {
      var lineArr = [];
      var repeatArr = [];
      rows.forEach(function (r) {
        if (!selected.has(r.key)) return;
        if (r.kind === "repeat") repeatArr.push(r.lineId);
        else lineArr.push(r.lineId);
      });
      var changed = applyCorrectionPlan(result, Object.assign({}, opts, {
        allowedLineIds: lineArr,
        repeatLineIds: repeatArr
      }));
      closeModal();
      if (changed) {
        toast("已应用 " + changed + " 字修正 · Ctrl+Z 撤销", "success", 4200);
        updateReviewUI();
      } else {
        toast("没有应用改动", null, 2200);
      }
    });
    foot.appendChild(allBtn);
    foot.appendChild(noneBtn);
    foot.appendChild(cancelBtn);
    foot.appendChild(applyBtn);
    refreshCount();

    modal.appendChild(head);
    modal.appendChild(body);
    modal.appendChild(foot);
    showModal(modal);
  }

  async function runCorrectionFlow(body, foot, opts) {
    corrRunning = true;
    corrCancel = false;
    els.btnCorrect.disabled = true;
    var audioBuffer = engine.buffer;
    var projectRef = state.project;

    var runBtn = foot.querySelector(".btn.primary");
    if (runBtn) { runBtn.disabled = true; runBtn.textContent = "修正中…"; }
    var oldCancel = foot.querySelector(".btn:not(.primary)");
    if (oldCancel) {
      var cancelBtn = oldCancel.cloneNode(true);
      cancelBtn.textContent = "取消";
      cancelBtn.addEventListener("click", function () {
        corrCancel = true;
        cancelBtn.disabled = true;
        cancelBtn.textContent = "正在取消…";
      });
      oldCancel.parentNode.replaceChild(cancelBtn, oldCancel);
    }

    body.textContent = "";
    var prog = el("div", "corr-progress");
    var stage = el("div", "corr-stage");
    var stageText = el("span", null, "准备分析音频…");
    var pct = el("span", null, "0%");
    stage.appendChild(stageText);
    stage.appendChild(pct);
    var bar = el("div", "corr-bar");
    var fill = el("div", "corr-bar-fill");
    bar.appendChild(fill);
    prog.appendChild(stage);
    prog.appendChild(bar);
    prog.appendChild(el("div", "corr-hint", "首次运行会分析整首音频的人声旋律与起音；之后再修正同一首歌会直接复用结果。分析只在本机浏览器中进行。"));
    body.appendChild(prog);

    function setProgress(p, text) {
      var v = clamp(Number(p) || 0, 0, 1);
      fill.style.transform = "scaleX(" + v.toFixed(3) + ")";
      pct.textContent = Math.round(v * 100) + "%";
      if (text) stageText.textContent = text;
    }

    function finishCancel() {
      corrRunning = false;
      els.btnCorrect.disabled = false;
      closeModal();
      toast("已取消修正", null, 1800);
    }

    try {
      var analysis;
      if (alignCache && alignCache.buffer === audioBuffer) {
        analysis = alignCache.analysis;
        setProgress(1, "使用已缓存的分析结果");
        await new Promise(function (r) { setTimeout(r, 60); });
      } else {
        analysis = await window.LyricAlign.analyze(audioBuffer, {
          onProgress: setProgress,
          shouldCancel: function () { return corrCancel; }
        });
        if (!analysis) {
          if (corrCancel) { finishCancel(); return; }
          corrRunning = false;
          els.btnCorrect.disabled = false;
          closeModal();
          toast("音频太短或无法分析，无法进行修正", "error", 3600);
          return;
        }
        alignCache = { buffer: audioBuffer, analysis: analysis };
      }
      if (corrCancel) { finishCancel(); return; }
      if (engine.buffer !== audioBuffer || state.project !== projectRef) {
        corrRunning = false;
        els.btnCorrect.disabled = false;
        closeModal();
        toast("修正过程中音频或歌词发生了变化，请重新运行", "error", 3600);
        return;
      }

      setProgress(1, "对齐字块…");
      await new Promise(function (r) { setTimeout(r, 20); });
      var result = window.LyricAlign.plan(projectRef, analysis, {
        strength: opts.strength,
        anchorManual: opts.anchorManual,
        lineIds: opts.scope === "line" && opts.lineId ? [opts.lineId] : null,
        minConf: 0.5,
        useLineShift: false
      });
      if (!result || !result.updates) throw new Error("没有生成修正结果");
      if (corrCancel) { finishCancel(); return; }
      if (engine.buffer !== audioBuffer || state.project !== projectRef) {
        corrRunning = false;
        els.btnCorrect.disabled = false;
        closeModal();
        toast("修正过程中音频或歌词发生了变化，请重新运行", "error", 3600);
        return;
      }

      corrRunning = false;
      els.btnCorrect.disabled = false;
      previewCorrection(result, opts);
    } catch (err) {
      corrRunning = false;
      els.btnCorrect.disabled = false;
      closeModal();
      toast("修正失败：" + (err && err.message ? err.message : err), "error", 4400);
    }
  }



  /* =========================================================
     检查器
     ========================================================= */

  function setInput(input, value) {
    if (document.activeElement === input) return;
    input.value = value;
  }

  function refreshInspector() {
    var rec = currentWord();
    var line = rec ? rec.line : (state.selection.lineId ? findLine(state.selection.lineId) : null);
    if (!line) {
      els.inspector.classList.add("is-hidden");
      els.inspWord.classList.add("hidden");
      els.inspLine.classList.add("hidden");
      updateSettingsUI();
      return;
    }
    els.inspector.classList.remove("is-hidden");
    if (rec) {
      els.inspWord.classList.remove("hidden");
      setInput(els.inspText, rec.word.text);
      setInput(els.inspStart, String(round3(rec.word.start)));
      setInput(els.inspEnd, String(round3(rec.word.end)));
      setInput(els.inspDur, String(round3(rec.word.end - rec.word.start)));
      els.inspLineNo.textContent = "第 " + lineNumber(line) + " 行";
      els.inspWordIndex.textContent = "第 " + (rec.index + 1) + " / " + line.words.length + " 字";
      var next = nextWordInLine(line, rec.word);
      if (next) {
        var joined = Math.abs(rec.word.end - next.start) <= 0.02;
        els.btnJoinNext.disabled = false;
        els.btnJoinNext.textContent = joined ? "分离留白" : "吸附下一字";
        setTip(els.btnJoinNext, joined ? "在选中字与下一字之间留出 0.1s 空白" : "把下一字及后续字吸附到选中字末尾");
      } else {
        els.btnJoinNext.disabled = true;
        els.btnJoinNext.textContent = "分离留白";
        setTip(els.btnJoinNext, "本行最后一个字没有下一字");
      }
      updateLockReadout(rec.word);
    } else {
      els.inspWord.classList.add("hidden");
    }
    els.inspLine.classList.remove("hidden");
    els.inspLineTitle.textContent = "第 " + lineNumber(line) + " 行";
    var dur = Math.max(0, lineEnd(line) - lineStart(line));
    els.inspLineCount.textContent = line.words.length + " 字 · " + dur.toFixed(2) + "s";
    var textWords = line.words.filter(function (w) { return String(w.text || "").trim(); });
    var allLocked = textWords.length > 0 && textWords.every(function (w) { return w.locked; });
    els.btnLockLine.textContent = allLocked ? "解锁本行" : "锁定本行";
    els.btnLockLine.classList.toggle("active", allLocked);
    setTip(els.btnLockLine, allLocked
      ? "解锁本行所有字，允许智能修正改动它们"
      : "锁定本行所有字，智能修正不会改动它们");
    setTip(els.btnCorrectLine, "只智能修正第 " + lineNumber(line) + " 行");
    setInput(els.inspPart, line.part || "");
    renderLinePreview(line, rec ? rec.word.id : null);
    els.btnLoopLineInsp.classList.toggle("active", state.loopLine && state.selection.lineId === line.id);
  }

  function renderLinePreview(line, selectedWordId) {
    var box = els.inspLinePreview;
    box.textContent = "";
    if (!line.words.length) {
      box.appendChild(el("span", "empty-hint", "本行还没有字块"));
      return;
    }
    var sorted = line.words.slice().sort(function (a, b) { return a.start - b.start; });
    sorted.forEach(function (w) {
      var span = el("span", "tok" + (w.id === selectedWordId ? " hl" : ""), w.text || "·");
      if (!String(w.text || "").trim()) span.style.opacity = "0.45";
      span.title = (w.text || "空白占位") + " · " + w.start.toFixed(2) + "s → " + w.end.toFixed(2) + "s";
      span.addEventListener("click", function () { selectWord(line.id, w.id); });

      var romaji = state.romaji && window.JapaneseRomaji ? window.JapaneseRomaji.toRomaji(w.text) : "";
      var hasKana = /[ぁ-ゖァ-ヺ]/.test(w.text || "");
      if (romaji && hasKana) {
        var ruby = document.createElement("ruby");
        ruby.className = "tok-ruby";
        ruby.appendChild(span);
        var rt = document.createElement("rt");
        rt.textContent = romaji;
        ruby.appendChild(rt);
        box.appendChild(ruby);
      } else {
        box.appendChild(span);
      }
      box.appendChild(document.createTextNode(" "));
    });
  }

  function bindInspector() {
    els.inspText.addEventListener("change", function () {
      var rec = currentWord();
      if (!rec) return;
      applyWordText(rec.line.id, rec.word.id, els.inspText.value);
    });
    els.inspText.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); els.inspText.blur(); }
    });

    els.inspStart.addEventListener("change", function () {
      var rec = currentWord();
      if (!rec) return;
      var v = Number(els.inspStart.value);
      if (!isFinite(v)) { refreshInspector(); return; }
      rec.word.start = round3(clamp(v, 0, rec.word.end - 0.02));
      markManual([rec.word]);
      commit();
      timeline.render();
      refreshInspector();
    });

    els.inspEnd.addEventListener("change", function () {
      var rec = currentWord();
      if (!rec) return;
      var v = Number(els.inspEnd.value);
      if (!isFinite(v)) { refreshInspector(); return; }
      rec.word.end = round3(Math.max(v, rec.word.start + 0.02));
      markManual([rec.word]);
      commit();
      timeline.render();
      refreshInspector();
    });

    els.inspDur.addEventListener("change", function () {
      var rec = currentWord();
      if (!rec) return;
      var v = Number(els.inspDur.value);
      if (!isFinite(v)) { refreshInspector(); return; }
      rec.word.end = round3(rec.word.start + Math.max(0.02, v));
      markManual([rec.word]);
      commit();
      timeline.render();
      refreshInspector();
    });

    els.inspPart.addEventListener("change", function () {
      var line = currentLine();
      if (!line) return;
      line.part = els.inspPart.value.trim();
      commit();
      timeline.render();
      refreshInspector();
    });

    els.btnSplitWord.addEventListener("click", splitSelectedWord);
    els.btnInsertWordBefore.addEventListener("click", function () { insertWord(true); });
    els.btnInsertWordAfter.addEventListener("click", function () { insertWord(false); });
    els.btnDelWordMerge.addEventListener("click", function () { deleteWord("merge"); });
    els.btnDelWordGap.addEventListener("click", function () { deleteWord("gap"); });
    els.btnJoinNext.addEventListener("click", toggleJoinNext);
    els.btnLockWord.addEventListener("click", toggleWordLock);
    els.btnLockLine.addEventListener("click", toggleLineLock);
    els.btnCorrectLine.addEventListener("click", function () { openCorrectionModal("line"); });
    els.btnPlayLine.addEventListener("click", function () {
      var line = currentLine();
      if (line) playLine(line.id);
    });
    els.btnLoopLineInsp.addEventListener("click", toggleLoopLine);
    els.btnEditLine.addEventListener("click", function () {
      var line = currentLine();
      if (line) openLineEditor(line.id);
    });
    els.btnDelLine.addEventListener("click", function () {
      var line = currentLine();
      if (line) deleteLine(line.id);
    });

    els.inspClose.addEventListener("click", clearSelection);
  }

  /* =========================================================
     时间轴回调
     ========================================================= */

  function initTimeline() {
    timeline = new window.Timeline({
      getState: function () {
        return {
          project: state.project,
          zoom: state.zoom,
          duration: songEnd(),
          selection: state.selection,
          playhead: state.playhead,
          playing: state.playing,
          showPlayhead: state.showPlayhead,
          showLyrics: state.showLyrics,
          romaji: state.romaji,
          bpm: state.bpm,
          beatOffset: state.beatOffset,
          showGrid: state.showGrid
        };
      },
      getPeaks: function () {
        return engine.peaks ? { data: engine.peaks, rate: engine.peakRate } : null;
      },
      onSeek: seekTo,
      onSelectWord: selectWord,
      onSelectLine: selectLine,
      onPlayLine: playLine,
      onEditLineText: openLineEditor,
      onWordTimeChange: function (word) {
        if (state.selection.wordId === word.id) {
          setInput(els.inspStart, String(round3(word.start)));
          setInput(els.inspEnd, String(round3(word.end)));
          setInput(els.inspDur, String(round3(word.end - word.start)));
        }
      },
      onCommit: function () {
        pushHistory();
        updateStatsUI();
        timeline.refreshAfterTimingChange();
        refreshInspector();
      },
      onZoomRequest: setZoom,
      onWordTextCommit: function (lineId, wordId, value) {
        applyWordText(lineId, wordId, value);
      },
      onManualTiming: markManual
    });
  }

  function setZoom(newZoom, anchorTime, anchorX) {
    newZoom = clamp(Number(newZoom) || state.zoom, 30, 420);
    state.zoom = newZoom;
    updateZoomUI();
    timeline.render();
    if (anchorTime != null) {
      var x = anchorX != null ? anchorX : timeline.scroller.clientWidth / 2;
      timeline.setScroll(Math.max(0, anchorTime * newZoom - x));
    }
    timeline.updatePlayheadPosition(state.playhead);
    scheduleSave();
  }

  /* =========================================================
     行文本编辑弹窗
     ========================================================= */

  function openLineEditor(lineId) {
    var line = findLine(lineId);
    if (!line) return;
    var current = lineText(line);
    var num = lineNumber(line);

    var modal = el("div", "modal");
    var head = el("div", "modal-head");
    var titles = el("div");
    titles.appendChild(el("h2", null, "编辑第 " + num + " 行"));
    titles.appendChild(el("div", "sub", "用空格分隔每个字/词；增删文字时会优先保留已有时长"));
    head.appendChild(titles);
    var closeBtn = makeCloseBtn();
    closeBtn.title = "关闭";
    closeBtn.addEventListener("click", closeModal);
    head.appendChild(closeBtn);

    var body = el("div", "modal-body");
    var ta = document.createElement("textarea");
    ta.value = current;
    ta.placeholder = "输入这一行的歌词…";
    ta.spellcheck = false;
    body.appendChild(ta);

    var foot = el("div", "modal-foot");
    foot.appendChild(el("span", "hint", "Ctrl+Enter 应用 · 留空则保留一个空白字块"));
    var cancel = el("button", "btn", "取消");
    cancel.addEventListener("click", closeModal);
    var apply = el("button", "btn primary", "应用");
    apply.addEventListener("click", function () {
      applyLineText(line, ta.value);
      commit();
      timeline.render();
      refreshInspector();
      closeModal();
      toast("已更新本行", "success");
    });
    foot.appendChild(cancel);
    foot.appendChild(apply);

    modal.appendChild(head);
    modal.appendChild(body);
    modal.appendChild(foot);
    showModal(modal);
    ta.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); closeModal(); }
      else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); apply.click(); }
    });
    requestAnimationFrame(function () { ta.focus(); ta.select(); });
  }

  /* =========================================================
     弹窗与提示
     ========================================================= */

  function getModalFocusables() {
    if (!els.modalRoot) return [];
    return Array.prototype.slice.call(els.modalRoot.querySelectorAll(
      'button:not([disabled]):not([hidden]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(function (node) { return node.offsetParent !== null; });
  }

  function showModal(modal) {
    if (modalCloseTimer) { clearTimeout(modalCloseTimer); modalCloseTimer = 0; }
    closeModal(true);
    els.modalRoot.classList.remove("closing");
    modalReturnFocus = document.activeElement;
    modalSeq += 1;
    var title = modal.querySelector("h2");
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.tabIndex = -1;
    if (title) {
      if (!title.id) title.id = "modal-title-" + modalSeq;
      modal.setAttribute("aria-labelledby", title.id);
    }
    els.modalRoot.appendChild(modal);
    els.modalRoot.classList.add("show");
    document.body.classList.add("modal-open");
    requestAnimationFrame(function () {
      if (els.modalRoot.contains(modal)) {
        var scrollBody = modal.querySelector(".modal-body");
        if (scrollBody && scrollBody.scrollHeight > scrollBody.clientHeight + 1 && !scrollBody.hasAttribute("tabindex")) {
          scrollBody.setAttribute("tabindex", "0");
        }
        try { modal.focus({ preventScroll: true }); } catch (e) { modal.focus(); }
      }
    });
  }

  function closeModal(silent) {
    if (corrRunning) corrCancel = true;
    var root = els.modalRoot;
    var wasOpen = root.classList.contains("show");
    if (modalCloseTimer) { clearTimeout(modalCloseTimer); modalCloseTimer = 0; }
    root.classList.remove("show");
    document.body.classList.remove("modal-open");
    if (wasOpen && !silent) {
      root.classList.add("closing");
      modalCloseTimer = setTimeout(function () {
        modalCloseTimer = 0;
        root.classList.remove("closing");
        root.textContent = "";
      }, 170);
    } else {
      root.classList.remove("closing");
      root.textContent = "";
    }
    if (wasOpen && !silent && modalReturnFocus && modalReturnFocus.focus) {
      try { modalReturnFocus.focus({ preventScroll: true }); } catch (e) { /* noop */ }
    }
    if (!silent) modalReturnFocus = null;
  }

  function openHelp() {
    var modal = el("div", "modal");
    var head = el("div", "modal-head");
    var titles = el("div");
    titles.appendChild(el("h2", null, "快捷键与操作"));
    titles.appendChild(el("div", "sub", "LyricFlow · 连续时间轴逐字歌词工作台"));
    head.appendChild(titles);
    var closeBtn = makeCloseBtn();
    closeBtn.addEventListener("click", closeModal);
    head.appendChild(closeBtn);

    var body = el("div", "modal-body");
    var grid = el("div", "help-grid");

    function col(title, rows) {
      var div = el("div", "help-col");
      div.appendChild(el("h3", null, title));
      rows.forEach(function (r) {
        var row = el("div", "help-row");
        row.appendChild(el("span", null, r[0]));
        var k = document.createElement("kbd");
        k.textContent = r[1];
        row.appendChild(k);
        div.appendChild(row);
      });
      return div;
    }

    grid.appendChild(col("播放", [
      ["播放 / 暂停", "Space"],
      ["停止", "X"],
      ["循环当前行", "L"],
      ["静音", "M"],
      ["音量", "Ctrl + ↑ / ↓"],
      ["逐字节拍器", "底部节拍按钮"],
      ["节拍器音量", "独立于音乐"],
      ["跳转", "← / →（Shift ±5s）"],
      ["大播放头开关", "P"],
      ["滚动歌词 / 罗马音", "工具栏"]
    ]));
    grid.appendChild(col("编辑", [
      ["新增行", "N"],
      ["拆分选中字", "W"],
      ["删除字 / 行", "Delete"],
      ["微移选中字", "Alt + ← / →"],
      ["锁定 / 解锁当前字", "K"],
      ["撤销 / 重做", "Ctrl + Z / Y"],
      ["编辑文字", "Enter"],
      ["磁吸边界", "默认开启"],
      ["断开磁吸", "Alt + 拖边界"],
      ["关闭吸附", "Shift + 拖动"]
    ]));
    grid.appendChild(col("时间轴", [
      ["拖动字块边界", "联动相邻字"],
      ["拖动字块中间", "整体移动"],
      ["双击字块", "改文字"],
      ["点击行标记", "从该行播放"],
      ["双击行标记", "编辑整行"],
      ["智能修正全曲", "工具栏「修正」"],
      ["智能修正本行", "检查器"],
      ["高精度 CTC + 多语种", "启动高精度修正.bat"],
      ["修正预览", "按行勾选后应用"],
      ["重复句展开", "检测到多遍后勾选"],
      ["待确认字", "橙色虚线 + 工具栏提示"],
      ["分离 / 吸附", "检查器按钮"],
      ["智能识拍 / BPM", "工具栏"],
      ["节拍网格", "工具栏"],
      ["缩放", "Ctrl + 滚轮"]
    ]));
    grid.appendChild(col("格式", [
      ["音频", "MP3 / WAV / OGG / FLAC / M4A"],
      ["逐字歌词", "ELRC / TTML / JSON"],
      ["行级歌词", "LRC / SRT / VTT / TXT"],
      ["导出", "工具栏「导出」"],
      ["自动保存", "本地浏览器"],
      ["留白", "字间空白即幽灵时间"]
    ]));

    body.appendChild(grid);
    body.appendChild(el("p", "help-note", "播放时顶部是 AMLL 风格逐字滚动歌词：当前行居中，字随进度逐个点亮，上下行淡出滚动。工具栏「罗马音」按假名转写，含汉字的词读音不唯一，默认不显示；可写成「漢字(かんじ)」显式注音。工具栏「识拍」会分析音频前 120 秒估计 BPM，网格每拍一条线、每 4 拍加粗，BPM 可手动修正。「修正」支持两种引擎：浏览器快速版直接在本页分析人声起音；本地高精度版先运行项目里的「启动高精度修正.bat」，会分离人声，日文用日语 CTC、英文和多语种混排用多语种 CTC 逐字对齐。短句在音频里重复唱了多遍、歌词只写了一遍时，或同一个字被连续重复演唱但只写了一次时，预览里会单独列出并给出展开后的逐字结果，勾选后应用。修正结果不会直接写入，而是先显示逐行预览，你勾选认可的行再应用；锁定与手动改过的字始终不动，低置信字会标为「待确认」。底部左侧的节拍按钮会在每个字（英文是每个单词）的开始时间发出点击声，音量与音乐独立，可用来检查逐字起音。"));

    var foot = el("div", "modal-foot");
    foot.appendChild(el("span", "hint", "全部处理都在本机完成；高精度模式只连接 127.0.0.1 的本地服务，不经过互联网。"));
    var ok = el("button", "btn primary", "知道了");
    ok.addEventListener("click", closeModal);
    foot.appendChild(ok);

    modal.appendChild(head);
    modal.appendChild(body);
    modal.appendChild(foot);
    showModal(modal);
  }

  function toast(message, kind, ms) {
    var box = els.toast;
    if (!box) return;
    if (els.toastMsg) els.toastMsg.textContent = message;
    else box.textContent = message;
    var duration = Number(ms) > 0 ? Number(ms) : 2800;
    box.className = "";
    void box.offsetWidth;
    box.style.setProperty("--toast-ms", duration + "ms");
    box.className = "show" + (kind === "success" || kind === "error" ? " " + kind : "");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      box.className = "";
      toastTimer = null;
    }, duration);
  }

  /* =========================================================
     文件载入
     ========================================================= */

  function isAudioFile(file) {
    var name = String(file.name || "").toLowerCase();
    var type = String(file.type || "").toLowerCase();
    if (type.indexOf("audio/") === 0) return true;
    if (type === "video/mp4") return true;
    return /\.(mp3|wav|wave|ogg|oga|m4a|aac|flac|opus|webm|aif|aiff|mp4)$/.test(name);
  }

  function isLyricsFile(file) {
    var name = String(file.name || "").toLowerCase();
    return /\.(lrc|elrc|srt|vtt|ttml|xml|json|txt)$/.test(name);
  }

  async function handleAudioFile(file) {
    if (!file) return;
    toast("正在解码音频…");
    try {
      await engine.loadFile(file);
    } catch (err) {
      toast(err.message || "音频载入失败", "error", 4200);
      return;
    }
    state.audioName = file.name;
    state.playing = false;
    alignCache = null;
    stopTicker();
    if (!state.project.title) {
      state.project.title = file.name.replace(/\.[^.]+$/, "");
    }
    state.bpm = 0;
    state.beatOffset = 0;
    state.showGrid = true;
    state.detecting = false;
    if (state.playhead > engine.duration) state.playhead = 0;
    saveAudioBlob(file);
    renderAll();
    seekTo(Math.min(state.playhead, engine.duration));
    scheduleSave();
    toast("已载入音频 · " + formatDurationText(engine.duration), "success");
    detectBeats(false);
  }

  async function handleLyricsFile(file) {
    if (!file) return;
    var text = "";
    try {
      text = await file.text();
    } catch (e) {
      toast("无法读取歌词文件", "error");
      return;
    }
    var parsed;
    try {
      parsed = F.parseFile(file.name, text, { duration: engine.duration || 0 });
    } catch (err) {
      toast(err.message || "歌词解析失败", "error", 4200);
      return;
    }
    if (!parsed.lines || !parsed.lines.length) {
      toast("没有解析到歌词行，请检查文件内容", "error", 4200);
      return;
    }
    applyParsedLyrics(parsed, file.name);
  }

  function applyParsedLyrics(parsed, fileName) {
    var project = {
      title: parsed.title || state.project.title || "",
      artist: parsed.artist || state.project.artist || "",
      lines: parsed.lines.map(function (line) {
        return {
          id: uid("l"),
          part: line.part || "",
          words: (line.words || []).map(function (w) {
            var item = {
              id: uid("w"),
              text: String(w.text || ""),
              start: Math.max(0, round3(Number(w.start) || 0)),
              end: Math.max(0.02, round3(Number(w.end) || (Number(w.start) || 0) + 0.2))
            };
            if (w.locked) item.locked = true;
            if (w.manual) item.manual = true;
            var c = Number(w.conf != null ? w.conf : w.confidence);
            if (isFinite(c)) item.conf = round3(clamp(c, 0, 1));
            return item;
          })
        };
      })
    };
    if (!project.title && engine.ready) {
      project.title = (state.audioName || "").replace(/\.[^.]+$/, "");
    }
    state.project = sanitizeProject(project);
    state.lyricsName = fileName;
    state.selection = { lineId: null, wordId: null };
    state.playhead = 0;
    state.playing = false;
    stopTicker();
    if (engine.ready) engine.stop();
    pushHistory();
    renderAll();
    timeline.scrollToTime(0, 0);
    scheduleSave();

    var wordCount = allWords().filter(function (w) { return String(w.text || "").trim(); }).length;
    toast("已载入 " + String(parsed.format || "").toUpperCase() + " · " +
      state.project.lines.length + " 行 · " + wordCount + " 字", "success", 3600);
  }

  async function loadDemo() {
    toast("正在合成示例音轨…");
    await new Promise(function (resolve) { setTimeout(resolve, 40); });
    try {
      await engine.loadDemo();
    } catch (err) {
      toast("示例音轨生成失败", "error");
      return;
    }
    try {
      var demoFile = engine.bufferToWavFile("LyricFlow-samples.wav");
      if (demoFile) saveAudioBlob(demoFile);
    } catch (e) { /* 忽略持久化失败 */ }
    state.audioName = "示例音轨 · 合成";
    state.lyricsName = "示例歌词";
    alignCache = null;
    state.bpm = 0;
    state.beatOffset = 0;
    state.showGrid = true;
    state.detecting = false;
    state.project = demoProject();
    state.selection = { lineId: null, wordId: null };
    state.playhead = 0;
    state.playing = false;
    stopTicker();
    resetHistory();
    renderAll();
    timeline.scrollToTime(0, 0);
    seekTo(0);
    scheduleSave();
    toast("示例已就绪：点击行标记即可播放，拖动字块试试", "success", 4200);
    detectBeats(false);
  }

  function demoProject() {
    function line(part, entries) {
      return {
        id: uid("l"),
        part: part || "",
        words: entries.map(function (entry) {
          return { id: uid("w"), text: entry[0], start: entry[1], end: entry[2] };
        })
      };
    }
    return {
      title: "示例 · 回声",
      artist: "LyricFlow",
      lines: [
        line("主歌", [["夜色", 0.9, 1.5], ["沿着", 1.5, 2.05], ["窗棂", 2.05, 2.7], ["慢慢", 2.7, 3.25], ["落下", 3.25, 4.0]]),
        line("主歌", [["灯火", 4.8, 5.4], ["把", 5.4, 5.75], ["影子", 5.75, 6.4], ["拉得", 6.4, 7.0], ["很长", 7.0, 7.8]]),
        line("主歌", [["我把", 8.6, 9.25], ["心事", 9.25, 9.9], ["写进", 9.9, 10.6], ["风里", 10.6, 11.3]]),
        line("主歌", [["等", 12.0, 12.35], ["一场", 12.35, 13.0], ["回声", 13.0, 13.65], ["的", 13.65, 13.95], ["应答", 13.95, 14.7]]),
        line("副歌", [["就让", 15.6, 16.3], ["旋律", 16.3, 16.95], ["穿过", 16.95, 17.6], ["胸膛", 17.6, 18.4]]),
        line("副歌", [["在", 19.2, 19.55], ["每个", 19.55, 20.2], ["沉默", 20.2, 20.8], ["的", 20.8, 21.1], ["夜晚", 21.1, 21.75], ["发亮", 21.75, 22.6]]),
        line("副歌", [["你", 23.4, 23.75], ["听见了", 23.75, 24.5], ["吗", 24.5, 24.85], ["这", 24.85, 25.15], ["无声", 25.15, 25.8], ["的", 25.8, 26.05], ["歌唱", 26.05, 27.0]]),
        line("尾声", [["在", 27.7, 28.15], ["时间", 28.15, 28.85], ["尽头", 28.85, 29.45], ["回响", 29.45, 29.95]])
      ]
    };
  }

  /* =========================================================
     持久化
     ========================================================= */

  var LS_KEY = "lyricflow.session.v1";

  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveTimer = null;
      saveSession();
    }, 350);
  }

  function saveSession() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({
        project: state.project,
        zoom: state.zoom,
        volume: state.volume,
        muted: state.muted,
        metronome: state.metronome,
        metronomeVolume: state.metronomeVolume,
        spectrum: state.spectrum,
        showPlayhead: state.showPlayhead,
        showLyrics: state.showLyrics,
        romaji: state.romaji,
        bpm: state.bpm,
        beatOffset: state.beatOffset,
        showGrid: state.showGrid,
        loopLine: state.loopLine,
        audioName: state.audioName,
        lyricsName: state.lyricsName,
        savedAt: Date.now()
      }));
    } catch (e) { /* 存储失败不阻断编辑 */ }
  }

  function restoreSession() {
    var raw;
    try {
      raw = localStorage.getItem(LS_KEY);
    } catch (e) { return; }
    if (!raw) return;
    var data;
    try { data = JSON.parse(raw); } catch (e) { return; }
    if (!data) return;
    if (data.project) {
      var p = sanitizeProject(data.project);
      if (p.lines.length) {
        state.project = p;
        restoredFromSession = true;
      }
    }
    if (isFinite(data.zoom)) state.zoom = clamp(Number(data.zoom), 30, 420);
    if (isFinite(data.volume)) state.volume = clamp(Number(data.volume), 0, 1);
    state.muted = !!data.muted;
    if (typeof data.metronome === "boolean") state.metronome = data.metronome;
    if (isFinite(data.metronomeVolume)) state.metronomeVolume = clamp(Number(data.metronomeVolume), 0, 1);
    if (typeof data.spectrum === "boolean") state.spectrum = data.spectrum;
    if (typeof data.showPlayhead === "boolean") state.showPlayhead = data.showPlayhead;
    if (typeof data.showLyrics === "boolean") state.showLyrics = data.showLyrics;
    if (typeof data.romaji === "boolean") state.romaji = data.romaji;
    if (typeof data.showGrid === "boolean") state.showGrid = data.showGrid;
    if (isFinite(data.bpm)) state.bpm = clamp(Number(data.bpm), 0, 240);
    if (isFinite(data.beatOffset)) state.beatOffset = Math.max(0, Number(data.beatOffset));
    if (typeof data.loopLine === "boolean") state.loopLine = data.loopLine;
    if (data.audioName) state.audioName = String(data.audioName);
    if (data.lyricsName) state.lyricsName = String(data.lyricsName);
  }

  var dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error("no idb")); return; }
      var req = indexedDB.open("lyricflow", 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains("audio")) db.createObjectStore("audio");
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error("idb error")); };
    });
    return dbPromise;
  }

  async function saveAudioBlob(file) {
    try {
      var db = await openDB();
      await new Promise(function (resolve, reject) {
        var tx = db.transaction("audio", "readwrite");
        tx.objectStore("audio").put({
          blob: file,
          name: file.name,
          type: file.type,
          savedAt: Date.now()
        }, "current");
        tx.oncomplete = resolve;
        tx.onerror = function () { reject(tx.error); };
      });
    } catch (e) { /* 忽略无痕模式 / 配额问题 */ }
  }

  function readAudioBlob() {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction("audio", "readonly");
        var req = tx.objectStore("audio").get("current");
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  async function clearAudioBlob() {
    try {
      var db = await openDB();
      await new Promise(function (resolve) {
        var tx = db.transaction("audio", "readwrite");
        tx.objectStore("audio").delete("current");
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    } catch (e) { /* noop */ }
  }

  async function restoreAudio() {
    var rec;
    try {
      rec = await readAudioBlob();
    } catch (e) { return; }
    if (!rec || !rec.blob) return;
    try {
      await engine.loadBlob(rec.blob, rec.name || "已恢复音频");
      state.audioName = rec.name || "已恢复音频";
      alignCache = null;
      updateEmptyState();
      updateProjectMeta();
      updateProgressUI(state.playhead);
      timeline.render();
      if (state.bpm > 0) {
        updateBpmUI();
        updateSettingsUI();
      } else {
        detectBeats(false);
      }
      toast("已恢复上次的音频", "success", 2000);
    } catch (e) {
      clearAudioBlob();
    }
  }

  /* =========================================================
     UI 绑定
     ========================================================= */

  function cacheEls() {
    [
      "project-title", "project-audio", "project-count",
      "btn-load-audio", "btn-load-lyrics", "btn-add-line", "btn-undo", "btn-redo",
      "zoom", "zoom-label", "btn-zoom-out", "btn-zoom-in",
      "btn-spectrum", "btn-export", "export-menu", "export-wrap", "btn-clear", "btn-help",
      "btn-romaji", "btn-lyrics", "btn-correct", "btn-review", "review-count",
      "btn-detect", "btn-grid", "bpm-input",
      "audio-input", "lyrics-input",
      "empty-state", "empty-load-audio", "empty-load-lyrics", "empty-demo", "empty-help", "drop-overlay",
      "inspector", "insp-close", "insp-word", "insp-line", "insp-line-no",
      "insp-word-index", "insp-text", "insp-start", "insp-end", "insp-dur",
      "btn-split-word", "btn-insert-word-before", "btn-insert-word-after",
      "btn-del-word-merge", "btn-del-word-gap", "btn-join-next", "insp-line-title", "insp-line-count",
      "insp-part", "insp-line-preview", "btn-play-line", "btn-loop-line-insp",
      "btn-edit-line", "btn-del-line", "btn-lock-word", "insp-conf", "btn-lock-line", "btn-correct-line",
      "btn-play", "btn-stop", "btn-loop-line", "btn-playhead", "time-current", "time-total",
      "progress", "progress-fill", "progress-knob",
      "btn-mute", "volume", "vol-label", "modal-root", "toast", "toast-msg", "hq-dot",
      "btn-metronome", "metronome-volume", "metronome-label"
    ].forEach(function (id) { els[camel(id)] = $(id); });
  }

  function camel(id) {
    return id.replace(/-([a-z])/g, function (m, c) { return c.toUpperCase(); });
  }

  function bindUI() {
    els.btnLoadAudio.addEventListener("click", function () { els.audioInput.click(); });
    els.btnLoadLyrics.addEventListener("click", function () { els.lyricsInput.click(); });
    els.emptyLoadAudio.addEventListener("click", function () { els.audioInput.click(); });
    els.emptyLoadLyrics.addEventListener("click", function () { els.lyricsInput.click(); });
    els.emptyDemo.addEventListener("click", loadDemo);
    if (els.emptyHelp) els.emptyHelp.addEventListener("click", openHelp);
    els.btnAddLine.addEventListener("click", addLineAtPlayhead);
    els.btnUndo.addEventListener("click", undo);
    els.btnRedo.addEventListener("click", redo);
    els.btnHelp.addEventListener("click", openHelp);
    els.btnCorrect.addEventListener("click", function () { openCorrectionModal("all"); });
    els.btnReview.addEventListener("click", reviewNext);

    els.projectTitle.addEventListener("input", function () {
      state.project.title = els.projectTitle.value;
      updateDocumentTitle();
      scheduleSave();
    });
    els.projectTitle.addEventListener("blur", function () {
      state.project.title = els.projectTitle.value.trim();
      if (els.projectTitle.value !== state.project.title) els.projectTitle.value = state.project.title;
      updateDocumentTitle();
      scheduleSave();
    });
    els.projectTitle.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); els.projectTitle.blur(); }
    });

    els.audioInput.addEventListener("change", function () {
      var file = els.audioInput.files && els.audioInput.files[0];
      if (file) handleAudioFile(file);
      els.audioInput.value = "";
    });
    els.lyricsInput.addEventListener("change", function () {
      var file = els.lyricsInput.files && els.lyricsInput.files[0];
      if (file) handleLyricsFile(file);
      els.lyricsInput.value = "";
    });

    els.zoom.addEventListener("input", function () {
      var z = Number(els.zoom.value);
      var centerX = timeline.scroller.clientWidth / 2;
      var centerTime = (timeline.scroller.scrollLeft + centerX) / state.zoom;
      setZoom(z, centerTime, centerX);
    });

    function zoomStep(factor) {
      var centerX = timeline.scroller.clientWidth / 2;
      var centerTime = (timeline.scroller.scrollLeft + centerX) / state.zoom;
      setZoom(clamp(state.zoom * factor, 30, 420), centerTime, centerX);
    }
    els.btnZoomIn.addEventListener("click", function () { zoomStep(1.25); });
    els.btnZoomOut.addEventListener("click", function () { zoomStep(0.8); });

    els.btnSpectrum.addEventListener("click", function () {
      state.spectrum = !state.spectrum;
      updateSettingsUI();
      if (!state.spectrum) timeline.clearSpectrum();
      else if (state.playing) {
        var data = engine.getSpectrum();
        if (data) timeline.drawSpectrum(data);
      }
      scheduleSave();
      toast(state.spectrum ? "频谱背景已开启" : "频谱背景已关闭");
    });

    els.btnLyrics.addEventListener("click", function () {
      state.showLyrics = !state.showLyrics;
      updateSettingsUI();
      timeline.updatePlayhead(state.playhead);
      scheduleSave();
    });

    els.btnRomaji.addEventListener("click", function () {
      state.romaji = !state.romaji;
      if (state.romaji) state.showLyrics = true;
      updateSettingsUI();
      timeline.render();
      refreshInspector();
      scheduleSave();
      toast(state.romaji ? "罗马音：开（含汉字的词不显示）" : "罗马音：关", null, 2000);
    });

    els.btnDetect.addEventListener("click", function () { detectBeats(true); });
    els.btnGrid.addEventListener("click", function () {
      if (!(state.bpm > 0)) return;
      state.showGrid = !state.showGrid;
      updateSettingsUI();
      timeline.render();
      scheduleSave();
    });
    els.bpmInput.addEventListener("change", applyManualBpm);
    els.bpmInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); els.bpmInput.blur(); }
    });

    document.querySelectorAll("#btn-loop-line, #btn-loop-line-insp").forEach(function (btn) {
      btn.addEventListener("click", toggleLoopLine);
    });

    els.btnPlay.addEventListener("click", togglePlayback);
    els.btnStop.addEventListener("click", stopPlayback);
    els.btnPlayhead.addEventListener("click", togglePlayheadVisibility);
    els.btnMute.addEventListener("click", function () { setMuted(!state.muted); });

    els.volume.addEventListener("input", function () {
      setVolume(Number(els.volume.value) / 100);
    });
    els.btnMetronome.addEventListener("click", toggleMetronome);
    els.metronomeVolume.addEventListener("input", function () {
      setMetronomeVolume(Number(els.metronomeVolume.value) / 100);
    });

    els.progress.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      e.preventDefault();
      progressDrag = true;
      progressRect = els.progress.getBoundingClientRect();
      seekFromProgress(e);
      window.addEventListener("pointermove", onProgressMove, { passive: false });
      window.addEventListener("pointerup", onProgressUp);
      window.addEventListener("pointercancel", onProgressUp);
    });

    els.modalRoot.addEventListener("click", function (e) {
      if (e.target === els.modalRoot) closeModal();
    });

    // Timeline gestures prevent default on pointerdown, so release focus from
    // toolbar/form controls explicitly; Space and shortcuts then act on the timeline.
    var timelineEl = document.getElementById("timeline");
    if (timelineEl) {
      timelineEl.addEventListener("pointerdown", function () {
        var active = document.activeElement;
        if (active && active !== document.body && active.blur && active.matches &&
            !(active.closest && active.closest("#timeline")) &&
            active.matches("button, a[href], input, select, textarea, summary")) {
          active.blur();
        }
      }, true);
    }

    // 导出菜单
    els.btnExport.addEventListener("click", function (e) {
      e.stopPropagation();
      if (els.exportMenu.classList.contains("hidden") || els.exportMenu.classList.contains("closing")) openExportMenu(false);
      else closeExportMenu();
    });
    els.btnExport.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        openExportMenu(true);
      }
    });
    els.exportMenu.addEventListener("click", function (e) {
      var item = e.target.closest("[data-format]");
      if (item) {
        doExport(item.dataset.format);
        closeExportMenu(true);
      }
    });
    els.exportMenu.addEventListener("keydown", function (e) {
      var items = exportMenuItems();
      if (!items.length) return;
      var idx = items.indexOf(document.activeElement);
      if (e.key === "ArrowDown") { e.preventDefault(); e.stopPropagation(); items[(idx + 1 + items.length) % items.length].focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); items[(idx - 1 + items.length) % items.length].focus(); }
      else if (e.key === "Home") { e.preventDefault(); e.stopPropagation(); items[0].focus(); }
      else if (e.key === "End") { e.preventDefault(); e.stopPropagation(); items[items.length - 1].focus(); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeExportMenu(true); }
      else if (e.key === "Tab") { closeExportMenu(); }
    });
    document.addEventListener("click", function (e) {
      if (!els.exportWrap.contains(e.target)) closeExportMenu();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !els.exportMenu.classList.contains("hidden") && !els.exportMenu.classList.contains("closing")) closeExportMenu(true);
    });

    els.btnClear.addEventListener("click", clearProject);
    els.btnClear.addEventListener("click", function () { closeExportMenu(); });

    bindInspector();
    bindGlobalKeys();
    bindDnD();
    bindProgressFallback();
  }

  function toggleLoopLine() {
    state.loopLine = !state.loopLine;
    updateSettingsUI();
    refreshInspector();
    scheduleSave();
    toast(state.loopLine ? "循环当前行：开" : "循环当前行：关");
  }

  function togglePlayheadVisibility() {
    state.showPlayhead = !state.showPlayhead;
    updateSettingsUI();
    timeline.updatePlayhead(state.playhead);
    scheduleSave();
    toast(state.showPlayhead ? "大播放头：显示" : "大播放头：隐藏（使用段内扫描线）", null, 1500);
  }

  function exportMenuItems() {
    return Array.prototype.slice.call(els.exportMenu.querySelectorAll(".menu-item"));
  }

  function openExportMenu(focusFirst) {
    if (menuCloseTimer) { clearTimeout(menuCloseTimer); menuCloseTimer = 0; }
    els.exportMenu.classList.remove("hidden", "closing");
    els.exportMenu.classList.toggle("instant", !!focusFirst);
    els.btnExport.setAttribute("aria-expanded", "true");
    if (focusFirst) {
      var first = exportMenuItems()[0];
      if (first) first.focus();
    }
  }

  function closeExportMenu(returnFocus) {
    var wasOpen = !els.exportMenu.classList.contains("hidden") && !els.exportMenu.classList.contains("closing");
    if (!wasOpen) return;
    els.btnExport.setAttribute("aria-expanded", "false");
    if (returnFocus) els.btnExport.focus();
    els.exportMenu.classList.add("closing");
    if (menuCloseTimer) clearTimeout(menuCloseTimer);
    menuCloseTimer = setTimeout(function () {
      menuCloseTimer = 0;
      els.exportMenu.classList.add("hidden");
      els.exportMenu.classList.remove("closing", "instant");
    }, 130);
  }

  function seekFromProgress(e) {
    var rect = progressRect || els.progress.getBoundingClientRect();
    var ratio = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    var pd = progressDuration();
    seekTo(ratio * pd);
  }

  function onProgressMove(e) {
    if (!progressDrag) return;
    e.preventDefault();
    progressPending = { clientX: e.clientX };
    if (progressRaf) return;
    progressRaf = requestAnimationFrame(function () {
      progressRaf = 0;
      var pending = progressPending;
      progressPending = null;
      if (pending && progressDrag) seekFromProgress(pending);
    });
  }

  function onProgressUp() {
    if (progressPending) {
      var pending = progressPending;
      progressPending = null;
      seekFromProgress(pending);
    }
    if (progressRaf) {
      cancelAnimationFrame(progressRaf);
      progressRaf = 0;
    }
    progressRect = null;
    progressDrag = null;
    window.removeEventListener("pointermove", onProgressMove);
    window.removeEventListener("pointerup", onProgressUp);
    window.removeEventListener("pointercancel", onProgressUp);
  }

  function bindProgressFallback() {
    // 键盘无障碍：允许左右键在进度条上操作
    els.progress.tabIndex = 0;
    els.progress.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { e.stopPropagation(); seekTo(state.playhead - 1); }
      else if (e.key === "ArrowRight") { e.stopPropagation(); seekTo(state.playhead + 1); }
    });
  }

  function setVolume(v) {
    var next = clamp(Number(v) || 0, 0, 1);
    state.volume = next;
    if (next > 0 && state.muted) state.muted = false;
    engine.setVolume(state.muted ? 0 : state.volume);
    updateMuteUI();
    scheduleSave();
  }

  function setMuted(muted) {
    state.muted = muted;
    engine.setVolume(muted ? 0 : state.volume);
    updateMuteUI();
    scheduleSave();
  }

  function adjustVolume(delta) {
    setVolume(state.volume + delta);
    toast("音量 " + Math.round(state.volume * 100) + "%", null, 1200);
  }

  function doExport(format) {
    if (!state.project.lines.length) {
      toast("还没有可导出的歌词", "error");
      return;
    }
    var result;
    try {
      result = F.exportProject(state.project, format);
    } catch (err) {
      toast(err.message || "导出失败", "error");
      return;
    }
    var base = (state.project.title || state.audioName.replace(/\.[^.]+$/, "") || "lyrics")
      .replace(/[\\/:*?"<>|]+/g, "-").trim() || "lyrics";
    downloadFile(base + "." + result.extension, result.text, result.mime);
    toast("已导出 " + result.label, "success");
  }

  function downloadFile(filename, content, mime) {
    var blob = new Blob([content], { type: mime || "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
  }

  function clearProject() {
    if (!state.project.lines.length && !engine.ready) return;
    var ok = window.confirm("清空当前工程、音频与本地缓存？音频会被移除；歌词清空后可用 Ctrl+Z 找回。");
    if (!ok) return;
    pausePlayback();
    engine.stop();
    engine.buffer = null;
    engine.peaks = null;
    engine.offset = 0;
    state.project = { title: "", artist: "", lines: [] };
    state.audioName = "";
    state.lyricsName = "";
    state.bpm = 0;
    state.beatOffset = 0;
    state.showGrid = true;
    state.detecting = false;
    state.selection = { lineId: null, wordId: null };
    state.playhead = 0;
    state.playing = false;
    alignCache = null;
    stopTicker();
    clearAudioBlob();
    pushHistory();
    try { localStorage.removeItem(LS_KEY); } catch (e) { /* noop */ }
    renderAll();
    timeline.scrollToTime(0, 0);
    timeline.clearSpectrum();
    toast("工程已清空，按 Ctrl+Z 可找回歌词");
  }

  /* =========================================================
     键盘
     ========================================================= */

  function isTypingTarget(target) {
    if (!target) return false;
    var tag = String(target.tagName || "").toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable;
  }

  function bindGlobalKeys() {
    document.addEventListener("keydown", function (e) {
      if (els.modalRoot.classList.contains("show")) {
        if (e.key === "Escape") { e.preventDefault(); closeModal(); return; }
        if (e.key === "Tab") {
          var focusables = getModalFocusables();
          if (!focusables.length) { e.preventDefault(); return; }
          var first = focusables[0];
          var last = focusables[focusables.length - 1];
          var modalBox = els.modalRoot.querySelector(".modal");
          if (e.shiftKey && (document.activeElement === first || document.activeElement === modalBox)) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
          return;
        }
        return;
      }
      if ((e.key === "Enter" || e.key === " ") && e.target && e.target.closest &&
          e.target.closest("button, a[href], summary, [role='button']")) {
        return;
      }
      if (isTypingTarget(e.target)) return;

      var mod = e.ctrlKey || e.metaKey;
      var key = String(e.key || "").toLowerCase();

      if (mod && key === "z") {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
        return;
      }
      if (mod && key === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (key === " ") {
        e.preventDefault();
        togglePlayback();
        return;
      }
      if (key === "arrowleft" || key === "arrowright") {
        e.preventDefault();
        var dir = key === "arrowright" ? 1 : -1;
        if (e.altKey) nudgeSelected(dir * (e.shiftKey ? 0.1 : 0.01));
        else seekTo(state.playhead + dir * (e.shiftKey ? 5 : 1));
        return;
      }
      if (key === "arrowup" || key === "arrowdown") {
        e.preventDefault();
        if (e.ctrlKey) {
          adjustVolume(key === "arrowup" ? 0.05 : -0.05);
        } else {
          selectAdjacentLine(key === "arrowdown" ? 1 : -1);
        }
        return;
      }
      if (mod || e.altKey) return;

      switch (key) {
        case "n":
          e.preventDefault();
          addLineAtPlayhead();
          break;
        case "w":
          e.preventDefault();
          splitSelectedWord();
          break;
        case "k":
          e.preventDefault();
          toggleWordLock();
          break;
        case "l":
          e.preventDefault();
          toggleLoopLine();
          break;
        case "m":
          e.preventDefault();
          setMuted(!state.muted);
          break;
        case "p":
          e.preventDefault();
          togglePlayheadVisibility();
          break;
        case "x":
          e.preventDefault();
          stopPlayback();
          break;
        case "delete":
        case "backspace":
          e.preventDefault();
          deleteSelection();
          break;
        case "enter": {
          e.preventDefault();
          var rec = currentWord();
          if (rec) timeline.editWordInline(rec.word.id);
          else {
            var line = currentLine();
            if (line) openLineEditor(line.id);
          }
          break;
        }
        case "home":
          e.preventDefault();
          seekTo(0);
          break;
        case "end":
          e.preventDefault();
          seekTo(progressDuration());
          break;
        case "[":
          e.preventDefault();
          nudgeSelected(-0.05);
          break;
        case "]":
          e.preventDefault();
          nudgeSelected(0.05);
          break;
        case "escape":
          clearSelection();
          break;
        default:
          break;
      }
    });
  }

  /* =========================================================
     拖拽文件
     ========================================================= */

  function bindDnD() {
    window.addEventListener("dragenter", function (e) {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes("Files")) return;
      e.preventDefault();
      dragDepth++;
      els.dropOverlay.classList.add("show");
    });
    window.addEventListener("dragover", function (e) {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }
    });
    window.addEventListener("dragleave", function (e) {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) els.dropOverlay.classList.remove("show");
    });
    window.addEventListener("drop", async function (e) {
      e.preventDefault();
      dragDepth = 0;
      els.dropOverlay.classList.remove("show");
      var files = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
      if (!files.length) return;
      var audio = files.filter(isAudioFile)[0];
      var lyrics = files.filter(isLyricsFile)[0];
      if (!audio && !lyrics) {
        toast("没有识别到音频或歌词文件", "error");
        return;
      }
      if (audio) await handleAudioFile(audio);
      if (lyrics) await handleLyricsFile(lyrics);
    });
  }

  /* =========================================================
     启动
     ========================================================= */

  function boot() {
    cacheEls();
    if (window.LyricUI) window.LyricUI.init();
    restoreSession();
    engine.setVolume(state.muted ? 0 : state.volume);
    engine.setClickVolume(state.metronomeVolume);
    initTimeline();
    bindUI();

    history = [snapshot()];
    histIdx = 0;
    updateHistoryButtons();

    renderAll();
    timeline.updatePlayhead(state.playhead);

    if (restoredFromSession) {
      toast("已恢复上次编辑的歌词", "success", 2000);
    }

    restoreAudio();
    checkHQ();
    if (window.LyricUI) window.LyricUI.paintAllRanges();

    window.addEventListener("beforeunload", saveSession);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") saveSession();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
