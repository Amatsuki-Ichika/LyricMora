/* =========================================================
   LyricFlow · 智能逐字时间修正
   本地音频分析：中置声道 + 人声频段频谱通量 + 音高持续性，
   在字块原时间附近搜索起音峰；锁定 / 手动校准的字作为锚点。
   ========================================================= */
(function () {
  "use strict";

  var ANALYSIS_SR = 11025;
  var FRAME = 512;
  var HOP = 128;
  var MIN_DUR = 0.008;
  var JOIN_EPS = 0.03;
  var TEXT_RE = /[0-9A-Za-zぁ-ゖァ-ヺー-ヿ㐀-鿿豈-﫿가-힯]/;

  var STRENGTHS = {
    soft: { window: 0.10, spread: 0.32, shiftWindow: 0.30, prior: 0.85, dur: 0.30, maxCand: 8, lineShift: false, label: "保守" },
    normal: { window: 0.30, spread: 0.46, shiftWindow: 0.78, prior: 0.45, dur: 0.14, maxCand: 14, lineShift: false, label: "标准" },
    strong: { window: 0.48, spread: 0.90, shiftWindow: 1.15, prior: 0.22, dur: 0.08, maxCand: 18, lineShift: false, label: "强力" }
  };

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function round3(v) { return Math.round(v * 1000) / 1000; }

  /* ---------------- FFT ---------------- */

  var N = FRAME;
  var HALF = N >> 1;
  var LEVELS = Math.round(Math.log(N) / Math.LN2);
  var REV = new Uint16Array(N);
  var COS = new Float32Array(HALF);
  var SIN = new Float32Array(HALF);
  var WINDOW = new Float32Array(N);

  (function initTables() {
    for (var i = 0; i < N; i++) {
      var x = i, r = 0;
      for (var b = 0; b < LEVELS; b++) {
        r = (r << 1) | (x & 1);
        x >>= 1;
      }
      REV[i] = r;
      WINDOW[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
    }
    for (i = 0; i < HALF; i++) {
      COS[i] = Math.cos((2 * Math.PI * i) / N);
      SIN[i] = -Math.sin((2 * Math.PI * i) / N);
    }
  })();

  function fft(re, im) {
    for (var i = 0; i < N; i++) {
      var j = REV[i];
      if (j > i) {
        var tr = re[i]; re[i] = re[j]; re[j] = tr;
        var ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }
    for (var size = 2; size <= N; size <<= 1) {
      var half = size >> 1;
      var step = N / size;
      for (i = 0; i < N; i += size) {
        for (var k = 0, t = 0; k < half; k++, t += step) {
          var wr = COS[t], wi = SIN[t];
          var ia = i + k, ib = ia + half;
          var xr = re[ib] * wr - im[ib] * wi;
          var xi = re[ib] * wi + im[ib] * wr;
          re[ib] = re[ia] - xr;
          im[ib] = im[ia] - xi;
          re[ia] += xr;
          im[ia] += xi;
        }
      }
    }
  }

  /* ---------------- 下采样到单声道 ---------------- */

  function monoDownsample(buffer) {
    var sr = Number(buffer.sampleRate) || 44100;
    var nch = Math.min(2, Number(buffer.numberOfChannels) || 1);
    var ch0 = buffer.getChannelData(0);
    var ch1 = nch > 1 ? buffer.getChannelData(1) : null;
    var len = Number(buffer.length) || ch0.length;
    var ratio = sr / ANALYSIS_SR;
    var i, o;

    if (ratio < 1.12) {
      var mid = new Float32Array(len);
      var side = ch1 ? new Float32Array(len) : null;
      if (ch1) {
        for (i = 0; i < len; i++) {
          mid[i] = (ch0[i] + ch1[i]) * 0.5;
          side[i] = (ch0[i] - ch1[i]) * 0.5;
        }
      } else {
        mid.set(ch0);
      }
      return { mid: mid, side: side, sr: sr };
    }

    var block = Math.max(2, Math.round(ratio));
    var halfBlock = block >> 1;
    var outLen = Math.floor(len / ratio);
    var midOut = new Float32Array(outLen);
    var sideOut = ch1 ? new Float32Array(outLen) : null;
    for (o = 0; o < outLen; o++) {
      var center = Math.round(o * ratio);
      var from = center - halfBlock;
      var sumM = 0, sumS = 0, cnt = 0;
      for (var b = 0; b < block; b++) {
        var idx = from + b;
        if (idx < 0 || idx >= len) continue;
        if (ch1) {
          sumM += (ch0[idx] + ch1[idx]) * 0.5;
          sumS += (ch0[idx] - ch1[idx]) * 0.5;
        } else {
          sumM += ch0[idx];
        }
        cnt++;
      }
      if (cnt) {
        midOut[o] = sumM / cnt;
        if (sideOut) sideOut[o] = sumS / cnt;
      }
    }
    return { mid: midOut, side: sideOut, sr: sr / ratio };
  }

  /* ---------------- 特征提取 ---------------- */

  function percentile(sorted, p) {
    if (!sorted.length) return 0;
    var idx = clamp(Math.floor(sorted.length * p), 0, sorted.length - 1);
    return sorted[idx];
  }

  function normalize(raw, loP, hiP) {
    var copy = Array.prototype.slice.call(raw);
    copy.sort(function (a, b) { return a - b; });
    var lo = percentile(copy, loP);
    var hi = percentile(copy, hiP);
    if (!(hi > lo + 1e-9)) hi = lo + 1e-6;
    var out = new Float32Array(raw.length);
    for (var i = 0; i < raw.length; i++) {
      out[i] = clamp((raw[i] - lo) / (hi - lo), 0, 1);
    }
    return out;
  }

  function forwardMax(arr, frames) {
    var out = new Float32Array(arr.length);
    for (var i = 0; i < arr.length; i++) {
      var end = Math.min(arr.length - 1, i + frames);
      var m = 0;
      for (var j = i; j <= end; j++) if (arr[j] > m) m = arr[j];
      out[i] = m;
    }
    return out;
  }

  async function analyze(buffer, options) {
    options = options || {};
    if (!buffer || !buffer.getChannelData || !buffer.length) return null;
    var down = monoDownsample(buffer);
    var mid = down.mid;
    var side = down.side;
    var sr = down.sr;
    var total = Math.max(0, Math.floor((mid.length - FRAME) / HOP) + 1);
    if (total < 60) return null;

    var flux = new Float32Array(total);
    var energy = new Float32Array(total);
    var centerScore = new Float32Array(total);
    var re = new Float32Array(N);
    var im = new Float32Array(N);
    var sre = new Float32Array(N);
    var sim = new Float32Array(N);
    var mag = new Float32Array(HALF);
    var sideMag = new Float32Array(HALF);
    var logMag = new Float32Array(HALF);
    var centerW = new Float32Array(HALF);
    for (var cw = 0; cw < HALF; cw++) centerW[cw] = 1;
    var fastLog = new Float32Array(HALF);
    var slowLog = new Float32Array(HALF);
    var weights = new Float32Array(HALF);
    var binHz = sr / N;

    var energyLo = Math.max(2, Math.floor(300 / binHz));
    var energyHi = Math.min(HALF - 1, Math.ceil(3500 / binHz));
    for (var k = 1; k < HALF; k++) {
      var f = k * binHz;
      var w = 0;
      if (f >= 200 && f <= 4500) {
        if (f < 300) w = 0.25 + ((f - 200) / 100) * 0.75;
        else if (f <= 2800) w = 1;
        else w = 0.75 - Math.min(0.35, ((f - 2800) / 1700) * 0.35);
      }
      weights[k] = w;
    }

    // 旋律线状态：65–750 Hz
    var f0Lo = Math.max(3, Math.ceil(65 / binHz));
    var f0Hi = Math.min(HALF - 2, Math.floor(750 / binHz));
    var states = Math.max(8, f0Hi - f0Lo + 1);
    var sal = new Float32Array(total * states);
    var back = new Uint8Array(total * states);
    var track = new Uint8Array(total);
    var prevScore = new Float32Array(states);
    var curScore = new Float32Array(states);
    var chunk = 640;

    for (var start = 0; start < total; start += chunk) {
      if (options.shouldCancel && options.shouldCancel()) return null;
      var end = Math.min(total, start + chunk);
      for (var fi = start; fi < end; fi++) {
        var off = fi * HOP;
        for (var n = 0; n < N; n++) {
          re[n] = mid[off + n] * WINDOW[n];
          im[n] = 0;
        }
        fft(re, im);

        for (k = 1; k < HALF; k++) {
          var m = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
          mag[k] = m;
          logMag[k] = Math.log(1 + m * 8);
        }

        if (side) {
          for (n = 0; n < N; n++) {
            sre[n] = side[off + n] * WINDOW[n];
            sim[n] = 0;
          }
          fft(sre, sim);
          for (k = 1; k < HALF; k++) {
            var sm = Math.sqrt(sre[k] * sre[k] + sim[k] * sim[k]);
            sideMag[k] = sm;
            var denom = mag[k] + sm * 0.7 + 1e-9;
            centerW[k] = clamp((mag[k] - sm * 0.7) / denom, 0, 1);
          }
        }

        var f1 = 0, f3 = 0;
        if (fi === 0) {
          fastLog.set(logMag);
          slowLog.set(logMag);
        } else {
          for (k = 1; k < HALF; k++) {
            var wgt = weights[k] * (0.22 + 0.78 * centerW[k]);
            var df = logMag[k] - fastLog[k];
            var ds = logMag[k] - slowLog[k];
            if (df > 0) f1 += df * wgt;
            if (ds > 0) f3 += ds * wgt;
            fastLog[k] += df * 0.3;
            slowLog[k] += ds * 0.09;
          }
        }
        flux[fi] = f1 * 0.64 + f3 * 0.36;

        var e = 0, cs = 0, csum = 0;
        for (k = energyLo; k <= energyHi; k++) {
          var mw = mag[k] * mag[k];
          e += mw * (0.28 + 0.72 * centerW[k]);
          cs += centerW[k] * mw;
          csum += mw;
        }
        energy[fi] = Math.log1p(e * 160);
        centerScore[fi] = csum > 0 ? cs / csum : 0.5;

        var base = 0;
        var salOff = fi * states;
        for (var si = 0; si < states; si++) {
          var k0 = f0Lo + si;
          var s = logMag[k0] + 0.9 * logMag[2 * k0] + 0.7 * logMag[3 * k0];
          if (4 * k0 < HALF) s += 0.5 * logMag[4 * k0];
          if (5 * k0 < HALF) s += 0.3 * logMag[5 * k0];
          sal[salOff + si] = s;
          if (s > base) base = s;
        }

        if (fi === 0) {
          for (si = 0; si < states; si++) {
            prevScore[si] = sal[salOff + si] - base;
          }
        } else {
          for (si = 0; si < states; si++) {
            var bestPrev = -Infinity;
            var bestState = 0;
            var from = Math.max(0, si - 4);
            var to = Math.min(states - 1, si + 4);
            for (var pj = from; pj <= to; pj++) {
              var ratio = (f0Lo + si) / (f0Lo + pj);
              var semis = Math.abs(12 * Math.log(ratio) / Math.LN2);
              var trans = 0.16 * Math.min(7, semis) + (semis > 7 ? 0.9 : 0);
              var val = prevScore[pj] - trans;
              if (val > bestPrev) { bestPrev = val; bestState = pj; }
            }
            curScore[si] = bestPrev + (sal[salOff + si] - base);
            back[salOff + si] = bestState;
          }
          var tmp = prevScore; prevScore = curScore; curScore = tmp;
        }
      }
      if (options.onProgress) {
        options.onProgress(0.04 + 0.88 * (end / total), "分析人声旋律");
      }
      await new Promise(function (resolve) { setTimeout(resolve, 0); });
    }

    if (options.shouldCancel && options.shouldCancel()) return null;

    var st = 0;
    for (var sj = 0; sj < states; sj++) {
      if (prevScore[sj] > prevScore[st]) st = sj;
    }
    track[total - 1] = st;
    for (var bi = total - 2; bi >= 0; bi--) {
      st = back[(bi + 1) * states + st];
      track[bi] = st;
    }

    var mel = new Float32Array(total);
    var melFlux = new Float32Array(total);
    var fastMel = 0;
    var slowMel = 0;
    for (var mi = 0; mi < total; mi++) {
      mel[mi] = sal[mi * states + track[mi]];
      if (mi === 0) {
        fastMel = mel[0];
        slowMel = mel[0];
      } else {
        var mf = Math.max(0, mel[mi] - fastMel);
        var ms = Math.max(0, mel[mi] - slowMel);
        melFlux[mi] = mf * 0.65 + ms * 0.35;
        fastMel += (mel[mi] - fastMel) * 0.32;
        slowMel += (mel[mi] - slowMel) * 0.09;
      }
    }

    var fluxN = normalize(flux, 0.55, 0.985);
    var melFluxN = normalize(melFlux, 0.55, 0.995);
    var melN = normalize(mel, 0.42, 0.9);
    var energyN = normalize(energy, 0.08, 0.9);
    var melSustain = forwardMax(melN, Math.max(3, Math.round((0.14 * sr) / HOP)));
    var energySustain = forwardMax(energyN, Math.max(3, Math.round((0.14 * sr) / HOP)));

    var pitchHz = new Float32Array(total);
    for (var pi = 0; pi < total; pi++) pitchHz[pi] = (f0Lo + track[pi]) * binHz;

    // 换音起音：新字常常伴随音高改变；用后续稳定度过滤八度误判
    var pitchChange = new Float32Array(total);
    for (var pci = 1; pci < total; pci++) {
      var prevHz = pitchHz[pci - 1];
      var nowHz = pitchHz[pci];
      if (prevHz < 30 || nowHz < 30) continue;
      var semis = Math.abs((12 * Math.log(nowHz / prevHz)) / Math.LN2);
      var stable = 1;
      if (pci + 3 < total) {
        var afterHz = pitchHz[pci + 3];
        var semisAfter = afterHz > 30 ? Math.abs((12 * Math.log(afterHz / nowHz)) / Math.LN2) : 0;
        stable = semisAfter < 1.7 ? 1 : 0.35;
      }
      var pc = clamp((semis - 0.42) / 1.5, 0, 1);
      pitchChange[pci] = pc * stable * (0.35 + 0.65 * melSustain[pci]);
    }

    var rawOnset = new Float32Array(total);
    for (var oi = 0; oi < total; oi++) {
      var melodic = 0.36 * fluxN[oi] + 0.42 * melFluxN[oi] + 0.22 * pitchChange[oi];
      rawOnset[oi] = melodic * (0.3 + 0.7 * melSustain[oi]) * (0.55 + 0.45 * centerScore[oi]);
    }
    var onset = new Float32Array(total);
    for (oi = 0; oi < total; oi++) {
      var a = rawOnset[oi - 1] || 0;
      var b = rawOnset[oi];
      var c = rawOnset[oi + 1] || 0;
      onset[oi] = a * 0.2 + b * 0.6 + c * 0.2;
    }

    // 前 30–120ms 内的起音强度：用于避免把字头吸到同一音节的后段峰
    var preMax = new Float32Array(total);
    var preFrom = Math.max(2, Math.round((0.05 * sr) / HOP));
    var preTo = Math.max(preFrom + 1, Math.round((0.15 * sr) / HOP));
    for (var pmi = 0; pmi < total; pmi++) {
      var lo = Math.max(0, pmi - preTo);
      var hi = pmi - preFrom;
      var pm = 0;
      for (var pj = lo; pj <= hi; pj++) if (onset[pj] > pm) pm = onset[pj];
      preMax[pmi] = pm;
    }

    if (options.onProgress) options.onProgress(1, "分析完成");

    return {
      fps: sr / HOP,
      hop: HOP / sr,
      sr: sr,
      frame: FRAME,
      frames: total,
      duration: mid.length / sr,
      onset: onset,
      sustain: melSustain,
      preMax: preMax,
      debug: {
        flux: fluxN,
        melodyFlux: melFluxN,
        melody: melN,
        melodySustain: melSustain,
        energySustain: energySustain,
        center: centerScore,
        pitchHz: pitchHz,
        pitchChange: pitchChange
      }
    };
  }

  /* ---------------- 采样与峰值 ---------------- */

  function sampleAt(arr, t, fps) {
    var x = t * fps;
    if (x <= 0) return arr[0] || 0;
    if (x >= arr.length - 1) return arr[arr.length - 1] || 0;
    var i = Math.floor(x);
    var f = x - i;
    return arr[i] * (1 - f) + arr[i + 1] * f;
  }

  function findPeaks(analysis, lo, hi, minValue, maxCount) {
    var env = analysis.onset;
    var fps = analysis.fps;
    var i0 = Math.max(1, Math.floor(lo * fps));
    var i1 = Math.min(env.length - 2, Math.ceil(hi * fps));
    var peaks = [];
    for (var i = i0; i <= i1; i++) {
      var v = env[i];
      if (v < minValue) continue;
      if (v < env[i - 1] || v < env[i + 1]) continue;
      var denom = env[i - 1] - 2 * v + env[i + 1];
      var delta = Math.abs(denom) > 1e-7 ? (0.5 * (env[i - 1] - env[i + 1])) / denom : 0;
      if (!(delta > -1 && delta < 1)) delta = 0;
      peaks.push({ t: (i + delta) / fps, v: v });
    }
    if (!peaks.length) {
      var bi = clamp(Math.round(((lo + hi) / 2) * fps), i0, i1);
      var best = { i: bi, v: env[bi] };
      for (i = i0; i <= i1; i++) if (env[i] > best.v) best = { i: i, v: env[i] };
      if (best.v >= minValue * 0.55) peaks.push({ t: best.i / fps, v: best.v });
    }
    peaks.sort(function (a, b) { return b.v - a.v; });
    if (peaks.length > maxCount) peaks.length = maxCount;
    peaks.sort(function (a, b) { return a.t - b.t; });
    return peaks;
  }

  /* ---------------- 边界模型 ---------------- */

  function hasText(word) {
    return TEXT_RE.test(String((word && word.text) || ""));
  }

  function isAnchor(word, options) {
    if (!word) return true;
    if (!hasText(word)) return true;
    if (word.locked) return true;
    if (options.anchorManual && word.manual) return true;
    return false;
  }

  function lineWords(line) {
    var list = (line.words || []).filter(function (w) {
      return w && isFinite(w.start) && isFinite(w.end);
    }).slice().sort(function (a, b) {
      return (a.start - b.start) || (a.end - b.end);
    });
    // 0ms 标点/占位符无法独立对齐，保留原时间，不参与本次吸附
    var out = [];
    var lastStart = -Infinity;
    for (var i = 0; i < list.length; i++) {
      var w = list[i];
      if (!hasText(w)) continue;
      if (w.end - w.start < 0.004) continue;
      if (w.start - lastStart < 0.002) continue;
      out.push(w);
      lastStart = w.start;
    }
    return out;
  }

  function buildBoundaries(words, options) {
    if (!words.length) return null;
    var bounds = [];

    function anchorOf(w) { return isAnchor(w, options); }

    bounds.push({
      prior: words[0].start,
      time: words[0].start,
      kind: "onset",
      wi: 0,
      pinned: anchorOf(words[0]),
      type: "start"
    });

    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      var nx = words[i + 1];
      if (nx) {
        var gap = nx.start - w.end;
        if (gap <= JOIN_EPS) {
          var pinned = anchorOf(w) || anchorOf(nx);
          var at = nx.start;
          if (anchorOf(nx)) at = nx.start;
          else if (anchorOf(w)) at = w.end;
          bounds.push({
            prior: at,
            time: at,
            kind: "onset",
            wi: i + 1,
            pinned: pinned,
            type: "shared"
          });
        } else {
          bounds.push({
            prior: w.end,
            time: w.end,
            kind: "end",
            wi: i,
            pinned: true,
            type: "gapEnd"
          });
          bounds.push({
            prior: nx.start,
            time: nx.start,
            kind: "onset",
            wi: i + 1,
            pinned: anchorOf(nx),
            type: "start"
          });
        }
      } else {
        bounds.push({
          prior: w.end,
          time: w.end,
          kind: "end",
          wi: i,
          pinned: true,
          type: "lineEnd"
        });
      }
    }
    return { bounds: bounds };
  }

  function median(values) {
    if (!values.length) return 0;
    var arr = values.slice().sort(function (a, b) { return a - b; });
    var mid = arr.length >> 1;
    return arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
  }

  function estimateLineShift(analysis, bounds, cfg, spacing) {
    var points = [];
    for (var bi = 0; bi < bounds.length; bi++) {
      var bb = bounds[bi];
      if (bb.kind === "onset" && !bb.pinned) points.push(bb.prior);
    }
    var n = points.length;
    if (n < 3) return { shift: 0, base: 0, best: 0, points: n };

    var maxShift = Math.min(cfg.shiftWindow, spacing * 0.52 + 0.02);
    var step = analysis.hop;
    var steps = Math.max(1, Math.floor(maxShift / step));
    var env = analysis.onset;
    var fps = analysis.fps;
    var i;

    function avgAt(shift) {
      var sum = 0;
      for (i = 0; i < n; i++) {
        sum += Math.min(0.7, sampleAt(env, points[i] + shift, fps));
      }
      var offEdge = Math.abs(shift) / Math.max(0.02, spacing);
      return sum / n - 0.10 * Math.exp(-0.5 * Math.pow((offEdge - 1) / 0.16, 2));
    }

    var base = avgAt(0);
    var best = base;
    var bestS = 0;
    var scores = new Array(steps * 2 + 1);
    for (var k = -steps; k <= steps; k++) {
      var s = k * step;
      var sc = avgAt(s);
      scores[k + steps] = sc;
      if (sc > best) { best = sc; bestS = s; }
    }

    if (!bestS || Math.abs(bestS) < 0.028) return { shift: 0, base: base, best: best, points: n };
    if (best - base < 0.15) return { shift: 0, base: base, best: best, points: n };

    var improved = 0;
    var worsened = 0;
    for (i = 0; i < n; i++) {
      var v0 = sampleAt(env, points[i], fps);
      var v1 = sampleAt(env, points[i] + bestS, fps);
      if (v1 > v0 + 0.04) improved++;
      else if (v0 > v1 + 0.08) worsened++;
    }
    if (improved < Math.ceil(n * 0.6) || worsened > Math.floor(n * 0.25)) {
      return { shift: 0, base: base, best: best, points: n };
    }

    var centerIdx = Math.round(bestS / step) + steps;
    if (centerIdx > 0 && centerIdx < scores.length - 1) {
      var y0 = scores[centerIdx - 1];
      var y1 = scores[centerIdx];
      var y2 = scores[centerIdx + 1];
      var denom = y0 - 2 * y1 + y2;
      if (Math.abs(denom) > 1e-7) {
        var delta = (0.5 * (y0 - y2)) / denom;
        if (Math.abs(delta) < 0.9) bestS += delta * step;
      }
    }
    return { shift: bestS, base: base, best: best, points: n };
  }

  function localSpacing(words, wi) {
    var start = words[wi].start;
    var prev = wi > 0 ? start - words[wi - 1].start : Infinity;
    var next = wi < words.length - 1 ? words[wi + 1].start - start : Infinity;
    var d = Math.min(prev, next);
    if (!isFinite(d) || d <= 0.02) d = 0.4;
    return clamp(d, 0.06, 1.2);
  }

  function scoreCandidate(analysis, t, prior, window, cfg) {
    var on = sampleAt(analysis.onset, t, analysis.fps);
    var sus = sampleAt(analysis.sustain, t + 0.09, analysis.fps);
    var d = Math.abs(t - prior);
    var priorOn = sampleAt(analysis.onset, prior, analysis.fps);
    var stay = d <= 0.022 ? 0.035 + 0.08 * priorOn : 0;
    var r = d / Math.max(window, 0.025);
    var priorPen = cfg.prior * Math.min(1, r * r);
    var pre = analysis.preMax ? sampleAt(analysis.preMax, t, analysis.fps) : 0;
    var earlyPen = 0;
    if (d > 0.012 && t > prior && pre > on * 0.65) {
      earlyPen = 0.06 + 0.08 * Math.min(1, pre / Math.max(on, 0.05));
    }
    var score = 0.78 * on + 0.22 * sus - priorPen - earlyPen + stay;
    return { t: t, on: on, sus: sus, score: score, shift: t - prior };
  }

  /* ---------------- 单行动态规划 ---------------- */

  function solveLine(analysis, line, cfg, options) {
    var words = lineWords(line);
    if (!words.length) return null;
    var built = buildBoundaries(words, options);
    if (!built) return null;
    var bounds = built.bounds;

    var allPinned = true;
    for (var bp = 0; bp < bounds.length; bp++) {
      if (!bounds[bp].pinned) { allPinned = false; break; }
    }
    if (allPinned) {
      var lockedUpdates = words.map(function (w) {
        return {
          id: w.id,
          start: w.start,
          end: w.end,
          conf: 1,
          shift: 0,
          moved: false,
          anchor: isAnchor(w, options)
        };
      });
      return { updates: lockedUpdates, words: words, shifts: [], debug: [] };
    }

    var starts = words.map(function (w) { return w.start; });
    var spacings = words.map(function (w, i) { return localSpacing(words, i); });
    var medSpacing = median(spacings) || 0.35;

    // 按固定边界切段，估计整段统一偏移
    var segStart = 0;
    var shifts = [];
    var shiftDebug = [];
    for (var i = 0; i <= bounds.length; i++) {
      var atEnd = i === bounds.length;
      var isFixed = !atEnd && (bounds[i].pinned || bounds[i].kind !== "onset");
      if (atEnd || isFixed) {
        if (i - segStart > 0) {
          var seg = bounds.slice(segStart, i);
          var segSpacing = 0.35;
          var sw = seg.filter(function (b) { return !b.pinned; }).map(function (b) { return spacings[b.wi]; });
          if (sw.length) segSpacing = median(sw) || 0.35;
          var est = estimateLineShift(analysis, seg, cfg, segSpacing);
          if (est.shift && options.useLineShift !== false && cfg.lineShift !== false) {
            shifts.push(est.shift);
            for (var s = 0; s < seg.length; s++) {
              var sb = seg[s];
              if (sb.pinned || sb.kind !== "onset") continue;
              sb.prior = Math.max(0, sb.prior + est.shift);
            }
          }
          if (options.debug) shiftDebug.push(est);
        }
        segStart = i + 1;
      }
    }

    // 每个边界生成候选
    var cands = new Array(bounds.length);
    for (i = 0; i < bounds.length; i++) {
      var b = bounds[i];
      var list = [];
      if (b.pinned || b.kind !== "onset") {
        list.push(scoreCandidate(analysis, b.prior, b.prior, 0.02, cfg));
        list[0].score = 0;
        cands[i] = list;
        continue;
      }
      var spacing = spacings[b.wi] || medSpacing;
      var W = Math.min(cfg.window, spacing * cfg.spread + 0.045);
      W = Math.max(0.055, W);
      var lo = Math.max(0.001, b.prior - W);
      var hi = Math.min(analysis.duration, b.prior + W);
      var peaks = findPeaks(analysis, lo, hi, 0.075, cfg.maxCand);
      var seen = [];
      for (var p = 0; p < peaks.length; p++) {
        var c = scoreCandidate(analysis, peaks[p].t, b.prior, W, cfg);
        c.on = Math.max(c.on, peaks[p].v);
        list.push(c);
        seen.push(peaks[p].t);
      }
      var priorCand = scoreCandidate(analysis, b.prior, b.prior, W, cfg);
      var dup = false;
      for (var q = 0; q < seen.length; q++) {
        if (Math.abs(seen[q] - b.prior) < analysis.hop * 1.2) { dup = true; break; }
      }
      if (!dup) list.push(priorCand);
      list.sort(function (a, b2) {
        return Math.abs(a.t - b.prior) - Math.abs(b2.t - b.prior);
      });
      // 保证“保持原位”一定在候选里
      var hasPrior = false;
      for (q = 0; q < list.length; q++) {
        if (Math.abs(list[q].t - b.prior) < 1e-6) { hasPrior = true; break; }
      }
      if (!hasPrior) list.push(priorCand);
      cands[i] = list;
    }

    // DP
    var K = bounds.length;
    var dp = new Array(K);
    var back = new Array(K);
    dp[0] = cands[0].map(function (c) { return c.score; });
    back[0] = cands[0].map(function () { return -1; });

    for (i = 1; i < K; i++) {
      var prevC = cands[i - 1];
      var curC = cands[i];
      var prevPrior = bounds[i - 1].prior;
      var curPrior = bounds[i].prior;
      var priorDur = curPrior - prevPrior;
      if (!(priorDur >= MIN_DUR)) priorDur = MIN_DUR;
      var prevW = Math.max(0.06, (bounds[i - 1].kind === "onset" ? Math.min(cfg.window, (spacings[bounds[i - 1].wi] || medSpacing) * cfg.spread + 0.045) : 0.06));
      var curW = Math.max(0.06, (bounds[i].kind === "onset" ? Math.min(cfg.window, (spacings[bounds[i].wi] || medSpacing) * cfg.spread + 0.045) : 0.06));

      dp[i] = new Array(curC.length);
      back[i] = new Array(curC.length);
      for (var cj = 0; cj < curC.length; cj++) {
        var best = -Infinity;
        var bestI = -1;
        var tj = curC[cj].t;
        for (var ci = 0; ci < prevC.length; ci++) {
          var ti = prevC[ci].t;
          var dur = tj - ti;
          if (!(dur >= MIN_DUR)) continue;
          var ratio = Math.max(MIN_DUR, dur) / Math.max(MIN_DUR, priorDur);
          var durPen = cfg.dur * Math.min(0.7, Math.abs(Math.log(ratio)));
          var sa = ti - prevPrior;
          var sb = tj - curPrior;
          var contPen = 0;
          if (bounds[i - 1].kind === "onset" && bounds[i].kind === "onset") {
            var scale = Math.max(0.06, (prevW + curW) / 2);
            contPen = 0.20 * Math.min(1, Math.abs(sa - sb) / scale);
          }
          var val = dp[i - 1][ci] - durPen - contPen;
          if (val > best) { best = val; bestI = ci; }
        }
        if (bestI < 0) {
          dp[i][cj] = -Infinity;
          back[i][cj] = -1;
        } else {
          dp[i][cj] = best + curC[cj].score;
          back[i][cj] = bestI;
        }
      }
      var any = false;
      for (cj = 0; cj < dp[i].length; cj++) if (isFinite(dp[i][cj])) { any = true; break; }
      if (!any) return { failed: true, words: words };
    }

    var endBest = -Infinity;
    var endIdx = -1;
    for (var j = 0; j < dp[K - 1].length; j++) {
      if (dp[K - 1][j] > endBest) { endBest = dp[K - 1][j]; endIdx = j; }
    }
    if (endIdx < 0) return { failed: true, words: words };

    var path = new Array(K);
    var idx = endIdx;
    for (i = K - 1; i >= 0; i--) {
      path[i] = cands[i][idx];
      idx = back[i][idx];
    }

    // 抑制没有起音证据的微小移动
    for (i = 0; i < K; i++) {
      var pb = bounds[i];
      if (pb.pinned || pb.kind !== "onset") {
        path[i].t = pb.prior;
        continue;
      }
      var priorOn = sampleAt(analysis.onset, pb.prior, analysis.fps);
      if (Math.abs(path[i].t - pb.prior) > 0.008 && path[i].on < 0.14) {
        path[i].t = pb.prior;
        path[i].on = priorOn;
        path[i].shift = 0;
      } else if (Math.abs(path[i].t - pb.prior) < 0.045 && path[i].on < priorOn + 0.18) {
        path[i].t = pb.prior;
        path[i].on = priorOn;
        path[i].shift = 0;
      }
    }

    var startTimes = new Array(words.length);
    var startConf = new Array(words.length);
    for (i = 0; i < K; i++) {
      var b2 = bounds[i];
      if (b2.kind === "onset") {
        var chosen = path[i];
        startTimes[b2.wi] = chosen.t;
        var conf;
        if (b2.pinned) {
          conf = 1;
        } else {
          conf = 0.30 + 0.52 * chosen.on;
          if (Math.abs(chosen.shift) <= 0.022) {
            conf += 0.12 + 0.08 * sampleAt(analysis.onset, b2.prior, analysis.fps);
          }
          if (chosen.on >= 0.55) conf += 0.07;
          conf = clamp(conf, 0, 1);
        }
        startConf[b2.wi] = conf;
      }
    }

    var updates = [];
    for (i = 0; i < words.length; i++) {
      var w = words[i];
      var newStart = startTimes[i];
      if (!isFinite(newStart)) newStart = w.start;
      if (isAnchor(w, options)) {
        newStart = w.start;
        startConf[i] = 1;
      }
      if (newStart < 0) newStart = 0;

      var newEnd = w.end;
      if (!isAnchor(w, options)) {
        var nx = words[i + 1];
        var joined = nx && (nx.start - w.end <= JOIN_EPS);
        if (joined) {
          newEnd = startTimes[i + 1];
          if (!isFinite(newEnd)) newEnd = nx.start;
          if (newEnd <= newStart + MIN_DUR) newStart = Math.max(0, newEnd - MIN_DUR);
        } else {
          newEnd = w.end + (newStart - w.start);
          if (newEnd < newStart + MIN_DUR) newEnd = newStart + MIN_DUR;
          if (nx && newEnd > nx.start) {
            var nextNew = startTimes[i + 1];
            if (!isFinite(nextNew)) nextNew = nx.start;
            if (nextNew > newStart + MIN_DUR) newEnd = Math.min(newEnd, nextNew);
            else newEnd = newStart + MIN_DUR;
          }
        }
      }

      newStart = round3(newStart);
      newEnd = round3(newEnd);
      var shift = newStart - w.start;
      var moved = Math.abs(shift) >= 0.012;
      updates.push({
        id: w.id,
        start: newStart,
        end: newEnd,
        conf: round3(startConf[i] == null ? 1 : startConf[i]),
        shift: shift,
        moved: moved,
        anchor: isAnchor(w, options)
      });
    }

    // 收尾：超短字、极小间隙也要保持可用的时间顺序
    for (i = 0; i < updates.length; i++) {
      var u = updates[i];
      if (u.end < u.start + MIN_DUR) u.end = round3(u.start + MIN_DUR);
      if (i < updates.length - 1) {
        var nu = updates[i + 1];
        if (nu.start <= u.start) {
          nu.start = round3(u.start + MIN_DUR);
          if (nu.end < nu.start + MIN_DUR) nu.end = round3(nu.start + MIN_DUR);
          nu.shift = round3(nu.start - words[i + 1].start);
          nu.moved = Math.abs(nu.shift) >= 0.012;
          nu.conf = Math.min(nu.conf, 0.55);
        }
        if (u.end > nu.start + 0.0005) {
          u.end = nu.start > u.start + MIN_DUR ? round3(nu.start) : round3(u.start + MIN_DUR);
        }
        if (u.end <= u.start) u.end = round3(u.start + MIN_DUR);
      }
    }

    return {
      updates: updates,
      words: words,
      shifts: shifts,
      debug: shiftDebug,
      pathDebug: options.debug ? {
        bounds: bounds.map(function (b) {
          return { prior: b.prior, kind: b.kind, type: b.type, wi: b.wi, pinned: b.pinned };
        }),
        path: path.map(function (p) {
          return { t: p.t, on: p.on, sus: p.sus, score: p.score };
        }),
        startTimes: startTimes,
        startConf: startConf
      } : null
    };
  }

  /* ---------------- 对外：修正计划 ---------------- */

  function plan(project, analysis, options) {
    options = options || {};
    if (!project || !analysis) return { updates: [], stats: emptyStats() };
    var cfg = STRENGTHS[options.strength] || STRENGTHS.normal;
    var opts = {
      anchorManual: options.anchorManual !== false,
      useLineShift: options.useLineShift !== false,
      debug: !!options.debug
    };
    var scope = Array.isArray(options.lineIds) && options.lineIds.length
      ? new Set(options.lineIds) : null;

    var updates = [];
    var stats = emptyStats();
    var debugLines = [];
    var minConf = isFinite(options.minConf) ? Number(options.minConf) : 0.45;
    var shiftSum = 0;
    var shiftCount = 0;
    var maxShift = 0;
    var lineShifts = [];

    (project.lines || []).forEach(function (line) {
      if (!line || !line.words || !line.words.length) return;
      if (scope && !scope.has(line.id)) return;
      stats.lines += 1;

      var result;
      try {
        result = solveLine(analysis, line, cfg, opts);
      } catch (e) {
        result = null;
      }
      if (!result) { stats.failed += 1; return; }
      if (result.failed) { stats.failed += 1; return; }

      if (result.shifts && result.shifts.length) {
        lineShifts.push(median(result.shifts));
      }
      if (options.debug) {
        debugLines.push({ lineId: line.id, shifts: result.shifts, segments: result.debug, path: result.pathDebug });
      }

      result.updates.forEach(function (u) {
        var w = null;
        for (var i = 0; i < line.words.length; i++) {
          if (line.words[i].id === u.id) { w = line.words[i]; break; }
        }
        if (!w) return;
        stats.words += 1;
        if (w.locked || (opts.anchorManual && w.manual)) stats.anchors += 1;
        var changed = Math.abs(u.start - w.start) >= 0.0005 || Math.abs(u.end - w.end) >= 0.0005;
        u.lineId = line.id;
        updates.push(u);
        if (changed) stats.changed += 1;
        if (u.moved) {
          stats.moved += 1;
          shiftSum += Math.abs(u.shift);
          shiftCount += 1;
          if (Math.abs(u.shift) > maxShift) maxShift = Math.abs(u.shift);
        }
        if (!u.anchor && u.conf < minConf) stats.uncertain += 1;
      });
    });

    stats.avgShift = shiftCount ? shiftSum / shiftCount : 0;
    stats.maxShift = maxShift;
    stats.lineShift = lineShifts.length ? median(lineShifts) : 0;
    return { updates: updates, stats: stats, debug: debugLines };
  }

  function emptyStats() {
    return {
      lines: 0,
      words: 0,
      anchors: 0,
      changed: 0,
      moved: 0,
      uncertain: 0,
      failed: 0,
      avgShift: 0,
      maxShift: 0,
      lineShift: 0
    };
  }

  window.LyricAlign = {
    analyze: analyze,
    plan: plan,
    strengths: Object.keys(STRENGTHS),
    _internals: {
      monoDownsample: monoDownsample,
      findPeaks: findPeaks,
      sampleAt: sampleAt,
      buildBoundaries: buildBoundaries
    }
  };
})();
