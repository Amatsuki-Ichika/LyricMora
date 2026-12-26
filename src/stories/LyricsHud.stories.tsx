import type { Meta, StoryObj } from "@storybook/react-vite";
import { LyricsHudView } from "@/components/LyricsHud";
import type { Project } from "@/lib/types";

const project: Project = {
  title: "Demo · Echo",
  artist: "LyricMora",
  lines: [
    {
      id: "l1",
      part: "主歌",
      words: [
        { id: "w1", text: "夜色", start: 0.9, end: 1.5 },
        { id: "w2", text: "沿着", start: 1.5, end: 2.05 },
        { id: "w3", text: "窗棂", start: 2.05, end: 2.7 },
        { id: "w4", text: "慢慢", start: 2.7, end: 3.25 },
        { id: "w5", text: "落下", start: 3.25, end: 4.0 }
      ]
    },
    {
      id: "l2",
      part: "主歌",
      words: [
        { id: "w6", text: "灯火", start: 4.8, end: 5.4 },
        { id: "w7", text: "把", start: 5.4, end: 5.75 },
        { id: "w8", text: "影子", start: 5.75, end: 6.4 },
        { id: "w9", text: "拉得", start: 6.4, end: 7.0 },
        { id: "w10", text: "很长", start: 7.0, end: 7.8 }
      ]
    },
    {
      id: "l3",
      part: "主歌",
      words: [
        { id: "w11", text: "我把", start: 8.6, end: 9.25 },
        { id: "w12", text: "心事", start: 9.25, end: 9.9 },
        { id: "w13", text: "写进", start: 9.9, end: 10.6 },
        { id: "w14", text: "风里", start: 10.6, end: 11.3 }
      ]
    },
    {
      id: "l4",
      part: "尾声",
      words: [
        { id: "w15", text: "在", start: 27.7, end: 28.15 },
        { id: "w16", text: "时间", start: 28.15, end: 28.85 },
        { id: "w17", text: "尽头", start: 28.85, end: 29.45 },
        { id: "w18", text: "回响", start: 29.45, end: 29.95 }
      ]
    }
  ]
};

const japanese: Project = {
  title: "日本語サンプル",
  artist: "LyricMora",
  lines: [
    {
      id: "j1",
      part: "",
      words: [
        { id: "jw1", text: "よる", start: 0.2, end: 0.8 },
        { id: "jw2", text: "を", start: 0.8, end: 1.05 },
        { id: "jw3", text: "こえて", start: 1.05, end: 1.9 },
        { id: "jw4", text: "はしる", start: 1.9, end: 2.8 }
      ]
    },
    {
      id: "j2",
      part: "",
      words: [
        { id: "jw5", text: "かぜ", start: 3.2, end: 3.8 },
        { id: "jw6", text: "の", start: 3.8, end: 4.05 },
        { id: "jw7", text: "なか", start: 4.05, end: 4.7 }
      ]
    },
    {
      id: "j3",
      part: "",
      words: [
        { id: "jw8", text: "ひかり", start: 5.2, end: 6.0 },
        { id: "jw9", text: "を", start: 6.0, end: 6.25 },
        { id: "jw10", text: "さがす", start: 6.25, end: 7.2 }
      ]
    }
  ]
};

const meta = {
  title: "Components/LyricsHud",
  component: LyricsHudView,
  parameters: { layout: "padded" },
  argTypes: {
    playhead: { control: { type: "range", min: 0, max: 30, step: 0.05 } },
    romaji: { control: "boolean" }
  },
  render: (args) => (
    <div className="mx-auto w-full max-w-[1000px] rounded-lg border border-border bg-bg p-3">
      <LyricsHudView {...args} />
    </div>
  )
} satisfies Meta<typeof LyricsHudView>;

export default meta;
type Story = StoryObj<typeof LyricsHudView>;

export const Playing: Story = {
  name: "Three-line preview · playing",
  args: { project, playhead: 2.35, romaji: false }
};

export const BeforeFirstLine: Story = {
  name: "Three-line preview · start (no previous line)",
  args: { project, playhead: 0, romaji: false }
};

export const LastLine: Story = {
  name: "Three-line preview · last line (no next line)",
  args: { project, playhead: 29.2, romaji: false }
};

export const JapaneseRomaji: Story = {
  name: "Three-line preview · Japanese romaji",
  args: { project: japanese, playhead: 1.35, romaji: true }
};
