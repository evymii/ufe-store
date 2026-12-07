"use client";

import { useState } from "react";
import { Reorder, useDragControls } from "motion/react";
import type { DesignElement } from "@ums/shared";
import {
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Image as ImageIcon,
  Lock,
  Trash2,
  Type,
  Unlock,
} from "lucide-react";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useEditorStore } from "../state/editor-store";

/**
 * The design's layers, top of the stack first. Drag a row by its handle (or use the arrows) to
 * change the order; the drop is one undo step.
 */
export function LayersPanel() {
  const elements = useEditorStore((s) => s.doc?.elements ?? []);
  const setLayerOrder = useEditorStore((s) => s.setLayerOrder);
  const L = t.editor.layers;
  // Top of the stack first. While a row is dragged the order lives here; the drop commits it.
  const [dragOrder, setDragOrder] = useState<string[] | null>(null);
  const order = dragOrder ?? elements.map((e) => e.id).reverse();
  const drop = () => {
    if (dragOrder) setLayerOrder(dragOrder);
    setDragOrder(null);
  };

  if (!elements.length) return <p className="type-body-s text-fg-secondary">{L.empty}</p>;
  const byId = new Map(elements.map((e) => [e.id, e]));

  return (
    <Reorder.Group
      axis="y"
      values={order}
      onReorder={setDragOrder}
      className="space-y-2"
      aria-label={t.editor.tools.layers}
    >
      {order.map((id, i) => {
        const el = byId.get(id);
        return el ? (
          <LayerRow
            key={id}
            el={el}
            first={i === 0}
            last={i === order.length - 1}
            onDrop={drop}
          />
        ) : null;
      })}
    </Reorder.Group>
  );
}

function LayerRow({
  el,
  first,
  last,
  onDrop,
}: {
  el: DesignElement;
  first: boolean;
  last: boolean;
  onDrop: () => void;
}) {
  const config = useEditorStore((s) => s.config)!;
  const selectedId = useEditorStore((s) => s.selectedId);
  const { select, updateElement, removeElement, duplicateElement, moveLayer } =
    useEditorStore.getState();
  const drag = useDragControls();
  const L = t.editor.layers;
  const name =
    el.type === "logo"
      ? (config.logos.find((l) => l.id === el.logoId)?.name ?? L.logo)
      : `“${el.text.replace(/\n/g, " ")}”`;
  const regionLabel = config.regions.find((r) => r.id === el.regionId)?.label ?? "";

  return (
    <Reorder.Item
      value={el.id}
      dragListener={false}
      dragControls={drag}
      onDragEnd={onDrop}
      className={cn(
        "group relative flex items-center gap-1 rounded-xl border py-2 pr-2 pl-1 transition-colors",
        el.id === selectedId ? "border-brand bg-brand-tint" : "border-line bg-surface",
      )}
      whileDrag={{ scale: 1.02, boxShadow: "0 8px 24px rgb(14 16 20 / 0.12)", zIndex: 1 }}
    >
      <button
        type="button"
        aria-label={L.drag}
        className="grid h-8 w-5 shrink-0 cursor-grab touch-none place-items-center rounded text-fg-tertiary hover:text-fg-secondary active:cursor-grabbing"
        onPointerDown={(e) => drag.start(e)}
        // Keyboard: ↑ / ↓ on the focused handle moves the layer one step.
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" && !first) moveLayer(el.id, "up");
          else if (e.key === "ArrowDown" && !last) moveLayer(el.id, "down");
          else return;
          e.preventDefault();
        }}
      >
        <GripVertical className="size-4" />
      </button>
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
        onClick={() => select(el.id)}
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-canvas text-fg-secondary">
          {el.type === "logo" ? <ImageIcon className="size-4" /> : <Type className="size-4" />}
        </span>
        <span className="min-w-0">
          <span
            className={cn(
              "type-label-m block truncate",
              el.hidden && "text-fg-tertiary line-through",
            )}
          >
            {name}
          </span>
          <span className="type-body-s block text-fg-tertiary">{regionLabel}</span>
        </span>
      </button>
      <div className="flex items-center opacity-70 group-hover:opacity-100">
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={el.hidden ? L.show : L.hide}
          onClick={() => updateElement(el.id, { hidden: !el.hidden })}
        >
          {el.hidden ? <EyeOff /> : <Eye />}
        </Button>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={el.locked ? L.unlock : L.lock}
          onClick={() => updateElement(el.id, { locked: !el.locked })}
        >
          {el.locked ? <Lock /> : <Unlock />}
        </Button>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={t.editor.inspector.duplicate}
          onClick={() => duplicateElement(el.id)}
        >
          <Copy />
        </Button>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={t.editor.inspector.remove}
          onClick={() => removeElement(el.id)}
        >
          <Trash2 />
        </Button>
      </div>
    </Reorder.Item>
  );
}
