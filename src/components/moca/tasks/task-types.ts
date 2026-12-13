import type { MocaDrawingCapture } from "@/lib/moca/drawing";
import type { MocaVerbalResponseRecord } from "@/lib/moca/verbal-tasks";
import type { MocaPointConnectionResult } from "../MocaPointConnection";
import type { MocaTechnicalFlag } from "@/lib/moca/failures";
import type { MocaStimulusAsset } from "@/lib/moca/assets";

export type MocaDomainTaskResult = {
  answered: boolean;
  drawing?: MocaDrawingCapture;
  pointOrder?: number[];
  pointConnection?: MocaPointConnectionResult;
  verbalRecords?: MocaVerbalResponseRecord[];
};

export type MocaDomainTaskProps = {
  itemKey: string;
  asset: MocaStimulusAsset;
  sessionId?: string | null;
  onComplete: (result: MocaDomainTaskResult) => void;
  onTechnicalFailure?: (flag: MocaTechnicalFlag) => void;
};
