/*
 * LyricFlow · Penpot prototype generator
 * Uses the official @penpot/library to build a multi-page .penpot file that can
 * be imported into Penpot (File → Open/Import). Boards are produced in the
 * pure grayscale stage (mono), then the same layouts use the monochrome-first
 * Signal Desk palette (neutral black/white base + sparse amber/red/steel-blue
 * accents), plus a token sheet.
 *
 * Run: npm run design:penpot
 */
import * as penpot from "@penpot/library";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const OUT_DIR = path.resolve(import.meta.dirname);

const COLOR = {
  key: "Signal Desk",
  bg: "#0b0b0c",
  bgElev: "#111112",
  toolbar: "#0e0e0f",
  panel: "#171718",
  panel2: "#202022",
  border: "#2b2b2e",
  borderStrong: "#4a4a4e",
  borderControl: "#6e6e73",
  rangeTrack: "#2d2d30",
  text: "#ececec",
  textStrong: "#fafafa",
  textSoft: "#d0d0d0",
  muted: "#b3b3b3",
  faint: "#8d8d91",
  accent: "#f2f2f2",
  accentPressed: "#d9d9d9",
  onAccent: "#0b0b0c",
  amber: "#e8aa5f",
  danger: "#e66d76",
  success: "#9cbfef",
  accentSoftA: 0.1,
  accentBorderA: 0.4,
  amberSoftA: 0.12,
  dangerSoftA: 0.12,
  successSoftA: 0.12,
  accentFillA: 0.09,
  accentFillStrongA: 0.16,
  whiteA: 0.05,
  blackA: 0.16
};

const MONO = {
  key: "Mono",
  bg: "#0b0b0c",
  bgElev: "#111112",
  toolbar: "#0e0e0f",
  panel: "#171718",
  panel2: "#202022",
  border: "#2b2b2e",
  borderStrong: "#4a4a4e",
  borderControl: "#6e6e73",
  rangeTrack: "#2d2d30",
  text: "#ececec",
  textStrong: "#fafafa",
  textSoft: "#d0d0d0",
  muted: "#b3b3b3",
  faint: "#8d8d91",
  accent: "#e8e8e8",
  accentPressed: "#cfcfcf",
  onAccent: "#0b0b0c",
  amber: "#c8c8c8",
  danger: "#e2e2e2",
  success: "#dedede",
  accentSoftA: 0.1,
  accentBorderA: 0.38,
  amberSoftA: 0.12,
  dangerSoftA: 0.1,
  successSoftA: 0.1,
  accentFillA: 0.08,
  accentFillStrongA: 0.14,
  whiteA: 0.06,
  blackA: 0.16
};

const TOKEN_ROWS = [
  ["bg", "画布", "bg"],
  ["bgElev", "顶栏 / 播放器", "bgElev"],
  ["toolbar", "工具栏", "toolbar"],
  ["panel", "面板", "panel"],
  ["panel2", "浮层", "panel2"],
  ["border", "结构线", "border"],
  ["borderStrong", "浮层边界", "borderStrong"],
  ["text", "正文", "text"],
  ["textStrong", "强调文字", "textStrong"],
  ["muted", "辅助文字", "muted"],
  ["faint", "元数据", "faint"],
  ["accent", "主强调 · 纸白", "accent"],
  ["amber", "播放 / 提醒 · 琥珀", "amber"],
  ["danger", "危险 · 珊瑚红", "danger"],
  ["success", "就绪 · 钢蓝", "success"]
];

const CJK_RE = /[　-鿿＀-￯]/;
function estWidth(text, size) {
  let w = 0;
  for (const ch of String(text)) w += CJK_RE.test(ch) ? size : size * 0.56;
  return w;
}

let ORIGIN = { x: 0, y: 0 };
const ox = (x) => ORIGIN.x + x;
const oy = (y) => ORIGIN.y + y;

const ctx = penpot.createBuildContext();

function addBoard(name, x, y, width, height, fill) {
  ORIGIN = { x, y };
  ctx.addBoard({
    name,
    x,
    y,
    width,
    height,
    fills: [{ fillColor: fill, fillOpacity: 1 }],
    strokes: []
  });
}

function rect(x, y, w, h, fill, opts = {}) {
  const fills = fill ? [{ fillColor: fill, fillOpacity: opts.opacity ?? 1 }] : [];
  const strokes = opts.stroke
    ? [
        {
          strokeColor: opts.stroke,
          strokeWidth: opts.sw ?? 1,
          strokeAlignment: "inner",
          strokeStyle: "solid",
          strokeOpacity: opts.strokeOpacity ?? 1
        }
      ]
    : [];
  const r = opts.r ?? 0;
  return ctx.addRect({
    name: opts.name || "Rect",
    x: ox(x),
    y: oy(y),
    width: Math.max(1, w),
    height: Math.max(1, h),
    r1: r,
    r2: r,
    r3: r,
    r4: r,
    fills,
    strokes
  });
}

function circle(x, y, d, fill, opts = {}) {
  return ctx.addCircle({
    name: opts.name || "Circle",
    x: ox(x),
    y: oy(y),
    width: d,
    height: d,
    fills: fill ? [{ fillColor: fill, fillOpacity: opts.opacity ?? 1 }] : [],
    strokes: opts.stroke
      ? [
          {
            strokeColor: opts.stroke,
            strokeWidth: opts.sw ?? 1,
            strokeAlignment: "inner",
            strokeStyle: "solid",
            strokeOpacity: opts.strokeOpacity ?? 1
          }
        ]
      : []
  });
}

function text(x, y, w, h, content, size, color, opts = {}) {
  const weight = String(opts.weight ?? 500);
  const lines = String(content).split("\n");
  const fills = [{ fillColor: color, fillOpacity: opts.opacity ?? 1 }];
  return ctx.addText({
    name: opts.name || String(content).slice(0, 26),
    x: ox(x),
    y: oy(y),
    width: w,
    height: h,
    growType: "fixed",
    fills,
    content: {
      type: "root",
      children: [
        {
          type: "paragraph-set",
          children: lines.map((line) => ({
            type: "paragraph",
            fontFamily: "Noto Sans",
            fontSize: String(size),
            fontWeight: weight,
            fills,
            children: [{ text: line || " " }]
          }))
        }
      ]
    }
  });
}

function centeredText(x, y, w, h, content, size, color, opts = {}) {
  const tw = estWidth(content, size);
  const tx = x + Math.max(0, (w - tw) / 2);
  return text(tx, y, Math.max(w, tw + 4), h, content, size, color, opts);
}

function divider(x, y, w, color, opacity = 1, thickness = 1) {
  rect(x, y, w, thickness, color, { opacity, name: "Divider" });
}

function pill(x, y, w, h, label, P, opts = {}) {
  const bg = opts.bg ?? P.panel2;
  const stroke = opts.stroke ?? P.border;
  const fg = opts.fg ?? P.textSoft;
  rect(x, y, w, h, bg, {
    r: opts.r ?? 6,
    stroke,
    strokeOpacity: opts.strokeOpacity ?? 1,
    opacity: opts.opacity ?? 1,
    name: "Button " + label
  });
  const size = opts.size ?? 13;
  centeredText(x, y + (h - size * 1.35) / 2, w, size * 1.4, label, size, fg, {
    weight: opts.weight ?? 600
  });
}

function bars(x, y, w, h, color, count = 5, opacity = 1) {
  const gap = 2;
  const bw = Math.max(2, (w - gap * (count - 1)) / count);
  for (let i = 0; i < count; i++) {
    const bh = h * [0.45, 0.8, 1, 0.65, 0.85, 0.5][i % 6];
    rect(x + i * (bw + gap), y + (h - bh) / 2, bw, bh, color, { r: bw / 2, opacity, name: "Logo bar" });
  }
}

/* ---------------- Shared chrome ---------------- */

function drawTopbar(P, opts = {}) {
  const mobile = !!opts.mobile;
  const W = mobile ? 390 : 1440;
  const H = 64;
  rect(0, 0, W, H, P.bgElev, { name: "Topbar" });
  rect(0, H - 1, W, 1, P.border, { name: "Topbar border" });

  rect(12, 16, 32, 32, P.accent, {
    opacity: P.accentSoftA,
    r: 8,
    stroke: P.accent,
    strokeOpacity: P.accentBorderA,
    name: "Logo"
  });
  bars(19, 24, 18, 16, P.accent, 5);

  if (!mobile) {
    text(54, 20, 110, 24, "LyricFlow", 16, P.textStrong, { weight: 700 });
    text(190, 14, 260, 24, "示例 · 回声", 15.5, P.text, { weight: 600 });
    text(190, 36, 320, 18, "示例音轨 · 合成  ·  8 行 · 40 字", 12.5, P.faint);

    // Right-hand actions
    rect(520, 14, 154, 36, P.panel, { r: 8, stroke: P.border, name: "Load group" });
    pill(524, 18, 70, 28, "音频", P, { bg: P.panel, stroke: P.panel, fg: P.textSoft, size: 13 });
    pill(600, 18, 70, 28, "歌词", P, { bg: P.panel, stroke: P.panel, fg: P.textSoft, size: 13 });
    pill(692, 18, 30, 28, "↶", P, { bg: P.panel, stroke: P.panel, fg: P.faint, size: 15 });
    pill(724, 18, 30, 28, "↷", P, { bg: P.panel, stroke: P.panel, fg: P.faint, size: 15 });
    pill(772, 16, 90, 32, "导出 ⌄", P, { bg: P.accent, stroke: P.accent, fg: P.onAccent, r: 7, size: 13.5, weight: 700 });
    pill(878, 14, 36, 36, "?", P, { bg: P.panel, stroke: P.border, fg: P.muted, r: 8, size: 14 });
  } else {
    text(52, 18, 120, 26, "示例 · 回声", 15.5, P.text, { weight: 600 });
    pill(192, 16, 38, 32, "♪", P, { bg: P.panel, stroke: P.border, fg: P.textSoft, r: 7, size: 14 });
    pill(234, 16, 38, 32, "≡", P, { bg: P.panel, stroke: P.border, fg: P.textSoft, r: 7, size: 14 });
    pill(286, 16, 62, 32, "导出 ⌄", P, { bg: P.accent, stroke: P.accent, fg: P.onAccent, r: 7, size: 12.5, weight: 700 });
    pill(352, 16, 32, 32, "?", P, { bg: P.panel, stroke: P.border, fg: P.muted, r: 7, size: 13 });
  }
}

function drawToolbar(P, opts = {}) {
  const mobile = !!opts.mobile;
  const W = mobile ? 390 : 1440;
  const y = 64;
  const H = 52;
  rect(0, y, W, H, P.toolbar, { name: "Toolbar" });
  rect(0, y + H - 1, W, 1, P.border, { name: "Toolbar border" });

  if (!mobile) {
    pill(14, y + 9, 82, 34, "＋ 新增行", P, { bg: P.panel, stroke: P.border, fg: P.textSoft, r: 7, size: 13 });
    text(108, y + 18, 220, 20, "拖动边界联动相邻字 · Alt 断开磁吸", 12.5, P.faint);

    // 歌词显示
    rect(734, y + 8, 158, 36, P.panel, { r: 8, stroke: P.border, name: "Cluster lyrics" });
    pill(738, y + 12, 98, 28, "あ 罗马音", P, { bg: P.panel, stroke: P.panel, fg: P.muted, size: 12.5 });
    pill(842, y + 12, 46, 28, "☰", P, { bg: P.accent, stroke: P.accent, opacity: P.accentSoftA, fg: P.accent, size: 13 });
    // 智能修正
    rect(900, y + 8, 72, 36, P.panel, { r: 8, stroke: P.border, name: "Cluster correction" });
    pill(904, y + 12, 64, 28, "✦ 修正 ●", P, { bg: P.accent, stroke: P.accent, opacity: P.accentSoftA, fg: P.accent, size: 12.5, weight: 600 });
    // 节拍与网格
    rect(980, y + 8, 180, 36, P.panel, { r: 8, stroke: P.border, name: "Cluster rhythm" });
    pill(984, y + 12, 64, 28, "♫ 识拍", P, { bg: P.panel, stroke: P.panel, fg: P.muted, size: 12.5 });
    text(1056, y + 18, 56, 20, "119.5 BPM", 12, P.textSoft, { weight: 600 });
    pill(1120, y + 12, 32, 28, "▦", P, { bg: P.accent, stroke: P.accent, opacity: P.accentSoftA, fg: P.accent, size: 13 });
    // 缩放
    text(1172, y + 18, 34, 20, "缩放", 12, P.faint);
    pill(1206, y + 12, 26, 28, "−", P, { bg: P.toolbar, stroke: P.toolbar, fg: P.muted, size: 14 });
    rect(1236, y + 24, 98, 4, P.rangeTrack, { r: 2, name: "Zoom track" });
    rect(1236, y + 24, 62, 4, P.accent, { r: 2, name: "Zoom fill" });
    circle(1294, y + 20, 12, P.textStrong, { stroke: P.accent, sw: 2, name: "Zoom thumb" });
    pill(1340, y + 12, 26, 28, "+", P, { bg: P.toolbar, stroke: P.toolbar, fg: P.muted, size: 14 });
    text(1372, y + 18, 30, 20, "90", 12, P.muted);
    // 背景与播放头
    rect(1394, y + 8, 34, 36, P.panel, { r: 8, stroke: P.border, name: "Cluster bg" });
    rect(1398, y + 12, 28, 28, P.accent, { r: 6, opacity: P.accentSoftA, name: "Spectrum active" });
    centeredText(1398, y + 17, 28, 20, "∿", 14, P.accent);
  } else {
    pill(8, y + 10, 32, 32, "＋", P, { bg: P.panel, stroke: P.border, fg: P.textSoft, r: 7, size: 14 });
    rect(48, y + 8, 68, 36, P.panel, { r: 8, stroke: P.border });
    pill(52, y + 12, 28, 28, "あ", P, { bg: P.panel, stroke: P.panel, fg: P.muted, size: 12.5 });
    pill(84, y + 12, 28, 28, "☰", P, { bg: P.accent, stroke: P.accent, opacity: P.accentSoftA, fg: P.accent, size: 12.5 });
    rect(124, y + 8, 40, 36, P.panel, { r: 8, stroke: P.border });
    pill(128, y + 12, 32, 28, "✦", P, { bg: P.accent, stroke: P.accent, opacity: P.accentSoftA, fg: P.accent, size: 13 });
    rect(172, y + 8, 68, 36, P.panel, { r: 8, stroke: P.border });
    pill(176, y + 12, 28, 28, "♫", P, { bg: P.panel, stroke: P.panel, fg: P.muted, size: 13 });
    pill(208, y + 12, 28, 28, "▦", P, { bg: P.panel, stroke: P.panel, fg: P.faint, size: 12 });
    rect(248, y + 8, 68, 36, P.panel, { r: 8, stroke: P.border });
    pill(252, y + 12, 28, 28, "∿", P, { bg: P.accent, stroke: P.accent, opacity: P.accentSoftA, fg: P.accent, size: 13 });
    pill(284, y + 12, 28, 28, "▯", P, { bg: P.accent, stroke: P.accent, opacity: P.accentSoftA, fg: P.accent, size: 12 });
  }
}

function drawPlayer(P, opts = {}) {
  const mobile = !!opts.mobile;
  const W = mobile ? 390 : 1440;
  const H = mobile ? 62 : 68;
  const y = (mobile ? 844 : 900) - H;
  rect(0, y, W, H, P.bgElev, { name: "Player" });
  rect(0, y, W, 1, P.border, { name: "Player border" });

  const cy = y + H / 2;
  circle(16, cy - 20, 40, P.accent, { name: "Play button" });
  if (opts.playing) {
    rect(31, cy - 8, 4, 16, P.onAccent, { r: 1 });
    rect(37, cy - 8, 4, 16, P.onAccent, { r: 1 });
  } else {
    rect(32, cy - 8, 5, 16, P.onAccent, { r: 1 });
    rect(38, cy - 8, 5, 16, P.onAccent, { r: 1 });
  }
  pill(62, cy - 15, 30, 30, "■", P, { bg: P.panel, stroke: P.panel, fg: P.muted, size: 12 });
  pill(94, cy - 15, 30, 30, "↻", P, { bg: P.panel, stroke: P.panel, fg: P.muted, size: 13 });

  if (!mobile) {
    text(140, cy - 10, 150, 22, "00:02.35 / 00:30.00", 13.5, P.textStrong, { weight: 500 });
    const tx = 304;
    const tw = 794;
    rect(tx, cy - 2, tw, 5, P.rangeTrack, { r: 3, name: "Progress track" });
    rect(tx, cy - 2, tw * 0.078, 5, P.accent, { r: 3, name: "Progress fill" });
    circle(tx + tw * 0.078 - 5.5, cy - 7.5, 11, P.textStrong, { stroke: P.accent, sw: 2 });

    pill(1108, cy - 14, 28, 28, "♩", P, { bg: P.panel, stroke: P.panel, fg: P.muted, size: 13 });
    rect(1142, cy - 2, 70, 4, P.rangeTrack, { r: 2 });
    rect(1142, cy - 2, 35, 4, P.accent, { r: 2 });
    circle(1172, cy - 6, 12, P.textStrong, { stroke: P.accent, sw: 2 });
    text(1218, cy - 9, 30, 18, "50", 12, P.muted);

    pill(1276, cy - 14, 28, 28, "◖", P, { bg: P.panel, stroke: P.panel, fg: P.muted, size: 13 });
    rect(1310, cy - 2, 92, 4, P.rangeTrack, { r: 2 });
    rect(1310, cy - 2, 78, 4, P.accent, { r: 2 });
    circle(1383, cy - 6, 12, P.textStrong, { stroke: P.accent, sw: 2 });
    text(1408, cy - 9, 30, 18, "85", 12, P.muted);
  } else {
    rect(108, cy - 2, 264, 5, P.rangeTrack, { r: 3 });
    rect(108, cy - 2, 22, 5, P.accent, { r: 3 });
    circle(126, cy - 7, 11, P.textStrong, { stroke: P.accent, sw: 2 });
  }
}

/* ---------------- HUD ---------------- */

function drawHud(P, x, y, w, opts = {}) {
  const mobile = !!opts.mobile;
  const h = mobile ? 114 : 126;
  rect(x, y, w, h, P.panel, {
    r: 12,
    stroke: P.borderStrong,
    name: "LyricsHud (3 lines, in-flow)"
  });
  const padX = 18;
  if (!mobile) {
    // prev row (empty at start) / current row / next row
    const curY = y + 36;
    const left = "夜色沿着";
    const right = "窗棂慢慢落下";
    const lw = estWidth(left, 22);
    const rw = estWidth(right, 22);
    const total = lw + rw;
    const cx = x + (w - total) / 2;
    text(cx, curY, lw + 6, 32, left, 22, P.textStrong, { weight: 700 });
    text(cx + lw, curY, rw + 6, 32, right, 22, P.text, { weight: 700, opacity: 0.5 });
    centeredText(x + padX, y + 76, w - padX * 2, 22, "灯火把影子拉得很长", 15, P.text, {
      weight: 500,
      opacity: 0.5
    });
    divider(x, y + h - 28, w, P.border, 1);
    rect(x, y + h - 28, w, 27, P.blackA ? P.text : P.text, { opacity: 0.03, r: 0 });
    text(x + 14, y + h - 21, 160, 18, "第 1 行 · 主歌", 12, P.faint);
    rect(x + 148, y + h - 15, w - 148 - 62, 2, P.text, { opacity: 0.12, r: 2 });
    rect(x + 148, y + h - 15, (w - 148 - 62) * 0.47, 2, P.accent, { r: 2 });
    text(x + w - 50, y + h - 21, 36, 18, "47%", 12, P.faint);
  } else {
    const left = "夜色沿着";
    const right = "窗棂慢慢落下";
    const lw = estWidth(left, 19);
    const rw = estWidth(right, 19);
    const cx = x + (w - lw - rw) / 2;
    text(cx, y + 30, lw + 6, 26, left, 19, P.textStrong, { weight: 700 });
    text(cx + lw, y + 30, rw + 6, 26, right, 19, P.text, { weight: 700, opacity: 0.5 });
    centeredText(x + padX, y + 62, w - padX * 2, 20, "灯火把影子拉得很长", 13.5, P.text, {
      weight: 500,
      opacity: 0.5
    });
    divider(x, y + h - 28, w, P.border, 1);
    text(x + 12, y + h - 21, 150, 18, "第 1 行 · 主歌", 12, P.faint);
    rect(x + 132, y + h - 15, w - 132 - 52, 2, P.text, { opacity: 0.12, r: 2 });
    rect(x + 132, y + h - 15, (w - 132 - 52) * 0.47, 2, P.accent, { r: 2 });
    text(x + w - 42, y + h - 21, 32, 18, "47%", 12, P.faint);
  }
}

/* ---------------- Timeline ---------------- */

const DEMO_LINES = [
  {
    part: "主歌",
    words: [
      ["夜色", 0.9, 1.5],
      ["沿着", 1.5, 2.05],
      ["窗棂", 2.05, 2.7],
      ["慢慢", 2.7, 3.25],
      ["落下", 3.25, 4.0]
    ]
  },
  {
    part: "",
    words: [
      ["灯火", 4.8, 5.4],
      ["把", 5.4, 5.75],
      ["影子", 5.75, 6.4],
      ["拉得", 6.4, 7.0],
      ["很长", 7.0, 7.8]
    ]
  },
  {
    part: "",
    words: [
      ["我把", 8.6, 9.25],
      ["心事", 9.25, 9.9],
      ["写进", 9.9, 10.6],
      ["风里", 10.6, 11.3]
    ]
  },
  {
    part: "",
    words: [
      ["等", 12.0, 12.35],
      ["一场", 12.35, 13.0],
      ["回声", 13.0, 13.65],
      ["的", 13.65, 13.95],
      ["应答", 13.95, 14.7]
    ]
  }
];

function drawTimeline(P, x0, y0, w, h, opts = {}) {
  const mobile = !!opts.mobile;
  const zoom = opts.zoom ?? (mobile ? 56 : 90);
  rect(x0, y0, w, h, P.bg, { name: "Timeline" });
  rect(x0, y0, w, 30, P.bgElev, { opacity: 0.95, name: "Ruler" });
  rect(x0, y0 + 30, w, 1, P.border, { name: "Ruler border" });

  const step = mobile ? 2 : 1;
  const tEnd = Math.min(20, w / zoom);
  for (let t = 0; t <= tEnd; t += step) {
    const tx = x0 + t * zoom;
    if (mobile && t % 2 !== 0) continue;
    rect(tx, y0 + 10, 1, 18, P.text, { opacity: 0.16 });
    text(tx + 5, y0 + 8, 48, 18, "0:" + String(t).padStart(2, "0"), 11.5, P.text, { opacity: 0.8 });
    rect(tx, y0 + 30, 1, h - 30, P.text, { opacity: 0.045 });
  }

  const laneTop = y0 + 150;
  const laneH = mobile ? 86 : 110;
  const laneY = mobile ? y0 + 140 : y0 + Math.min(h * 0.36, 220);
  rect(x0, laneY, w, laneH, P.text, { opacity: 0.025, r: 10, name: "Lane" });

  // waveform background
  const waveC = laneY + laneH / 2;
  const waveAmp = mobile ? 34 : 88;
  const count = Math.floor(w / 6);
  for (let i = 0; i < count; i++) {
    const t = i * 6 / zoom;
    const v = Math.abs(Math.sin(i * 0.37) * 0.55 + Math.sin(i * 1.13 + 1) * 0.3 + Math.sin(i * 2.1) * 0.15);
    const bh = Math.max(2, v * waveAmp);
    rect(x0 + i * 6, waveC - bh, 3, bh * 2, P.accent, { opacity: 0.13, name: "Waveform bar" });
  }

  // word blocks + chips
  let lineNo = 0;
  DEMO_LINES.forEach((line, li) => {
    const start = line.words[0][1];
    if (start > tEnd + 0.2) return;
    lineNo += 1;
    // chip
    const cx = x0 + start * zoom;
    const chipW = line.part ? 62 : 34;
    rect(cx, laneY - 30, chipW, 22, P.panel, { r: 5, stroke: P.border, name: "Line chip" });
    centeredText(cx + 2, laneY - 27, chipW - 4, 18, lineNo + (line.part ? " " + line.part : ""), 11, P.muted, {
      weight: 600
    });
    // divider
    rect(cx - 1, y0 + 30, 1, h - 30, P.text, { opacity: 0.12, name: "Line divider" });
    line.words.forEach(([wtext, s, e], wi) => {
      const wx = x0 + s * zoom;
      const ww = Math.max(18, (e - s) * zoom);
      if (wx > x0 + w + 20) return;
      rect(wx, laneY + 10, ww, mobile ? 38 : 46, P.accent, {
        opacity: P.accentFillA,
        r: 6,
        stroke: P.accent,
        strokeOpacity: 0.3,
        name: "Word " + wtext
      });
      if (ww > 26) {
        centeredText(wx, laneY + (mobile ? 20 : 26), ww, 24, wtext, mobile ? 12.5 : 15, P.textStrong, {
          weight: 700
        });
      }
      if (wi === 0 && li === 0) {
        rect(wx, laneY + 10, 1, mobile ? 38 : 46, P.accent, { opacity: 0.9 });
      }
    });
  });

  // gap hatch blocks
  const gaps = [
    [0, 0.9],
    [4.0, 4.8],
    [7.8, 8.6],
    [11.3, 12.0]
  ];
  gaps.forEach(([s, e], gi) => {
    if (s > tEnd) return;
    const gx = x0 + s * zoom;
    const gw = Math.max(4, (e - s) * zoom);
    rect(gx + 2, laneY + 4, gw - 4, laneH - 8, P.text, {
      opacity: 0.025,
      r: 7,
      stroke: P.text,
      strokeOpacity: 0.1,
      name: "Ghost gap " + (gi + 1)
    });
    if (gw > 64) {
      centeredText(gx, laneY + laneH / 2 - 9, gw, 18, (s === 0 ? "前奏留白 " : "留白 ") + (e - s).toFixed(1) + "s", 10.5, P.text, {
        opacity: 0.55
      });
    }
  });

  // scanline + playhead (2.35s)
  if (opts.playing) {
    const px = x0 + 2.35 * zoom;
    if (px < x0 + w) {
      rect(px, y0, 1.5, h, P.amber, { name: "Playhead" });
      rect(px - 4, y0 + 20, 9, 9, P.amber, { r: 1, name: "Playhead cap" });
      rect(x0 + 0.9 * zoom, laneY + laneH + 6, (2.35 - 0.9) * zoom, 3, P.accent, { r: 2, name: "Line progress" });
    }
  }
}

/* ---------------- Boards ---------------- */

function drawEmptyBoard(P) {
  addBoard("Empty State · 1440×900", 0, 0, 1440, 900, P.bg);
  drawTopbar(P);
  drawToolbar(P);
  drawTimeline(P, 0, 116, 1440, 716, { playing: false });
  // empty card
  const x = 420;
  const y = 378;
  const w = 600;
  const h = 300;
  rect(x, y, w, h, P.panel, { r: 12, stroke: P.borderStrong, name: "Empty state card" });
  rect(x + 360, y, 180, 2, P.accent, { opacity: 0.55, r: 2, name: "Border beam" });
  rect(x + 28, y + 28, 40, 40, P.accent, {
    opacity: P.accentSoftA,
    r: 9,
    stroke: P.accent,
    strokeOpacity: P.accentBorderA
  });
  bars(x + 36, y + 37, 24, 22, P.accent, 5);
  text(x + 84, y + 26, 460, 32, "把歌词放进一条连续时间轴", 21, P.textStrong, { weight: 700 });
  text(
    x + 84,
    y + 62,
    440,
    62,
    "载入音频和歌词后，拖动每个字的边界校准时长、磁吸相邻字，点击任意行试听。所有处理都在本机浏览器内完成。",
    13,
    P.muted,
    { weight: 400 }
  );
  pill(x + 28, y + 128, 244, 28, "音频：MP3 / WAV / OGG / FLAC / M4A", P, {
    bg: P.bg,
    stroke: P.border,
    fg: P.faint,
    r: 14,
    size: 11.5,
    weight: 400
  });
  pill(x + 282, y + 128, 276, 28, "歌词：LRC / SRT / VTT / TTML / JSON / TXT", P, {
    bg: P.bg,
    stroke: P.border,
    fg: P.faint,
    r: 14,
    size: 11.5,
    weight: 400
  });
  pill(x + 28, y + 172, 104, 40, "载入音频", P, { bg: P.accent, stroke: P.accent, fg: P.onAccent, r: 8, size: 13.5, weight: 700 });
  pill(x + 142, y + 172, 104, 40, "载入歌词", P, { bg: P.panel2, stroke: P.border, fg: P.textSoft, r: 8, size: 13.5, weight: 600 });
  pill(x + 256, y + 172, 96, 40, "载入示例", P, { bg: P.panel, stroke: P.panel, fg: P.muted, r: 8, size: 13.5, weight: 600 });
  pill(x + 28, y + 232, 182, 26, "ⓘ 查看快捷键与操作说明", P, { bg: P.panel, stroke: P.panel, fg: P.accent, r: 5, size: 12.5, weight: 600 });
  drawPlayer(P, { playing: false });
  ctx.closeBoard();
}

function drawEditorBoard(P, opts = {}) {
  const inspector = !!opts.inspector;
  const offsetX = opts.x ?? 0;
  const offsetY = opts.y ?? 0;
  addBoard(inspector ? "Editor + Inspector · 1440×900" : "Editor with 3-line HUD · 1440×900", offsetX, offsetY, 1440, 900, P.bg);
  drawTopbar(P);
  drawToolbar(P);
  const stageW = inspector ? 1100 : 1440;
  const hudW = Math.min(980, stageW - 24);
  const hudX = Math.max(12, (stageW - hudW) / 2);
  drawHud(P, hudX, 124, hudW, {});
  drawTimeline(P, 0, 250, stageW, 582, { playing: true });
  if (!inspector) {
    text(1224, 130, 200, 82, "三行歌词预览\n上一行 / 当前行 / 下一行\n位于工具栏与时间轴之间\n独立流式区域 · 不覆盖控件", 12, P.faint, {
      weight: 400
    });
  }
  if (inspector) {
    const ix = 1100;
    rect(ix, 64, 340, 768, P.bgElev, { name: "Inspector" });
    rect(ix, 64, 1, 768, P.border);
    text(ix + 16, 80, 80, 20, "属性", 12, P.faint, { weight: 600 });
    pill(ix + 296, 74, 28, 28, "×", P, { bg: P.bgElev, stroke: P.bgElev, fg: P.muted, r: 6, size: 14 });
    divider(ix, 106, 340, P.border);

    // line section
    pill(ix + 16, 122, 28, 22, "行", P, { bg: P.panel2, stroke: P.border, fg: P.textSoft, r: 11, size: 11.5, weight: 600 });
    text(ix + 52, 124, 100, 20, "第 1 行", 13, P.textSoft, { weight: 600 });
    text(ix + 210, 124, 118, 20, "5 字 · 3.10s", 12, P.faint);
    text(ix + 16, 174, 120, 18, "段落标签", 12, P.muted);
    rect(ix + 16, 194, 308, 32, P.bg, { r: 6, stroke: P.borderControl, name: "Part input" });
    text(ix + 26, 200, 120, 20, "主歌", 13, P.text);
    rect(ix + 16, 238, 308, 44, P.bg, { r: 6, stroke: P.border, opacity: 0.7 });
    text(ix + 26, 250, 280, 24, "夜色   沿着   窗棂   慢慢   落下", 14, P.textSoft, { weight: 500 });
    pill(ix + 16, 294, 150, 28, "播放本行", P, { bg: P.accent, stroke: P.accent, opacity: P.accentSoftA, fg: P.accent, r: 6, size: 12.5, weight: 600 });
    pill(ix + 174, 294, 150, 28, "循环本行", P, { bg: P.panel2, stroke: P.border, fg: P.textSoft, r: 6, size: 12.5 });
    pill(ix + 16, 328, 150, 28, "锁定本行", P, { bg: P.panel2, stroke: P.border, fg: P.textSoft, r: 6, size: 12.5 });
    pill(ix + 174, 328, 150, 28, "修正本行", P, { bg: P.panel2, stroke: P.border, fg: P.textSoft, r: 6, size: 12.5 });
    pill(ix + 16, 362, 150, 28, "编辑文本…", P, { bg: P.panel2, stroke: P.border, fg: P.textSoft, r: 6, size: 12.5 });
    pill(ix + 174, 362, 150, 28, "删除本行", P, { bg: P.danger, stroke: P.danger, opacity: 1, fg: "#0b0b0c", r: 6, size: 12.5 });
    // sortable word list
    text(ix + 16, 408, 80, 18, "字序", 12, P.muted, { weight: 600 });
    text(ix + 150, 409, 176, 18, "拖动调整顺序，时间槽依次重排", 11.5, P.faint);
    const words = [
      ["夜色", "0.90s"],
      ["沿着", "1.50s"],
      ["窗棂", "2.05s"],
      ["慢慢", "2.70s"],
      ["落下", "3.25s"]
    ];
    words.forEach(([wt, ts], i) => {
      const ry = 432 + i * 34;
      rect(ix + 16, ry, 308, 28, P.bg, { r: 6, stroke: i === 0 ? P.accent : P.border, opacity: 0.7, name: "Sortable row" });
      text(ix + 24, ry + 6, 16, 18, "⋮⋮", 11, P.faint);
      text(ix + 46, ry + 6, 18, 18, String(i + 1), 11, P.faint);
      text(ix + 68, ry + 5, 120, 20, wt, 12.5, P.textSoft, { weight: 600 });
      text(ix + 270, ry + 6, 50, 18, ts, 11, P.faint);
    });
  } else {
    text(960, 862, 460, 18, "", 11, P.faint);
  }
  drawPlayer(P, { playing: true });
  ctx.closeBoard();
}

function drawPreviewBoard(P, opts = {}) {
  const chart = !!opts.chart;
  const bx = opts.x ?? 0;
  const by = opts.y ?? 0;
  addBoard(chart ? "Correction Preview · 位移分布 · 1440×900" : "Correction Preview · 1440×900", bx, by, 1440, 900, P.bg);
  drawTopbar(P);
  drawToolbar(P);
  drawHud(P, 230, 124, 980, {});
  drawTimeline(P, 0, 250, 1440, 582, { playing: true });
  drawPlayer(P, { playing: true });
  // dim overlay + modal
  rect(0, 0, 1440, 900, "#000000", { opacity: 0.72, name: "Scrim" });
  const mx = 300;
  const my = 84;
  const mw = 840;
  const mh = 732;
  rect(mx, my, mw, mh, P.panel, { r: 12, stroke: P.borderStrong, name: "Dialog" });
  text(mx + 20, my + 18, 300, 26, "修正预览", 17, P.textStrong, { weight: 700 });
  text(mx + 20, my + 44, 520, 20, "建议改动 36 字 · 8 行；勾选要应用的行", 12.5, P.muted);
  pill(mx + 790, my + 16, 28, 28, "×", P, { bg: P.panel, stroke: P.panel, fg: P.muted, r: 6, size: 14 });
  divider(mx, my + 72, mw, P.border);

  rect(mx + 20, my + 88, mw - 40, 38, P.bg, { r: 6, stroke: P.border, opacity: 0.7 });
  text(mx + 32, my + 98, mw - 60, 20, "来源：本地高精度 · 日语 CTC + 多语种    总改动 36 字    低置信 1 字    重复句 1 行", 12.5, P.muted);
  text(mx + 20, my + 138, mw - 40, 20, "默认只勾选证据较强的行；重复句会展开成实际唱出的多遍。应用后可用 Ctrl+Z 整体撤销。", 12.5, P.muted, {
    weight: 400
  });
  pill(mx + 20, my + 170, 86, 30, "逐行改动", P, { bg: P.panel2, stroke: P.border, fg: P.textStrong, r: 6, size: 12.5, weight: 600 });
  pill(mx + 112, my + 170, 86, 30, "位移分布", P, {
    bg: chart ? P.panel2 : P.bg,
    stroke: chart ? P.border : P.bg,
    fg: chart ? P.textStrong : P.muted,
    r: 6,
    size: 12.5,
    weight: 600
  });

  if (!chart) {
    const rows = [
      { title: "第 1 行", lyric: "夜色沿着窗棂慢慢落下", meta: "4 字 · 最大 +78ms · 逐字 CTC · 置信 67%", on: true },
      { title: "第 2 行", lyric: "灯火把影子拉得很长", meta: "5 字 · 最大 +178ms · 逐字 CTC · 置信 61%", on: false },
      { title: "第 3 行", lyric: "我把心事写进风里", meta: "4 字 · 最大 +122ms · 逐字 CTC · 置信 59%", on: false },
      { title: "第 4 行 · 重复展开", lyric: "在时间尽头回响", meta: "单字重复展开 · 共 5 字 · 置信 83%", on: true }
    ];
    rows.forEach((r, i) => {
      const ry = my + 216 + i * 86;
      rect(mx + 20, ry, mw - 40, 76, r.on ? P.panel2 : P.bg, {
        r: 8,
        stroke: r.on ? P.borderControl : P.border,
        opacity: 0.8,
        name: "Preview row " + (i + 1)
      });
      rect(mx + 32, ry + 14, 16, 16, r.on ? P.accent : P.bg, {
        r: 4,
        stroke: r.on ? P.accent : P.borderControl,
        name: "Checkbox"
      });
      if (r.on) rect(mx + 36, ry + 21, 8, 3, P.onAccent, { r: 1 });
      text(mx + 60, ry + 10, 480, 22, r.title + "   " + r.lyric, 13, P.textStrong, { weight: 600 });
      text(mx + 60, ry + 34, 520, 18, r.meta, 12, P.faint);
      text(mx + 60, ry + 54, 220, 18, "▸ 查看逐字改动", 12, P.accent, { weight: 600 });
      pill(mx + 700, ry + 12, 104, 28, "▶ 试听本行", P, { bg: P.panel2, stroke: P.border, fg: P.text, r: 6, size: 12 });
    });
    rect(mx + 20, my + 580, mw - 40, 58, P.bg, { r: 8, stroke: P.border, opacity: 0.7 });
    text(mx + 32, my + 598, 340, 20, "▸ 查看逐字改动   夜色   0.90 → 0.84   −60ms", 12, P.muted);
  } else {
    const cx = mx + 20;
    const cy = my + 216;
    const cw = mw - 40;
    const ch = 330;
    rect(cx, cy, cw, ch, P.bg, { r: 8, stroke: P.border, opacity: 0.8, name: "Chart card" });
    text(cx + 16, cy + 12, 260, 20, "各行最大起点位移（毫秒）", 12.5, P.muted, { weight: 600 });
    text(cx + cw - 310, cy + 12, 294, 20, "虚线 300ms · 琥珀色表示超过 300ms", 12, P.faint);
    const values = [78, 178, 122, 360, 124, 218, 66, 134];
    const maxV = 400;
    const chartX = cx + 48;
    const chartW = cw - 80;
    const chartTop = cy + 56;
    const chartH = 220;
    const baseY = chartTop + chartH;
    [0, 100, 200, 300, 400].forEach((v) => {
      const yy = baseY - (v / maxV) * chartH;
      rect(chartX, yy, chartW, 1, P.border, { opacity: 0.7 });
      text(cx + 12, yy - 8, 32, 16, String(v), 10.5, P.muted);
    });
    // 300ms reference line
    rect(chartX, baseY - (300 / maxV) * chartH, chartW, 1, P.amber, { opacity: 0.7, name: "300ms reference line" });
    const bw = chartW / values.length;
    values.forEach((v, i) => {
      const bh = (v / maxV) * chartH;
      const bx = chartX + i * bw + bw * 0.18;
      rect(bx, baseY - bh, bw * 0.64, bh, v > 300 ? P.amber : P.accent, { r: 3, name: "Bar " + (i + 1), opacity: 0.92 });
      centeredText(chartX + i * bw, baseY + 8, bw, 18, "#" + (i + 1), 11, P.muted);
    });
    text(cx + 56, cy + ch - 26, 500, 18, "柱状图：Recharts · 悬停查看每行改动字数与置信度", 11.5, P.faint);
  }

  divider(mx, my + mh - 58, mw, P.border);
  text(mx + 20, my + mh - 38, 120, 20, "已选 9 字", 12, P.faint);
  pill(mx + 560, my + mh - 44, 56, 30, "全选", P, { bg: P.panel2, stroke: P.border, fg: P.textSoft, r: 6, size: 12 });
  pill(mx + 622, my + mh - 44, 64, 30, "全不选", P, { bg: P.panel2, stroke: P.border, fg: P.textSoft, r: 6, size: 12 });
  pill(mx + 692, my + mh - 44, 56, 30, "取消", P, { bg: P.panel2, stroke: P.border, fg: P.textSoft, r: 6, size: 12 });
  pill(mx + 754, my + mh - 44, 66, 30, "应用选中", P, { bg: P.accent, stroke: P.accent, fg: P.onAccent, r: 6, size: 12, weight: 700 });
  ctx.closeBoard();
}

function drawMobileBoard(P, opts = {}) {
  const bx = opts.x ?? 0;
  const by = opts.y ?? 0;
  addBoard("Mobile Editor · 390×844", bx, by, 390, 844, P.bg);
  drawTopbar(P, { mobile: true });
  drawToolbar(P, { mobile: true });
  drawHud(P, 8, 124, 374, { mobile: true });
  drawTimeline(P, 0, 238, 390, 544, { mobile: true, playing: true, zoom: 56 });
  drawPlayer(P, { mobile: true, playing: true });
  ctx.closeBoard();
}

function drawTokensBoard(P) {
  addBoard("Design Tokens · 灰度与 Signal Desk", 0, 0, 1440, 1000, P.bg);
  rect(0, 0, 1440, 1000, P.bg);
  text(48, 32, 700, 36, "LyricFlow · Design Tokens", 24, P.textStrong, { weight: 700 });
  text(48, 72, 800, 22, "Stage 1 纯灰度（Mono）→ Stage 2 黑白主色 + 强调色（Signal Desk）；组件不直接写孤立色值。", 13.5, P.muted);

  const columns = [
    { key: "Mono", palette: MONO, x: 48 },
    { key: "Signal Desk", palette: COLOR, x: 740 }
  ];
  columns.forEach(({ key, palette, x }) => {
    text(x, 124, 400, 24, key, 16, P.textStrong, { weight: 700 });
    TOKEN_ROWS.forEach(([tokenKey, label, roleKey], i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const sx = x + col * 304;
      const sy = 164 + row * 64;
      const hex = palette[roleKey];
      rect(sx, sy, 284, 52, P.panel, { r: 8, stroke: P.border });
      rect(sx + 8, sy + 8, 36, 36, hex, { r: 6, stroke: P.borderStrong });
      text(sx + 54, sy + 8, 210, 20, label + "  --" + roleKey.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase()), 12.5, P.textSoft, {
        weight: 600
      });
      text(sx + 54, sy + 28, 210, 18, hex.toUpperCase() + " · " + palette.key, 11.5, P.faint);
    });
  });

  divider(48, 712, 1344, P.border);
  text(48, 736, 500, 22, "Typography · Spacing · Motion", 15.5, P.textStrong, { weight: 700 });
  text(48, 772, 620, 24, "一套系统无衬线字体承担全部界面角色；等宽仅用于时间码与测量值。", 13, P.muted);
  text(48, 806, 620, 34, "夜色沿着窗棂慢慢落下", 24, P.textStrong, { weight: 700 });
  text(48, 848, 620, 22, "正文 15px · 说明 13px · 元数据 12px · 等宽 tabular-nums", 12.5, P.faint);
  text(740, 772, 620, 22, "间距 4/8/12/16/20/24/32 · 圆角 6/8/12 · 工具栏 52 · 顶栏 64 · 播放器 68", 12.5, P.muted);
  text(740, 802, 620, 22, "动效：ease-out cubic-bezier(0.23, 1, 0.32, 1) · 按下 120ms · Tooltip 125ms", 12.5, P.muted);
  text(740, 832, 620, 22, "菜单 180/120ms · 弹窗 240/160ms · 进度 scaleX · 减弱动效保留透明度反馈", 12.5, P.muted);
  // HUD mini spec
  rect(48, 890, 520, 72, P.panel, { r: 10, stroke: P.borderStrong });
  text(64, 902, 480, 20, "歌词预览 HUD · 固定三行（上一行 / 当前行 / 下一行）", 13, P.textStrong, { weight: 600 });
  text(64, 926, 486, 20, "独立流式区域：桌面高 126px，移动高 114px；不覆盖工具栏、时间轴、检查器或播放器。", 12, P.muted);
  text(600, 902, 700, 20, "实现映射：Tokens → Tailwind v4 @theme inline；组件 → shadcn/ui + Radix + Lucide；动效 → Motion", 12.5, P.muted);
  text(600, 928, 700, 20, "浮层 → Floating UI；提示 → Sonner；拖拽 → dnd-kit；图表 → Recharts；验收 → Storybook + Playwright + axe", 12.5, P.muted);
  ctx.closeBoard();
}

/* ---------------- Tokens (DTCG) ---------------- */

function buildTokensJson() {
  const set = (P) => ({
    color: Object.fromEntries(
      TOKEN_ROWS.map(([key, label, roleKey]) => [
        roleKey.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase()),
        { $type: "color", $value: P[roleKey], $description: label }
      ])
    ),
    radius: {
      sm: { $type: "dimension", $value: "6px" },
      md: { $type: "dimension", $value: "8px" },
      lg: { $type: "dimension", $value: "12px" }
    },
    typography: {
      body: { $type: "fontFamily", $value: "Segoe UI, Microsoft YaHei, system-ui, sans-serif" },
      mono: { $type: "fontFamily", $value: "Cascadia Mono, Consolas, monospace" }
    }
  });
  return {
    Mono: set(MONO),
    "Signal Desk": set(COLOR),
    $themes: [
      {
        name: "灰度先行 Mono",
        group: "Theme",
        description: "Stage 1 pure grayscale hierarchy pass",
        isSource: false,
        selectedTokenSets: { Mono: "enabled", "Signal Desk": "disabled" }
      },
      {
        name: "Signal Desk",
        group: "Theme",
        description: "Stage 2 monochrome-first palette: neutral black/white base with sparse amber/red/steel-blue accents",
        isSource: true,
        selectedTokenSets: { Mono: "disabled", "Signal Desk": "enabled" }
      }
    ],
    $metadata: {
      tokenSetOrder: ["Mono", "Signal Desk"],
      activeThemes: ["Signal Desk"],
      activeSets: ["Signal Desk"]
    }
  };
}

/* ---------------- Build ---------------- */

const tokens = buildTokensJson();
await writeFile(path.join(OUT_DIR, "lyricflow.tokens.json"), JSON.stringify(tokens, null, 2) + "\n");

ctx.addFile({ name: "LyricFlow · Signal Desk Prototype" });
ctx.addTokensLib(tokens);
for (const P of [MONO, COLOR]) {
  for (const [tokenKey, , roleKey] of TOKEN_ROWS) {
    try {
      ctx.addLibraryColor({
        name: roleKey,
        path: P.key + "/color",
        color: P[roleKey],
        opacity: 1
      });
    } catch {
      /* colour asset creation is best-effort */
    }
  }
}

ctx.addPage({ name: "01 灰度原型 Mono" });
drawEmptyBoard(MONO);
drawEditorBoard(MONO, { x: 1520, y: 0 });
drawEditorBoard(MONO, { inspector: true, x: 0, y: 980 });
drawPreviewBoard(MONO, { x: 1520, y: 980 });
drawPreviewBoard(MONO, { chart: true, x: 0, y: 1960 });
drawMobileBoard(MONO, { x: 1520, y: 1960 });
ctx.closePage();

ctx.addPage({ name: "02 定稿配色 Signal Desk" });
drawEmptyBoard(COLOR);
drawEditorBoard(COLOR, { x: 1520, y: 0 });
drawEditorBoard(COLOR, { inspector: true, x: 0, y: 980 });
drawPreviewBoard(COLOR, { x: 1520, y: 980 });
drawPreviewBoard(COLOR, { chart: true, x: 0, y: 1960 });
drawMobileBoard(COLOR, { x: 1520, y: 1960 });
ctx.closePage();

ctx.addPage({ name: "03 设计令牌 Tokens" });
drawTokensBoard(COLOR);
ctx.closePage();

ctx.closeFile();
const bytes = await penpot.exportAsBytes(ctx);
const outFile = path.join(OUT_DIR, "lyricflow-prototype.penpot");
await writeFile(outFile, bytes);
console.log("Penpot prototype written:", outFile, bytes.length, "bytes");
console.log("Tokens written:", path.join(OUT_DIR, "lyricflow.tokens.json"));
