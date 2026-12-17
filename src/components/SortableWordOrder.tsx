import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { actions } from "@/app/controller";
import type { Word } from "@/lib/types";
import { cn } from "@/lib/utils";

function SortableRow({
  word,
  index,
  selected,
  onSelect
}: {
  word: Word;
  index: number;
  selected: boolean;
  onSelect?: (wordId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: word.id
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex items-center gap-1.5 rounded-sm border border-border bg-bg/50 px-1.5 py-1 text-[12.5px]",
        selected && "border-accent-border bg-accent-soft",
        isDragging && "relative z-20 border-accent shadow-float"
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={"拖动调整「" + (word.text || "空白占位") + "」的顺序"}
        className="inline-grid size-5 flex-none cursor-grab touch-none place-items-center rounded-[4px] text-faint outline-none hover:bg-white/5 hover:text-text-strong focus-visible:ring-2 focus-visible:ring-accent/60 active:cursor-grabbing"
      >
        <GripVertical className="size-3.5" aria-hidden="true" />
      </button>
      <span className={cn("w-4 flex-none text-right font-mono text-[11px] tabular-nums", selected ? "text-muted" : "text-faint")}>
        {index + 1}
      </span>
      <button
        type="button"
        className="min-w-0 flex-1 truncate text-left font-medium text-text-soft outline-none hover:text-text-strong focus-visible:ring-2 focus-visible:ring-accent/50"
        onClick={() => onSelect?.(word.id)}
        title="选中这个字"
      >
        {word.text || "（空）"}
      </button>
      <span className={cn("flex-none font-mono text-[11px] tabular-nums", selected ? "text-muted" : "text-faint")}>
        {word.start.toFixed(2)}s
      </span>
    </li>
  );
}

export function SortableWordOrder({
  lineId,
  words,
  selectedWordId,
  onSelect,
  onReorder
}: {
  lineId: string;
  words: Word[];
  selectedWordId?: string | null;
  onSelect?: (wordId: string) => void;
  onReorder?: (lineId: string, activeId: string, overId: string) => void;
}) {
  const sorted = words.slice().sort((a, b) => a.start - b.start || a.end - b.end);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    (onReorder || actions.reorderLineWords)(lineId, String(active.id), String(over.id));
  };

  return (
    <div className="mt-3">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium tracking-[0.02em] text-muted">字序</span>
        <span className="text-[11.5px] text-faint">拖动调整顺序，时间槽依次重排</span>
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
        accessibility={{
          announcements: {
            onDragStart: ({ active }) => "已拿起 " + String(active.id),
            onDragOver: ({ over }) => (over ? "移动到 " + String(over.id) + " 的位置" : ""),
            onDragEnd: ({ over }) => (over ? "已放到 " + String(over.id) + " 的位置" : "已放下"),
            onDragCancel: () => "已取消排序"
          }
        }}
      >
        <SortableContext items={sorted.map((w) => w.id)} strategy={verticalListSortingStrategy}>
          <ul tabIndex={0} className="max-h-[146px] space-y-1 overflow-y-auto rounded-sm pr-1 outline-none focus-visible:ring-2 focus-visible:ring-accent/40" aria-label="本行字序">
            {sorted.map((w, i) => (
              <SortableRow
                key={w.id}
                word={w}
                index={i}
                selected={w.id === selectedWordId}
                onSelect={onSelect}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </div>
  );
}
