export type FrameCoalescer<T> = {
  enqueue(value: T): void
  cancel(): void
}

export function createFrameCoalescer<T>(
  scheduleFrame: (callback: () => void) => number,
  cancelFrame: (id: number) => void,
  onFrame: (value: T) => void,
): FrameCoalescer<T>
