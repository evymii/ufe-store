import type { OrderItemDto } from "@ums/shared";
import type { CartLine } from "./cart-store";

/**
 * One design ordered in several sizes travels as several lines (one per size). These helpers put
 * them back together for display: the cart by the `groupId` the editor gave them, orders by the
 * stored design itself (identical documents = the same print job).
 */

export interface LineGroup<T> {
  key: string;
  /** True when the lines share a customer design. */
  designed: boolean;
  lines: { line: T; index: number }[];
}

export function groupCartLines(lines: readonly CartLine[]): LineGroup<CartLine>[] {
  const groups: LineGroup<CartLine>[] = [];
  const byKey = new Map<string, LineGroup<CartLine>>();
  lines.forEach((line, index) => {
    const key = line.design ? (line.groupId ?? line.id) : line.id;
    let g = byKey.get(key);
    if (!g) {
      g = { key, designed: !!line.design, lines: [] };
      byKey.set(key, g);
      groups.push(g);
    }
    g.lines.push({ line, index });
  });
  return groups;
}

export function groupOrderItems(items: readonly OrderItemDto[]): LineGroup<OrderItemDto>[] {
  const groups: LineGroup<OrderItemDto>[] = [];
  const byKey = new Map<string, LineGroup<OrderItemDto>>();
  items.forEach((line, index) => {
    const key = line.designDocument
      ? `${line.productId}:${JSON.stringify({ ...line.designDocument, updatedAt: null, createdAt: null })}`
      : line.id;
    let g = byKey.get(key);
    if (!g) {
      g = { key, designed: !!line.designDocument, lines: [] };
      byKey.set(key, g);
      groups.push(g);
    }
    g.lines.push({ line, index });
  });
  return groups;
}
