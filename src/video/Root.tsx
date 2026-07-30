import { Composition, registerRoot } from "remotion"

import { KoveDemo60 } from "./KoveDemo60"
import { KoveInvestorDemo60 } from "./KoveInvestorDemo60"
import { KoveProductDemo45 } from "./KoveProductDemo45"

export function RemotionRoot() {
  return (
    <>
      <Composition
        id="KoveDemo60"
        component={KoveDemo60}
        durationInFrames={1800}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="KoveInvestorDemo60"
        component={KoveInvestorDemo60}
        durationInFrames={1800}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="KoveProductDemo45"
        component={KoveProductDemo45}
        durationInFrames={1650}
        fps={30}
        width={1920}
        height={1080}
      />
    </>
  )
}

registerRoot(RemotionRoot)
