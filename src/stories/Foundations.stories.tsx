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
  { label: "Canvas", token: "--bg", swatch: "bg-bg" },
  { label: "Panel", token: "--panel", swatch: "bg-panel" },
  { label: "Border", token: "--border-strong", swatch: "bg-border-strong" },
  { label: "Text", token: "--text", swatch: "bg-text" },
  { label: "Muted text", token: "--faint", swatch: "bg-faint" },
  { label: "Primary accent · cobalt", token: "--accent", swatch: "bg-accent" },
  { label: "Playhead / notice · amber", token: "--amber", swatch: "bg-amber" },
  { label: "Danger · dusty rose", token: "--danger", swatch: "bg-danger" },
  { label: "Ready · sage", token: "--success", swatch: "bg-success" }
];

function ThemePanel({ theme, title, subtitle }: { theme: "mono" | "color"; title: string; subtitle: string }) {
  return (
    <section
      data-theme={theme}
      className="flex-1 rounded-xl border border-border bg-bg p-5 text-text"
      aria-label={title}
    >
      <div className="mb-1 text-[15px] font-semibold text-text-strong">{title}</div>
      <p className="m-0 mb-4 text-[12.5px] text-muted">{subtitle}</p>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-3">
        {TOKENS.map((t) => (
          <div key={t.token} className="rounded-lg border border-border bg-panel p-2">
            <div className={`h-8 w-full rounded-md border border-border ${t.swatch}`} />
            <div className="mt-1.5 text-[12px] font-medium text-text-soft">{t.label}</div>
            <div className="font-mono text-[11px] text-faint">{t.token}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-panel p-3">
        <Button variant="primary" size="sm">
          Load audio
        </Button>
        <Button variant="secondary" size="sm">
          Cancel
        </Button>
        <Button variant="ghost" size="sm">
          Demo
        </Button>
        <Badge variant="accent">Local high accuracy</Badge>
        <Badge variant="amber">Flagged</Badge>
        <span className="text-[12.5px] text-muted">Body 13px · Metadata 12px</span>
      </div>

      <div className="mt-4 rounded-lg border border-border bg-panel px-4 py-3">
        <div className="text-center text-[20px] font-semibold text-text-strong">
          Night falls along the window<span className="text-text/35">slowly down</span>
        </div>
        <div className="mt-1 text-center text-[13.5px] text-text/45">Lamplight casts shadows stretching long</div>
      </div>
    </section>
  );
}

export const GrayscaleFirstThenColor: Story = {
  name: "Grayscale pass → neutral surfaces + single accent",
  render: () => (
    <div className="flex flex-col gap-4 xl:flex-row">
      <ThemePanel
        theme="mono"
        title="Stage 1 · Pure grayscale hierarchy pass"
        subtitle="Check hierarchy, density, focus and selection with lightness and 1px structure lines only; no hue at all."
      />
      <ThemePanel
        theme="color"
        title="Stage 2 · Signal Desk final (de-ai-ui)"
        subtitle="Neutral charcoal ramp + a single cobalt accent (≤5% area) + low-saturation semantic colors; no blue-purple gradients or colored card borders."
      />
    </div>
  )
};
