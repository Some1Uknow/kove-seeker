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
