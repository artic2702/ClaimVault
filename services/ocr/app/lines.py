"""Lines of text on a bill, and the rows they form."""

from dataclasses import dataclass
from math import atan2, cos, sin
from statistics import median


@dataclass(frozen=True)
class Line:
    """A piece of text. y is its middle, all sizes are in pixels."""

    text: str
    score: float
    """How sure the reader was, from 0 to 1."""
    left: float
    right: float
    y: float
    height: float


def make_lines(texts, scores, polygons) -> list[Line]:
    """Straightens a bill that was photographed at a small angle.

    Each polygon has four corners: top left, top right, bottom right and
    bottom left. The angle most of the text has is the angle of the photo.
    """
    corners = [[(float(x), float(y)) for x, y in polygon] for polygon in polygons]
    angles = [
        atan2(c[1][1] - c[0][1], c[1][0] - c[0][0])
        for c in corners
        # Short pieces such as "1" have no clear angle.
        if c[1][0] - c[0][0] > 3 * abs(c[3][1] - c[0][1])
    ]
    angle = -median(angles) if angles else 0.0

    lines = []
    for text, score, points in zip(texts, scores, corners, strict=True):
        turned = [
            (x * cos(angle) - y * sin(angle), x * sin(angle) + y * cos(angle))
            for x, y in points
        ]
        xs = [x for x, _ in turned]
        ys = [y for _, y in turned]
        if text.strip():
            lines.append(
                Line(
                    text=" ".join(text.split()),
                    score=float(score),
                    left=min(xs),
                    right=max(xs),
                    y=sum(ys) / 4,
                    height=(ys[3] - ys[0] + ys[2] - ys[1]) / 2,
                )
            )
    return lines


def make_rows(lines: list[Line]) -> list[list[Line]]:
    """Groups lines that are next to each other, from top to bottom."""
    rows: list[list[Line]] = []
    for line in sorted(lines, key=lambda line: line.y):
        if rows:
            # Compared with the nearest one, as a creased bill is not straight.
            nearest = min(rows[-1], key=lambda other: abs(other.left - line.left))
            if abs(nearest.y - line.y) < 0.6 * min(nearest.height, line.height):
                rows[-1].append(line)
                continue
        rows.append([line])
    return [sorted(row, key=lambda line: line.left) for row in rows]
