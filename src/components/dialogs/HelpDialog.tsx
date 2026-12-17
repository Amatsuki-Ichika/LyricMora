import { useApp } from "@/store";
import { actions } from "@/app/controller";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "../ui/dialog";
import { Button } from "../ui/button";

const COLUMNS: Array<{ title: string; rows: Array<[string, string]> }> = [
  {
    title: "播放",
    rows: [
      ["播放 / 暂停", "Space"],
      ["停止", "X"],
      ["循环当前行", "L"],
      ["静音", "M"],
      ["音量", "Ctrl + ↑ / ↓"],
      ["逐字节拍器", "底部节拍按钮"],
      ["节拍器音量", "独立于音乐"],
      ["跳转", "← / →（Shift ±5s）"],
      ["大播放头开关", "P"],
      ["歌词预览 / 罗马音", "工具栏"]
    ]
  },
  {
    title: "编辑",
    rows: [
      ["新增行", "N"],
      ["拆分选中字", "W"],
      ["删除字 / 行", "Delete"],
      ["微移选中字", "Alt + ← / →"],
      ["锁定 / 解锁当前字", "K"],
      ["撤销 / 重做", "Ctrl + Z / Y"],
      ["编辑文字", "Enter"],
      ["磁吸边界", "默认开启"],
      ["断开磁吸", "Alt + 拖边界"],
      ["关闭吸附", "Shift + 拖动"],
      ["调整字序", "检查器拖动手柄"]
    ]
  },
  {
    title: "时间轴",
    rows: [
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
      ["待确认字", "琥珀虚线 + 工具栏提示"],
      ["分离 / 吸附", "检查器按钮"],
      ["智能识拍 / BPM", "工具栏"],
      ["节拍网格", "工具栏"],
      ["缩放", "Ctrl + 滚轮"]
    ]
  },
  {
    title: "格式",
    rows: [
      ["音频", "MP3 / WAV / OGG / FLAC / M4A"],
      ["逐字歌词", "ELRC / TTML / JSON"],
      ["行级歌词", "LRC / SRT / VTT / TXT"],
      ["导出", "顶部「导出」"],
      ["自动保存", "本地浏览器"],
      ["留白", "字间空白即幽灵时间"]
    ]
  }
];

export function HelpDialog() {
  const open = useApp((s) => s.dialog?.type === "help");
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) actions.closeDialog();
      }}
    >
      <DialogContent
        className="modal modal-wide help-modal"
        aria-describedby="help-desc"
        onCloseAutoFocus={(e) => actions.restoreDialogFocus(e)}
      >
        <DialogHeader>
          <div>
            <DialogTitle>快捷键与操作</DialogTitle>
            <DialogDescription id="help-desc">LyricFlow · 连续时间轴逐字歌词工作台</DialogDescription>
          </div>
        </DialogHeader>
        <DialogBody>
          <div className="help-grid grid grid-cols-1 gap-x-7 gap-y-5 sm:grid-cols-2">
            {COLUMNS.map((col) => (
              <section key={col.title} aria-label={col.title}>
                <h3 className="m-0 mb-2 text-[13.5px] font-semibold text-text-strong">{col.title}</h3>
                <div className="space-y-0.5">
                  {col.rows.map(([label, key]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between gap-3 border-b border-border/60 py-1.5 text-[12.5px] last:border-b-0"
                    >
                      <span className="text-text-soft">{label}</span>
                      <kbd className="whitespace-nowrap rounded border border-border bg-panel-2 px-1.5 py-0.5 font-mono text-[11.5px] text-text-soft">
                        {key}
                      </kbd>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
          <p className="m-0 mt-5 text-[12.5px] leading-relaxed text-muted">
            播放时工具栏下方是三行逐字歌词预览：上一行 / 当前行 / 下一行。当前行居中并随进度逐字点亮，预览框占据独立区域，不会遮挡时间轴、控制栏或播放器。工具栏「罗马音」按假名转写，含汉字的词读音不唯一，默认不显示；可写成「漢字(かんじ)」显式注音。工具栏「识拍」会分析音频前 120 秒估计 BPM，网格每拍一条线、每 4 拍加粗，BPM 可手动修正。「修正」支持两种引擎：浏览器快速版在本页分析人声起音；本地高精度版先运行项目里的「启动高精度修正.bat」，分离人声后逐字对齐；短句重复或单字重复会在预览里单独列出并给出展开结果。修正结果先按行勾选预览再应用；锁定与手动改过的字始终作为锚点不动，低置信字标为「待确认」。底部左侧的节拍按钮在每个字（英文是每个单词）开始时间发出点击声，音量与音乐独立。检查器里的「字序」列表可以拖动把手调整字的顺序，时间槽会按新顺序重排。
          </p>
        </DialogBody>
        <DialogFooter>
          <span className="mr-auto text-[12px] text-faint">
            全部处理都在本机完成；高精度模式只连接 127.0.0.1 的本地服务，不经过互联网。
          </span>
          <Button variant="primary" size="md" onClick={actions.closeDialog}>
            知道了
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
