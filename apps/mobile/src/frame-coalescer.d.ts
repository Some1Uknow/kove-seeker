export type FrameCoalescer<T> = {
  enqueue(value: T): void
  cancel(): void
}

export function createFrameCoalescer<T>(
  scheduleFrame: (callback: () => void) => number,
  cancelFrame: (id: number) => void,
  onFrame: (value: T) => void,
): FrameCoalescer<T>

export function createChartScrubController<T>(
  scheduleFrame: (callback: () => void) => number,
  cancelFrame: (id: number) => void,
  onPointerMove: (value: T) => void,
  onReadoutFrame: (value: T) => void,
): FrameCoalescer<T>
