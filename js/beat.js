/* =========================================================
   LyricMora · Beat Detection
   Local only: short-time energy envelope + autocorrelation + phase alignment
   ========================================================= */
(function () {
  "use strict";

  function detect(buffer) {
    if (!buffer || !buffer.sampleRate || !buffer.length) return null;

    var sr = buffer.sampleRate;
    var channel = buffer.getChannelData(0);
    // Analyze at most the first 120 seconds, enough for a stable tempo estimate
    var limit = Math.min(buffer.length, Math.floor(sr * 120));
    var frame = 1024;
    var hop = 512;
    var count = Math.floor((limit - frame) / hop);
    if (count < 80) return null;

    // 1. Short-time energy
    var energy = new Float32Array(count);
    for (var i = 0; i < count; i++) {
      var off = i * hop;
      var end = off + frame;
      var sum = 0;
      for (var j = off; j < end; j += 4) {
        var v = channel[j];
        sum += v * v;
      }
      energy[i] = sum;
    }

    // 2. Log-energy difference as onset envelope
    var onset = new Float32Array(count);
    var prevLog = Math.log(1 + energy[0] * 1000);
    for (i = 1; i < count; i++) {
      var logE = Math.log(1 + energy[i] * 1000);
      onset[i] = Math.max(0, logE - prevLog);
      prevLog = logE;
    }

    // 3. Light smoothing
    var smooth = new Float32Array(count);
    for (i = 0; i < count; i++) {
      smooth[i] = (onset[i - 1] || 0) * 0.25 + onset[i] * 0.5 + (onset[i + 1] || 0) * 0.25;
    }

    // 4. Mean-center then autocorrelate to find the main period
    var mean = 0;
    for (i = 0; i < count; i++) mean += smooth[i];
    mean /= count;

    var fps = sr / hop;
    var minBpm = 60;
    var maxBpm = 200;
    var minLag = Math.max(2, Math.round((60 * fps) / maxBpm));
    var maxLag = Math.round((60 * fps) / minBpm);
    if (maxLag >= count - 10) maxLag = count - 10;

    var bestScore = -Infinity;
    var bestLag = 0;
    var lagScores = new Float32Array(maxLag + 2);

    for (var lag = minLag; lag <= maxLag; lag++) {
      var acc = 0;
      var pairs = 0;
      for (i = lag; i < count; i++) {
        acc += (smooth[i] - mean) * (smooth[i - lag] - mean);
        pairs++;
      }
      if (pairs < 20) continue;
      var score = acc / pairs;
      var bpm = (60 * fps) / lag;
      // Tempo prior: favor 90–150 BPM, suppress half/double-time mistakes
      var octave = Math.log2(bpm / 120);
      score *= Math.exp(-0.5 * Math.pow(octave / 0.8, 2));
      lagScores[lag] = score;
      if (score > bestScore) {
        bestScore = score;
        bestLag = lag;
      }
    }
    if (!bestLag) return null;

    // Parabolic interpolation for a more precise sub-frame period, avoiding long-range grid drift
    var refinedLag = bestLag;
    if (bestLag > minLag && bestLag < maxLag) {
      var y0 = lagScores[bestLag - 1];
      var y1 = lagScores[bestLag];
      var y2 = lagScores[bestLag + 1];
      var denom = y0 - 2 * y1 + y2;
      if (Math.abs(denom) > 1e-12) {
        var delta = (0.5 * (y0 - y2)) / denom;
        if (Math.abs(delta) < 0.9) refinedLag = bestLag + delta;
      }
    }

    // 5. Phase alignment: find the offset that lands beats on onsets
    var periodFrames = refinedLag;
    var bestOffset = 0;
    var bestPhase = -Infinity;
    var offsets = Math.ceil(periodFrames);
    for (var o = 0; o < offsets; o++) {
      var phaseSum = 0;
      var phaseCount = 0;
      for (var t = o; t < count; t += periodFrames) {
        var idx = Math.round(t);
        if (idx < count) {
          phaseSum += smooth[idx];
          phaseCount++;
        }
      }
      if (phaseCount) {
        var avg = phaseSum / phaseCount;
        if (avg > bestPhase) {
          bestPhase = avg;
          bestOffset = o;
        }
      }
    }

    var bpmOut = (60 * fps) / refinedLag;
    if (!isFinite(bpmOut) || bpmOut < 30 || bpmOut > 260) return null;

    return {
      bpm: Math.round(bpmOut * 10) / 10,
      offset: bestOffset / fps,
      period: 60 / bpmOut
    };
  }

  window.BeatDetect = { detect: detect };
})();
