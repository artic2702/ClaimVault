/** Lines of text on a bill, and the rows they form. */

/** A piece of text. y is its middle, all sizes are in pixels. */
export interface Line {
  text: string;
  /** How sure the reader was, from 0 to 1. */
  score: number;
  left: number;
  right: number;
  y: number;
  height: number;
}

type Point = [x: number, y: number];

export interface FoundText {
  text: string;
  score: number;
  /** The corners: top left, top right, bottom right and bottom left. */
  poly: Point[];
}

function median(numbers: number[]): number {
  const sorted = numbers.toSorted((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Straightens a bill that was photographed at a small angle. The angle that
 * most of the text has is the angle of the photo.
 */
export function makeLines(found: FoundText[]): Line[] {
  const angles = found
    // Short pieces such as "1" have no clear angle.
    .filter(({ poly: [a, b, , d] }) => b[0] - a[0] > 3 * Math.abs(d[1] - a[1]))
    .map(({ poly: [a, b] }) => Math.atan2(b[1] - a[1], b[0] - a[0]));
  const angle = angles.length ? -median(angles) : 0;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];

  return found
    .filter(({ text }) => text.trim())
    .map(({ text, score, poly }) => {
      const xs = poly.map(([x, y]) => x * cos - y * sin);
      const ys = poly.map(([x, y]) => x * sin + y * cos);
      return {
        text: text.trim().replace(/\s+/g, ' '),
        score,
        left: Math.min(...xs),
        right: Math.max(...xs),
        y: (ys[0] + ys[1] + ys[2] + ys[3]) / 4,
        height: (ys[3] - ys[0] + ys[2] - ys[1]) / 2,
      };
    });
}

/** Groups lines that are next to each other, from top to bottom. */
export function makeRows(lines: Line[]): Line[][] {
  const rows: Line[][] = [];
  for (const line of lines.toSorted((a, b) => a.y - b.y)) {
    const row = rows.at(-1);
    // Compared with the nearest one, as a creased bill is not straight.
    const nearest = row?.reduce((best, other) =>
      Math.abs(other.left - line.left) < Math.abs(best.left - line.left)
        ? other
        : best,
    );
    if (
      row &&
      nearest &&
      Math.abs(nearest.y - line.y) < 0.6 * Math.min(nearest.height, line.height)
    ) {
      row.push(line);
    } else {
      rows.push([line]);
    }
  }
  return rows.map((row) => row.toSorted((a, b) => a.left - b.left));
}
