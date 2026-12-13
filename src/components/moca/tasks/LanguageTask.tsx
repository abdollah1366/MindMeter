"use client";

import type { MocaDomainTaskProps } from "./task-types";
import VerbalDomainTask from "./VerbalDomainTask";

/** E. زبان — تکرار جمله و روانی کلامی (نمایشی). */
export default function LanguageTask(props: MocaDomainTaskProps) {
  return <VerbalDomainTask {...props} />;
}
