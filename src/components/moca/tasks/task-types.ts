import type { MocaDrawingCapture } from "@/lib/moca/drawing";
import type { MocaVerbalResponseRecord } from "@/lib/moca/verbal-tasks";
import type { AuditoryAttentionResult } from "@/lib/moca/attention-audio";
import type { MocaPointConnectionResult } from "../MocaPointConnection";
import type { MocaTechnicalFlag } from "@/lib/moca/failures";
import type { MocaStimulusAsset } from "@/lib/moca/assets";

export type MocaDomainTaskResult = {
  answered: boolean;
  drawing?: MocaDrawingCapture;
  pointOrder?: number[];
  pointConnection?: MocaPointConnectionResult;
  verbalRecords?: MocaVerbalResponseRecord[];
  attentionTrace?: AuditoryAttentionResult;
  /** قلم‌های بعدی فهرست اجرا که این تکلیف گروهی پوشش داده است (مثلاً تلاش‌های ثبت فوری). */
  skipNext?: number;
};

export type MocaDomainTaskProps = {
  itemKey: string;
  asset: MocaStimulusAsset;
  sessionId?: string | null;
  onComplete: (result: MocaDomainTaskResult) => void;
  onTechnicalFailure?: (flag: MocaTechnicalFlag) => void;
};
