/* =========================================================
   LyricFlow · 音频引擎
   Web Audio 播放 / 波形峰值 / 实时频谱 / 示例音轨合成
   ========================================================= */
(function () {
  "use strict";

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.gain = null;
      this.analyser = null;
      this.buffer = null;
      this.name = "";
      this.playing = false;
      this.offset = 0;
      this.startedAt = 0;
      this._source = null;
      this.volume = 0.85;
      this.clickVolume = 0.5;
      this.clickGain = null;
      this.peaks = null;
      this.peakRate = 240;
      this.freqData = null;
    }

    ensure() {
      if (this.ctx) return this.ctx;
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) throw new Error("当前浏览器不支持 Web Audio");
      this.ctx = new Ctx();
      this.gain = this.ctx.createGain();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.82;
      this.gain.gain.value = this.volume;
      this.gain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.clickGain = this.ctx.createGain();
      this.clickGain.gain.value = this.clickVolume;
      this.clickGain.connect(this.ctx.destination);
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      return this.ctx;
    }

    get ready() { return !!this.buffer; }
    get duration() { return this.buffer ? this.buffer.duration : 0; }

    async loadFile(file) {
      this.ensure();
      var arrayBuffer;
      try {
        arrayBuffer = await file.arrayBuffer();
      } catch (e) {
        throw new Error("无法读取音频文件");
      }
      var decoded;
      try {
        decoded = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
      } catch (e) {
        throw new Error("浏览器无法解码这个音频（建议使用 MP3 / WAV / OGG / FLAC / M4A）");
      }
      this.setBuffer(decoded, file.name);
      return decoded;
    }

    async loadBlob(blob, name) {
      this.ensure();
      var arrayBuffer = await blob.arrayBuffer();
      var decoded = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
      this.setBuffer(decoded, name || "已恢复的音频");
      return decoded;
    }

    setBuffer(buffer, name) {
      this.stop();
      this.buffer = buffer;
      this.name = name || "";
      this.offset = 0;
      this.peaks = null;
      this.computePeaks();
    }

    computePeaks() {
      if (!this.buffer) return;
      var rate = this.peakRate;
      var count = Math.max(1, Math.ceil(this.buffer.duration * rate));
      var peaks = new Float32Array(count);
      var channels = this.buffer.numberOfChannels;
      var sampleRate = this.buffer.sampleRate;
      var step = sampleRate / rate;
      for (var ch = 0; ch < channels; ch++) {
        var data = this.buffer.getChannelData(ch);
        for (var i = 0; i < data.length; i++) {
          var bucket = Math.floor(i / step);
          if (bucket >= count) break;
          var v = data[i] < 0 ? -data[i] : data[i];
          if (v > peaks[bucket]) peaks[bucket] = v;
        }
      }
      // 归一化，避免很轻的音频看不见
      var max = 0;
      for (var k = 0; k < peaks.length; k++) if (peaks[k] > max) max = peaks[k];
      if (max > 0.0001) {
        var norm = Math.min(3.2, 0.94 / max);
        for (var n = 0; n < peaks.length; n++) peaks[n] = Math.min(1, peaks[n] * norm);
      }
      this.peaks = peaks;
    }

    getTime() {
      if (!this.buffer) return 0;
      if (!this.playing) return clamp(this.offset, 0, this.duration);
      var t = this.offset + (this.ctx.currentTime - this.startedAt);
      return clamp(t, 0, this.duration);
    }

    play(from) {
      if (!this.buffer) return false;
      this.ensure();
      if (this.ctx.state === "suspended") this.ctx.resume();
      var t = from != null ? from : this.offset;
      this.startSource(clamp(t, 0, Math.max(0, this.duration - 0.005)));
      this.playing = true;
      return true;
    }

    startSource(offset) {
      this.stopSource();
      var src = this.ctx.createBufferSource();
      src.buffer = this.buffer;
      src.connect(this.gain);
      src.start(0, offset);
      this._source = src;
      this.offset = offset;
      this.startedAt = this.ctx.currentTime;
    }

    stopSource() {
      if (this._source) {
        var s = this._source;
        this._source = null;
        try { s.onended = null; s.stop(); } catch (e) { /* noop */ }
        try { s.disconnect(); } catch (e) { /* noop */ }
      }
    }

    pause() {
      if (!this.buffer) return;
      if (this.playing) {
        this.offset = this.getTime();
        this.playing = false;
        this.stopSource();
      }
    }

    stop() {
      this.pause();
      this.offset = 0;
      if (!this.playing) this.stopSource();
    }

    seek(t) {
      if (!this.buffer) { this.offset = 0; return; }
      var clamped = clamp(Number(t) || 0, 0, this.duration);
      if (this.playing) {
        this.startSource(clamped);
      } else {
        this.offset = clamped;
      }
    }

    setVolume(v) {
      this.volume = clamp(Number(v) || 0, 0, 1);
      if (this.gain) {
        var g = this.gain.gain;
        if (g.setTargetAtTime) g.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
        else g.value = this.volume;
      }
    }

    setClickVolume(v) {
      this.clickVolume = clamp(Number(v) || 0, 0, 1);
      if (this.clickGain) {
        var g = this.clickGain.gain;
        if (g.setTargetAtTime) g.setTargetAtTime(this.clickVolume, this.ctx.currentTime, 0.01);
        else g.value = this.clickVolume;
      }
    }

    click(when) {
      this.ensure();
      if (!this.clickGain) return null;
      var ctx = this.ctx;
      var at = Math.max(ctx.currentTime + 0.001, Number(when) || ctx.currentTime);
      var osc = ctx.createOscillator();
      var env = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1900, at);
      osc.frequency.exponentialRampToValueAtTime(950, at + 0.028);
      env.gain.setValueAtTime(0.0001, at);
      env.gain.exponentialRampToValueAtTime(1.0, at + 0.0015);
      env.gain.exponentialRampToValueAtTime(0.0001, at + 0.038);
      osc.connect(env);
      env.connect(this.clickGain);
      osc.start(at);
      osc.stop(at + 0.045);
      return { osc: osc, gain: env };
    }

    getSpectrum() {
      if (!this.analyser) return null;
      this.analyser.getByteFrequencyData(this.freqData);
      return this.freqData;
    }

    /* ---------------- 示例音轨 ---------------- */

    async loadDemo() {
      this.ensure();
      if (this.ctx.state === "suspended") {
        try { await this.ctx.resume(); } catch (e) { /* 允许在没有用户手势时静默 */ }
      }
      var buffer = this.createDemoBuffer();
      this.setBuffer(buffer, "示例音轨 · 合成");
      return buffer;
    }

    createDemoBuffer() {
      var ctx = this.ensure();
      var sr = ctx.sampleRate;
      var duration = 30;
      var length = Math.ceil(sr * duration);
      var buffer = ctx.createBuffer(2, length, sr);
      var left = buffer.getChannelData(0);
      var right = buffer.getChannelData(1);

      var chords = [
        [261.63, 329.63, 392.0],   // C
        [196.0, 246.94, 293.66],   // G
        [220.0, 261.63, 329.63],   // Am
        [174.61, 220.0, 261.63]    // F
      ];
      var barLen = 2;
      var bars = Math.ceil(duration / barLen);
      var start = 0;

      for (var bar = 0; bar < bars; bar++) {
        var chord = chords[bar % 4];
        var sampleCount = Math.min(Math.round(sr * barLen), length - start);
        for (var i = 0; i < sampleCount; i++) {
          var t = i / sr;
          var v = 0;
          // 柔和铺底
          for (var ci = 0; ci < chord.length; ci++) {
            v += Math.sin(2 * Math.PI * chord[ci] * t * 0.5 + bar * 0.7) * 0.045;
            v += Math.sin(2 * Math.PI * chord[ci] * t * 2 + bar) * 0.012;
          }
          // 琶音
          var step = Math.floor(t / 0.25);
          var nt = t - step * 0.25;
          var freq = chord[step % chord.length] * (step % 2 === 0 ? 1 : 2);
          v += Math.sin(2 * Math.PI * freq * nt) * 0.11 * Math.exp(-nt * 6.5);
          v += Math.sin(2 * Math.PI * freq * 2 * nt) * 0.035 * Math.exp(-nt * 9);
          // 底鼓
          var beat = t % 0.5;
          v += Math.sin(2 * Math.PI * (58 - beat * 12) * beat) * 0.2 * Math.exp(-beat * 22);
          // 轻拍
          var tick = t % 1;
          if (tick < 0.06) v += (Math.random() * 2 - 1) * 0.03 * Math.exp(-tick * 60);

          // 整曲淡入淡出
          var globalT = bar * barLen + t;
          var fade = 1;
          if (globalT < 0.6) fade = globalT / 0.6;
          else if (globalT > duration - 1.2) fade = Math.max(0, (duration - globalT) / 1.2);

          var val = v * fade;
          left[start + i] = val;
          right[start + i] = val * 0.97;
        }
        start += sampleCount;
        if (start >= length) break;
      }
      return buffer;
    }

    bufferToWavFile(name) {
      if (!this.buffer) return null;
      var buffer = this.buffer;
      var channels = Math.min(2, buffer.numberOfChannels);
      var frames = buffer.length;
      var sr = buffer.sampleRate;
      var dataSize = frames * channels * 2;
      var ab = new ArrayBuffer(44 + dataSize);
      var view = new DataView(ab);
      function writeStr(offset, str) {
        for (var i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
      }
      writeStr(0, "RIFF");
      view.setUint32(4, 36 + dataSize, true);
      writeStr(8, "WAVE");
      writeStr(12, "fmt ");
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, channels, true);
      view.setUint32(24, sr, true);
      view.setUint32(28, sr * channels * 2, true);
      view.setUint16(32, channels * 2, true);
      view.setUint16(34, 16, true);
      writeStr(36, "data");
      view.setUint32(40, dataSize, true);

      var chans = [];
      for (var c = 0; c < channels; c++) chans.push(buffer.getChannelData(c));
      var off = 44;
      for (var i = 0; i < frames; i++) {
        for (var ch = 0; ch < channels; ch++) {
          var s = Math.max(-1, Math.min(1, chans[ch][i]));
          view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
          off += 2;
        }
      }
      return new File([ab], name || "lyricflow-demo.wav", { type: "audio/wav" });
    }
  }

  window.AudioEngine = AudioEngine;
})();
