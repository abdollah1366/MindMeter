"use client";

import type { MocaDomainKey } from "@/lib/moca/types";
import AbstractionTask from "./AbstractionTask";
import AttentionTask from "./AttentionTask";
import DelayedRecallTask from "./DelayedRecallTask";
import LanguageTask from "./LanguageTask";
import NamingTask from "./NamingTask";
import OrientationTask from "./OrientationTask";
import RegistrationTask from "./RegistrationTask";
import VisuospatialTask from "./VisuospatialTask";
import type { MocaDomainTaskProps } from "./task-types";

/** دیسپچر تکلیف حوزه‌ای: هر حوزه کامپوننت اختصاصی خودش را دارد (§۴ مشخصات). */
export default function MocaDomainTask(props: MocaDomainTaskProps & { domain: MocaDomainKey }) {
  const { domain } = props;
  switch (domain) {
    case "visuospatialExecutive":
      return <VisuospatialTask {...props} />;
    case "naming":
      return <NamingTask {...props} />;
    case "registration":
      return <RegistrationTask {...props} />;
    case "attention":
      return <AttentionTask {...props} />;
    case "language":
      return <LanguageTask {...props} />;
    case "abstraction":
      return <AbstractionTask {...props} />;
    case "delayedRecall":
      return <DelayedRecallTask {...props} />;
    case "orientation":
      return <OrientationTask {...props} />;
  }
}
