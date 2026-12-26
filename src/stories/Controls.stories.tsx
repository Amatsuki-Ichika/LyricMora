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
  name: "Buttons / Toggles / Tooltips",
  render: () => (
    <div className="max-w-[720px] space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-panel p-3">
        <Button variant="primary">
          <Sparkles aria-hidden="true" />
          Start correction
        </Button>
        <Button variant="secondary">
          <Plus aria-hidden="true" />
          Add line
        </Button>
        <Button variant="ghost">Cancel</Button>
        <Button variant="danger">Delete line</Button>
        <Button variant="primary" disabled>
          Aligning…
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-panel p-3">
        <Tip label="First hover opens after 380ms; adjacent controls open instantly within 450ms">
          <Button variant="secondary" size="sm" aria-label="Romaji">
            Hover to see Tooltip
          </Button>
        </Tip>
        <Toggle pressed aria-label="Romaji">
          Romaji
        </Toggle>
        <Toggle pressed={false} aria-label="Flagged">
          Flagged
        </Toggle>
        <Badge variant="accent">Local high accuracy</Badge>
        <Badge variant="amber">Flagged</Badge>
        <Badge>12 words</Badge>
      </div>
    </div>
  )
};

export const ExportDropdown: Story = {
  name: "Export menu (Floating UI)",
  render: () => (
    <div className="flex min-h-[420px] items-start justify-center rounded-lg border border-border bg-bg-elev p-8">
      <ExportMenu onExport={() => {}} onClear={() => {}} />
    </div>
  )
};
