import type { Meta, StoryObj } from "@storybook/react-vite";
import { EmptyStateView } from "@/components/EmptyState";

const meta = {
  title: "Components/EmptyState",
  component: EmptyStateView,
  parameters: { layout: "centered" },
  args: {
    onLoadAudio: () => {},
    onLoadLyrics: () => {},
    onDemo: () => {},
    onHelp: () => {}
  }
} satisfies Meta<typeof EmptyStateView>;

export default meta;
type Story = StoryObj<typeof EmptyStateView>;

export const Onboarding: Story = {
  name: "Empty state · onboarding and formats",
  render: (args) => (
    <div className="relative h-[420px] w-[min(900px,90vw)] overflow-hidden rounded-lg border border-border bg-bg pb-6">
      <EmptyStateView {...args} />
    </div>
  )
};
