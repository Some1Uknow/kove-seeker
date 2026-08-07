export function createFrameCoalescer(scheduleFrame, cancelFrame, onFrame) {
  let frameId = null
  let latestValue

  function enqueue(value) {
    latestValue = value
    if (frameId !== null) return
    frameId = scheduleFrame(() => {
      frameId = null
      const nextValue = latestValue
      latestValue = undefined
      if (nextValue !== undefined) onFrame(nextValue)
    })
  }

  function cancel() {
    if (frameId !== null) cancelFrame(frameId)
    frameId = null
    latestValue = undefined
  }

  return { enqueue, cancel }
}

export function createChartScrubController(scheduleFrame, cancelFrame, onPointerMove, onReadoutFrame) {
  const readoutCoalescer = createFrameCoalescer(scheduleFrame, cancelFrame, onReadoutFrame)

  function enqueue(value) {
    // The marker is direct manipulation: it must track every native move event
    // without waiting for React reconciliation or the next animation frame.
    onPointerMove(value)
    readoutCoalescer.enqueue(value)
  }

  return { enqueue, cancel: readoutCoalescer.cancel }
}
