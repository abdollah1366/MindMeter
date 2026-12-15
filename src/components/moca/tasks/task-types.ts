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
  /** فراداده محرک آزمایشی نمایش‌داده‌شده (فاز ۱۰) — بدون پاسخ درست. */
  stimulus?: { assetIds: string[]; presentationMode: string; stimulusVersion: string };
  /** نتیجه تعاملی Trail Making (فاز ۱۲) — هندسه نسخه‌دار از فرم مرجع. */
  trail?: import("../MocaTrailMaking").TrailMakingResult;
  /** قلم‌های بعدی فهرست اجرا که این تکلیف گروهی پوشش داده است (مثلاً تلاش‌های ثبت فوری). */
  skipNext?: number;
};

export type MocaDomainTaskProps = {
  itemKey: string;
  asset: MocaStimulusAsset;
  sessionId?: string | null;
  /** حالت ارائه محرک نام‌گذاری آزمایشی: row (مرجع) | sequential (پژوهشی) */
  presentationMode?: "row" | "sequential";
  onComplete: (result: MocaDomainTaskResult) => void;
  onTechnicalFailure?: (flag: MocaTechnicalFlag) => void;
};
