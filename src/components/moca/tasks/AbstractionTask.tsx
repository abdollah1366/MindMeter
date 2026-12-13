"use client";

import type { MocaDomainTaskProps } from "./task-types";
import VerbalDomainTask from "./VerbalDomainTask";

/** F. انتزاع — شباهت‌ها (نمایشی). */
export default function AbstractionTask(props: MocaDomainTaskProps) {
  return <VerbalDomainTask {...props} />;
}
