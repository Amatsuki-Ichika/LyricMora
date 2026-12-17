import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { Badge } from "@/components/ui/badge";
import { Tip } from "@/components/ui/tooltip";
import { ExportMenu } from "@/components/ExportMenu";

const meta = {
  title: "Components/Controls",
  parameters: { layout: "padded" }
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const ButtonsAndToggles: Story = {
  name: "按钮 / 切换 / 工具提示",
  render: () => (
    <div className="max-w-[720px] space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-panel p-3">
        <Button variant="primary">
          <Sparkles aria-hidden="true" />
          开始修正
        </Button>
        <Button variant="secondary">
          <Plus aria-hidden="true" />
          新增行
        </Button>
        <Button variant="ghost">取消</Button>
        <Button variant="danger">删除本行</Button>
        <Button variant="primary" disabled>
          对齐中…
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-panel p-3">
        <Tip label="首次悬停延迟 380ms；相邻控件 450ms 内即时显示">
          <Button variant="secondary" size="sm" aria-label="罗马音">
            悬停查看 Tooltip
          </Button>
        </Tip>
        <Toggle pressed aria-label="频谱背景">
          频谱
        </Toggle>
        <Toggle pressed={false} aria-label="大播放头">
          大播放头
        </Toggle>
        <Badge variant="accent">本地高精度</Badge>
        <Badge variant="amber">待确认</Badge>
        <Badge>12 字</Badge>
      </div>
    </div>
  )
};

export const ExportDropdown: Story = {
  name: "导出菜单（Floating UI）",
  render: () => (
    <div className="flex min-h-[420px] items-start justify-center rounded-lg border border-border bg-bg-elev p-8">
      <ExportMenu onExport={() => {}} onClear={() => {}} />
    </div>
  )
};
