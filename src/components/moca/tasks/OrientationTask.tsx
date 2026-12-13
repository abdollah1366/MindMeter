"use client";

import type { MocaDomainTaskProps } from "./task-types";
import VerbalDomainTask from "./VerbalDomainTask";

/** H. جهت‌یابی — پرسش‌های زمانی/مکانی (نمایشی). */
export default function OrientationTask(props: MocaDomainTaskProps) {
  return <VerbalDomainTask {...props} />;
}
