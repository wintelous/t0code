import { rawAsset } from "../rawAsset.ts";

export type LoopbackAuthorizationStage = "dev" | "nightly" | "latest";

declare const __T0CODE_BUILD_CHANNEL__: "nightly" | "latest" | undefined;

function resolveLoopbackAuthorizationStage(): LoopbackAuthorizationStage {
  return typeof __T0CODE_BUILD_CHANNEL__ === "undefined" ? "dev" : __T0CODE_BUILD_CHANNEL__;
}

const template = rawAsset("cloud/cliAuth.raw.html");

const stageBrands = {
  dev: "T0 Code (Dev)",
  nightly: "T0 Code (Nightly)",
  latest: "T0 Code",
} as const satisfies Record<LoopbackAuthorizationStage, string>;

export function renderLoopbackAuthorizationCompleteHtml(
  stage: LoopbackAuthorizationStage = resolveLoopbackAuthorizationStage(),
): string {
  const stageBrand = stageBrands[stage];

  return template.replaceAll("__stage__", stage).replace("__brand__", stageBrand);
}
