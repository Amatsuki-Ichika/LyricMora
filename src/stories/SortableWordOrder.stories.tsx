import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { SortableWordOrder } from "@/components/SortableWordOrder";
import type { Word } from "@/lib/types";

const initial: Word[] = [
  { id: "a", text: "夜色", start: 0.9, end: 1.5 },
  { id: "b", text: "沿着", start: 1.5, end: 2.05 },
  { id: "c", text: "窗棂", start: 2.05, end: 2.7 },
  { id: "d", text: "慢慢", start: 2.7, end: 3.25 },
  { id: "e", text: "落下", start: 3.25, end: 4.0 }
];

function SortableDemo() {
  const [words, setWords] = useState<Word[]>(initial);
  const [selected, setSelected] = useState<string | null>("a");

  const reorder = (_lineId: string, activeId: string, overId: string) => {
    const sorted = words.slice().sort((x, y) => x.start - y.start);
    const from = sorted.findIndex((w) => w.id === activeId);
    const to = sorted.findIndex((w) => w.id === overId);
    if (from < 0 || to < 0) return;
    const slots = sorted.map((w) => ({ start: w.start, end: w.end }));
    const next = sorted.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setWords(next.map((w, i) => ({ ...w, start: slots[i].start, end: slots[i].end })));
  };

  return (
    <div className="w-[320px] rounded-lg border border-border bg-bg-elev p-4">
      <SortableWordOrder
        lineId="demo"
        words={words}
        selectedWordId={selected}
        onSelect={setSelected}
        onReorder={reorder}
      />
    </div>
  );
}

const meta = {
  title: "Components/SortableWordOrder",
  parameters: { layout: "centered" }
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const DragAndKeyboard: Story = {
  name: "Word order list (dnd-kit drag / keyboard)",
  render: () => <SortableDemo />
};
