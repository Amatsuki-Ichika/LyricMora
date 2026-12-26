import type { Meta, StoryObj } from "@storybook/react-vite";
import { PreviewDialogView } from "@/components/dialogs/PreviewDialog";
import type { PreviewData } from "@/lib/types";

const preview: PreviewData = {
  sourceLabel: "Local high accuracy · Japanese CTC + multilingual",
  changedWords: 9,
  rowCount: 3,
  repeatCount: 1,
  uncertain: 1,
  rows: [
    {
      key: "line:l1",
      lineId: "l1",
      kind: "line",
      lineNo: 1,
      text: "夜色沿着窗棂慢慢落下",
      count: 4,
      defaultOn: true,
      maxShiftMs: 78,
      avgConf: 0.72,
      minConf: 0.54,
      ctcCount: 4,
      uniCount: 0,
      diffs: [
        { key: "d1", char: "夜色", oldStart: 0.9, newStart: 0.84, deltaMs: -60, low: false },
        { key: "d2", char: "窗棂", oldStart: 2.05, newStart: 1.97, deltaMs: -80, low: false },
        { key: "d3", char: "落下", oldStart: 3.25, newStart: 3.18, deltaMs: -70, low: true }
      ],
      moreCount: 1
    },
    {
      key: "repeat:l2",
      lineId: "l2",
      kind: "repeat",
      lineNo: 2,
      text: "注 注 注",
      count: 5,
      defaultOn: true,
      maxShiftMs: 0,
      avgConf: 0.83,
      minConf: 0.83,
      ctcCount: 0,
      uniCount: 0,
      repeat: {
        kind: "tokens",
        count: 5,
        conf: 0.83,
        groups: [{ text: "注", count: 5, start: 4.1, end: 5.6 }],
        words: [
          { id: "w1", text: "注", start: 4.1, end: 4.4, conf: 0.83 },
          { id: "w2", text: "注", start: 4.4, end: 4.7, conf: 0.83 },
          { id: "w3", text: "注", start: 4.7, end: 5.0, conf: 0.83 },
          { id: "w4", text: "注", start: 5.0, end: 5.3, conf: 0.83 },
          { id: "w5", text: "注", start: 5.3, end: 5.6, conf: 0.83 }
        ]
      },
      diffs: [],
      moreCount: 0
    },
    {
      key: "line:l3",
      lineId: "l3",
      kind: "line",
      lineNo: 3,
      text: "灯火把影子拉得很长",
      count: 5,
      defaultOn: false,
      maxShiftMs: 360,
      avgConf: 0.58,
      minConf: 0.42,
      ctcCount: 0,
      uniCount: 1,
      diffs: [{ key: "d4", char: "灯火", oldStart: 4.8, newStart: 5.16, deltaMs: 360, low: true }],
      moreCount: 4
    }
  ]
};

const meta = {
  title: "Components/PreviewDialog",
  parameters: { layout: "fullscreen" }
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const CorrectionPreview: Story = {
  name: "Correction preview (rows / repeats / Recharts)",
  render: () => (
    <div className="min-h-[640px] bg-bg p-8 text-muted">
      <p className="m-0 text-[13px]">Background workbench (the dialog overlays through a fixed Portal)</p>
      <PreviewDialogView
        open
        preview={preview}
        onClose={() => {}}
        onApply={() => {}}
        onPlayLine={() => {}}
      />
    </div>
  )
};
