"use client";

import type { ResearchProtocolConfig, ResearchTaskKey } from "@/lib/research-types";
import type { CptPlan, ResearchPlan, SstPlan, VsPlan } from "@/lib/research-plan";
import CptRunner from "./CptRunner";
import VsRunner from "./VsRunner";
import SstRunner from "./SstRunner";

export default function ResearchRunner({
  runId,
  taskKey,
  config,
  plan,
  nextHref,
}: {
  runId: string;
  taskKey: ResearchTaskKey;
  config: ResearchProtocolConfig;
  plan: ResearchPlan;
  nextHref: string;
}) {
  if (taskKey === "cpt") {
    return <CptRunner runId={runId} config={config.tasks.cpt} plan={plan as CptPlan} nextHref={nextHref} />;
  }
  if (taskKey === "vs") {
    return <VsRunner runId={runId} config={config.tasks.vs} plan={plan as VsPlan} nextHref={nextHref} />;
  }
  return <SstRunner runId={runId} config={config.tasks.sst} plan={plan as SstPlan} nextHref={nextHref} />;
}
