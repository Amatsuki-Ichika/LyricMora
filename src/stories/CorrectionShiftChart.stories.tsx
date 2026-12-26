import type { Meta, StoryObj } from "@storybook/react-vite";
import { CorrectionShiftChart } from "@/components/CorrectionShiftChart";
import type { PreviewRow } from "@/lib/types";

function row(lineNo: number, maxShiftMs: number, conf = 0.78): PreviewRow {
  return {
    key: "line:l" + lineNo,
    lineId: "l" + lineNo,
    kind: "line",
    lineNo,
    text: "示例歌词",
    count: 4,
    defaultOn: true,
    maxShiftMs,
    avgConf: conf,
    minConf: conf - 0.1,
    ctcCount: 2,
    uniCount: 0,
    diffs: [],
    moreCount: 0
  };
}

const rows: PreviewRow[] = [
  row(1, 78, 0.7),
  row(2, 178, 0.61),
  row(3, 122, 0.64),
  row(4, 360, 0.58),
  row(5, 124, 0.66),
  row(6, 218, 0.72)
];

const repeatOnly: PreviewRow[] = [
  {
    key: "repeat:l7",
    lineId: "l7",
    kind: "repeat",
    lineNo: 7,
    text: "君の名前を呼ぶ 君の名前を呼ぶ",
    count: 10,
    defaultOn: true,
    maxShiftMs: 0,
    avgConf: 0.82,
    minConf: 0.82,
    ctcCount: 0,
    uniCount: 0,
    repeat: { count: 2, words: [], conf: 0.82 },
    diffs: [],
    moreCount: 0
  }
];

const meta = {
  title: "Components/CorrectionShiftChart",
  parameters: { layout: "padded" }
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const BarChart: Story = {
  name: "Max per-line shift (Recharts)",
  render: () => (
    <div className="w-[min(680px,92vw)]">
      <CorrectionShiftChart rows={rows} />
    </div>
  )
};

export const RepeatOnly: Story = {
  name: "Repeat-only rows (no shift data)",
  render: () => (
    <div className="w-[min(680px,92vw)]">
      <CorrectionShiftChart rows={repeatOnly} />
    </div>
  )
};
