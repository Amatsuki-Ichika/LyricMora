import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const meta = {
  title: "Foundations/Colors",
  parameters: { layout: "padded" }
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const TOKENS: Array<{ label: string; token: string; swatch: string; fg?: string }> = [
  { label: "画布", token: "--bg", swatch: "bg-bg" },
  { label: "面板", token: "--panel", swatch: "bg-panel" },
  { label: "结构线", token: "--border-strong", swatch: "bg-border-strong" },
  { label: "正文", token: "--text", swatch: "bg-text" },
  { label: "弱化文字", token: "--faint", swatch: "bg-faint" },
  { label: "主强调 · 纸白", token: "--accent", swatch: "bg-accent" },
  { label: "播放/提醒 · 琥珀", token: "--amber", swatch: "bg-amber" },
  { label: "危险 · 珊瑚红", token: "--danger", swatch: "bg-danger" },
  { label: "就绪 · 钢蓝", token: "--success", swatch: "bg-success" }
];

function ThemePanel({ theme, title, subtitle }: { theme: "mono" | "color"; title: string; subtitle: string }) {
  return (
    <section
      data-theme={theme}
      className="flex-1 rounded-xl border border-border-strong bg-bg p-5 text-text"
      aria-label={title}
    >
      <div className="mb-1 text-[15px] font-semibold text-text-strong">{title}</div>
      <p className="m-0 mb-4 text-[12.5px] text-muted">{subtitle}</p>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TOKENS.map((t) => (
          <div key={t.token} className="rounded-md border border-border bg-panel p-2">
            <div className={`h-8 w-full rounded-sm border border-border ${t.swatch}`} />
            <div className="mt-1.5 text-[12px] font-medium text-text-soft">{t.label}</div>
            <div className="font-mono text-[11px] text-faint">{t.token}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-md border border-border bg-panel p-3">
        <Button variant="primary" size="sm">
          载入音频
        </Button>
        <Button variant="secondary" size="sm">
          取消
        </Button>
        <Button variant="ghost" size="sm">
          示例
        </Button>
        <Badge variant="accent">本地高精度</Badge>
        <Badge variant="amber">待确认</Badge>
        <span className="text-[12.5px] text-muted">正文 13px · 元数据 12px</span>
      </div>

      <div className="mt-3 rounded-lg border border-border-strong bg-panel px-4 py-3">
        <div className="text-center text-[20px] font-semibold text-text-strong">
          夜色沿着窗棂<span className="text-text/35">慢慢落下</span>
        </div>
        <div className="mt-1 text-center text-[13.5px] text-text/45">灯火把影子拉得很长</div>
      </div>
    </section>
  );
}

export const GrayscaleFirstThenColor: Story = {
  name: "灰度校验 → 黑白主色 + 强调色",
  render: () => (
    <div className="flex flex-col gap-4 xl:flex-row">
      <ThemePanel
        theme="mono"
        title="Stage 1 · 纯灰度层级校验"
        subtitle="只用明度与 1px 结构线检查信息层级、密度、焦点与选中态；完全不使用色相。"
      />
      <ThemePanel
        theme="color"
        title="Stage 2 · Signal Desk 定稿（黑白主色 + 强调色）"
        subtitle="页面主体保持中性黑白灰：纸白作主强调，琥珀/珊瑚红/钢蓝只用于少量状态信号；不使用绿色。"
      />
    </div>
  )
};
