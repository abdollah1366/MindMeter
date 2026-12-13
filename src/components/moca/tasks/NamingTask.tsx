"use client";

import type { MocaDomainTaskProps } from "./task-types";
import VerbalDomainTask from "./VerbalDomainTask";

/** B. نام‌گذاری — پاسخ کلامی هر قلم (نمایشی). */
export default function NamingTask(props: MocaDomainTaskProps) {
  return <VerbalDomainTask {...props} />;
}
