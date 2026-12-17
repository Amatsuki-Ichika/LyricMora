# 本地高精度逐字对齐引擎

`tools/hq-align` 是 LyricFlow 的可选本地后端：把用户上传的 WAV 和当前工程歌词发给 FastAPI 服务，在本机完成人声分离与逐字对齐，返回每个字的建议起止时间及检测到的重复。**任何音频/歌词数据都不会离开本机。**

## 1. 目录与模型

```text
tools/hq-align/
├── server.py               # FastAPI: /api/ping, /api/align, 静态文件挂载
├── engine.py               # 对齐核心
├── requirements.txt        # Python 依赖
├── models/                 # 不入库，需要手动放置
│   ├── ja-ctc/             # Wav2Vec2 日语 CTC（transformers 格式）
│   ├── demucs/             # htdemucs（htdemucs.yaml + 955717e8-8726e21a.th）
│   └── mms/
│       └── checkpoints/model.pt   # Meta MMS_FA 多语种强制对齐模型
└── .cache/                 # 不入库，按音频哈希缓存人声 16k 波形 .npy
```

Python 依赖版本参考 `requirements.txt`（开发环境为 Python 3.12 + torch 2.14 cu126；无 CUDA 时自动回退 CPU，但 Demucs 与推理会明显变慢）。

模型获取提示（需遵循各模型原始许可）：

- `ja-ctc`：日语 Wav2Vec2 CTC 模型（transformers 目录结构）。
- `demucs`：`htdemucs` 权重与 YAML。
- `mms`：`torchaudio` MMS_FA 对应 checkpoint（`model.pt`，由 `torchaudio.pipelines.MMS_FA` 结构加载）。

## 2. 服务接口

启动：

```powershell
cd tools/hq-align
python -m uvicorn server:app --host 127.0.0.1 --port 8765
```

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/ping` | 返回 `{ok, error, device}`；`ok` 表示模型已加载。 |
| `POST` | `/api/align` | `multipart/form-data`：`audio`（WAV 文件）+ `project`（JSON 字符串）。返回 `{updates, repeats, stats, engine}`。 |
| `GET` | `/` | 以仓库根目录为静态目录挂载前端页面。 |

`project` 只需包含 `lines[].words[]` 的 `{id, text, start, end, locked?, manual?}`；前端会把当前 AudioBuffer 转成 16-bit WAV 再上传。服务端将上传内容写入系统临时目录，请求结束后在 `finally` 中删除。

### 返回结构

```jsonc
{
  "updates": [
    {
      "id": "w_...",
      "lineId": "l_...",
      "start": 12.345,
      "end": 12.567,
      "conf": 0.85,
      "shift": 0.034,
      "moved": true,
      "anchor": false,
      "source": "mms" // mms | en_mms | ctc | prior | repeat | keep | anchor | punct
    }
  ],
  "repeats": [
    {
      "lineId": "l_...",
      "kind": "tokens",       // 或省略表示整句重复
      "count": 5,
      "conf": 0.95,
      "groups": [{"text": "注", "count": 5, "start": 48.98, "end": 50.09}],
      "words": [{"id": "...", "text": "注", "start": 48.98, "end": 49.21, "repeat": 1}]
    }
  ],
  "stats": {
    "lines": 46, "words": 463, "changed": 463, "moved": 444,
    "anchors": 0, "coverage": 0.726, "mms": 152,
    "repeats": 2, "repeatWords": 16,
    "globalShift": 0.0624, "mode": {"ctc": 4, "mms": 39, "keep": 3}
  },
  "engine": "ctc"
}
```

`anchors`（`locked` 或 `manual`）在输出中原样保留起点与结束时间，`source = "anchor"`。

## 3. 对齐流程

### 3.1 人声分离与缓存

`Aligner.vocals()`：

1. 用音频文件字节的 SHA-1 前 20 位作为缓存键，命中 `.cache/<hash>.vocals16.npy` 则直接返回 16kHz 单声道人声。
2. 未命中时读取音频、转双声道交给 Demucs `htdemucs` 分离，取 `vocals` 声道，重采样到 16kHz 后写缓存。
3. Demucs 不可用或失败时回退到原混音单声道，并继续后续对齐。

> 缓存键基于**上传的 WAV 字节**。浏览器每次由同一音频生成的 WAV 通常一致；若更换音频文件或导出采样率变化，可能产生新缓存。删除对应 `.npy` 可强制重新分离。

### 3.2 全局偏移与行上下文

- `align_project()` 先对每一行做预处理：识别有意义的字（排除标点/特殊符号），按字符种类分为日语、英文与混合行，并提取输入时间形状与行间边界。
- 第一遍对每行用多窗口（`_compute_line_raw`）尝试 MMS 与日语 CTC，估计每字的初始候选；随后从所有行的候选位移中取中位数作为 `global_shift`，用于吸收社区歌词常见的整体时间偏移。
- `_build_onset_peaks()` 预先从人声计算全曲起音峰（时间、强度），供重复检测与起音细化使用。

### 3.3 两种声学模型

| 模型 | 作用 |
| --- | --- |
| **日语 Wav2Vec2 CTC**（`ja-ctc`） | 把日语歌词通过 `pykakasi` 转成假名/读音 token，与 CTC 帧后验对齐，得到纯日语句字级边界。 |
| **多语种 MMS_FA**（`mms`） | 强制对齐英文词与罗马化日语；对英日混排行按语言切段分别对齐。 |
| **自相似 / 重复先验**（`vocal_groups`、`detect_repeats`、`find_repeat_prior`） | 对短句在音频中多次出现的情况做自相似匹配，整句重复可展开成多遍；`_fix_compressed_pairs` 修正被压缩成近零时长的相邻字对。 |

每行的对齐窗口并不是直接取 `[当前行起点, 下一行起点]`：`_robust_rows()` 会在多个扰动窗口上重复调用模型，按行内一致性与模型分数筛选，降低单个窗口误抓邻行音节的风险。

### 3.4 融合与约束

`_fusion_word()` 按模型证据权重与置信度融合 CTC、MMS 与输入先验；`_pick_start()` 在多候选且声学结果彼此一致时采用声学共识。`_align_ctx()` / `_apply_constraints()` 保证：

- 字起点随行内顺序单调递增，并满足最小字时长 `MIN_DUR = 0.008s`；
- 与相邻行、行尾及前一行末字不重叠；
- 标点/不可唱字按输入相对偏移 + `global_shift` 放置；
- 英文与混排行在更宽的窗口中尝试捕捉实际英文段；
- 缩放与窗口选择考虑输入时间形状，但不会把输入时间当作真值。

### 3.5 第二遍：行尾静音裁剪与单字重复展开

这两类都是社区逐字歌词常见问题，由 `align_project()` 在融合之后统一处理：

**行尾人声结束检测（解决长静音被拉成一个字十几秒）**

- `_frame_rms()` / `_trailing_vocal_end()` 逐帧计算人声 RMS：从末字起点附近开始，若在行尾边界前出现持续 ≥0.30s 的安静段，则返回最后一个活跃帧作为人声结束位置。
- 当模拟行尾窗口明显超出人声结束（`te - v_end > 0.6s`）时，计算裁剪窗口 `te_trim`。当差距超过 2s 时直接使用裁剪窗口；否则比较宽窗口与裁剪窗口的 MMS 平均对齐分数，裁剪更优才使用。这样可截断真正的大段静音，又不会误伤正常短停顿行。
- 输出时若触发了 trail 分支，末字 `end` 限制在 `trail_end + 0.05` 附近，避免制造虚假的超长尾字。

**单字重复展开（解决原 LRC 只写一次、实际唱了多遍）**

- 仅处理尚未被整句重复逻辑处理、无锚点、且至少有两个有意义字的行。
- 候选条件（通用）：
  1. 单字符日语字（排除促音 `っ/ッ`）；
  2. 第一遍临时时长 ≥ 0.55s，且输入跨度 > 0.45s；
  3. 依据本行输入平均字距估计重复次数 `k = round(输入跨度 / clamp(平均字距, 0.205, 0.34))`，仅接受 `5 ≤ k ≤ 8`；
  4. 在候选窗口内用动态规划选取恰好 `k` 个起音峰（`_onset_chain_exact`，间距目标 0.23s、惩罚偏离均匀间距的链），要求链窗口足够长；
  5. 用 STFT 谱平坦度（`_peak_noise_flatness`）检查每个峰前的辅音噪声证据，至少 75% 的峰达到阈值，从而排除持续元音/长音（如「冥」「体」等）误判。
- 若一行检测到多个重复块（如 `注×5 ... キ×5`），两侧块之间的自由字用剩余起音峰重新定位（`_pick_onset_peaks` + 0.04s 前移补偿），行尾结合 VAD `trail_end` 确定最后结束时间。
- 输出 `repeats[].kind = "tokens"`，并给出 `groups`（连续重复组摘要）与完整 `words`；前端预览把该行展开后应用。

> 该机制只由音频证据与时间结构驱动，不包含歌曲名、歌词或时间点特判。

## 4. 精度、确定性与回归

开发期在本地两首测试曲目上的观测结果（见 `AGENTS.md` 的回归表）：

- `p.h.`（日语快歌）第 10–18 行对照人工部分修改版（89 字，含第 15 行展开的 17 字）：起点 MAE ≈ 0.024s，最大 ≈ 0.220s；行尾误差 MAE ≈ 0.026s；第 36 行长静音问题修复为约 1.9s 的合理行长度；第 15、37 行自动展开 `注×5、キ×5`。
- `Telephone`（英日混唱）全曲 526 个匹配起点：MAE ≈ 0.038s，93.2% 在 100ms 内，99.05% 在 200ms 内，最大 0.276s。
- 同一输入在两个独立 Python 进程中运行：更新数量一致，起止时间 0 差异。
- 锚点测试：将前若干行标记为 `manual` 后运行，所有锚点起止时间 0 改动。

回归注意事项：

- 人工修正文件是唯一可靠真值；社区 LRC 或自动输出不能当作真值。
- 测试歌曲的完整人工参考仅覆盖部分行时，不要用未校对行评估精度。
- 修改阈值/权重后至少重跑上述两类歌曲（含混唱与单语快歌），并额外检查：锚点不变、重复运行一致、未引入过拟合特判。
- 引擎无随机采样，输出应保持逐位一致；若新增依赖/逻辑引入不确定性，先用固定顺序与确定性算法修正。

## 5. 已知局限

- 声学模型对极端混响、强和声或人声被淹没的段落仍可能偏移；低置信行应人工试听确认。
- 单字重复检测要求至少 5 次且起音/辅音证据充分；更少次数（如 2–4 次）或连音式重复目前不会展开。
- 同一行内重复块之间的自由字仅用起音峰做近似定位，复杂快唱段落可能存在几十毫秒误差。
- 行尾 VAD 基于 RMS 能量，极安静的耳语尾音可能被提前截断；因此仅在明显长静音时触发裁剪。
- Demucs 首次分离耗时取决于 GPU；无 CUDA 时会显著变慢，但不影响正确性。
