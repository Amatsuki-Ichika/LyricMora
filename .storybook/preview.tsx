import type { Decorator, Preview } from "@storybook/react-vite";
import "../src/styles/app.css";
import "../src/legacy/legacy";
import { TooltipProvider } from "@/components/ui/tooltip";

export const globalTypes = {
  theme: {
    name: "Theme",
    description: "Stage 1 pure grayscale pass vs Stage 2 monochrome-first Signal Desk palette",
    defaultValue: "color",
    toolbar: {
      icon: "paintbrush",
      items: [
        { value: "color", title: "Color · 黑白主色 + 强调色" },
        { value: "mono", title: "Mono · 纯灰度" }
      ],
      dynamicTitle: true
    }
  }
};

const withTheme: Decorator = (Story, context) => {
  const theme = context.globals.theme === "mono" ? "mono" : "color";
  return (
    <div data-theme={theme} className="min-h-[320px] bg-bg p-5 font-sans text-text antialiased">
      <TooltipProvider delayDuration={380} skipDelayDuration={450} disableHoverableContent>
        <Story />
      </TooltipProvider>
    </div>
  );
};

const preview: Preview = {
  decorators: [withTheme],
  parameters: {
    layout: "padded",
    backgrounds: { disable: true },
    options: {
      storySort: {
        order: ["Foundations", "Components"]
      }
    }
  }
};

export default preview;
