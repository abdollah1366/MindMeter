"use client";

import MocaDrawingCanvas from "../MocaDrawingCanvas";
import MocaPointConnection from "../MocaPointConnection";
import MocaStimulusRenderer from "../MocaStimulusRenderer";
import MocaStimulusImage from "../MocaStimulusImage";
import MocaTrailMaking from "../MocaTrailMaking";
import type { MocaDomainTaskProps } from "./task-types";

/**
 * A. دیداری‌ـ‌فضایی / اجرایی (نمایشی).
 * در حالت نمایشی اصلاح نقاشی طبق پروتکل مجاز نیست (بدون پاک‌کن/برگشت/پاک‌همه)
 * تا رفتار پروتکل‌محور از همین ابتدا در رابط دیده شود؛ تمرین در صفحه‌ی تمرین مجاز است.
 */
export default function VisuospatialTask({ asset, itemKey, sessionId, onComplete }: MocaDomainTaskProps) {
  if (itemKey === "trail-making-b" && sessionId) {
    return (
      <MocaTrailMaking
        onComplete={(trail) =>
          onComplete({
            answered: true,
            trail,
            stimulus: { assetIds: ["moca.trail.fa-7.1"], presentationMode: "interactive-svg", stimulusVersion: trail.geometryVersion },
          })
        }
      />
    );
  }
  if (asset.kind === "drawing") {
    const isCubeCopy = itemKey === "cube-copy";
    return (
      <div className="space-y-4">
        {isCubeCopy && sessionId && (
          <div className="mx-auto max-w-md rounded-2xl bg-white p-2">
            <MocaStimulusImage token="cube1" sessionId={sessionId} />
          </div>
        )}
        <MocaDrawingCanvas
          instruction={asset.textFa}
          allowErase={false}
          allowUndo={false}
          allowClear={false}
          onCapture={(drawing) =>
            onComplete({
              answered: true,
              drawing,
              ...(isCubeCopy
                ? { stimulus: { assetIds: ["moca.visuospatial.cube.supplied.v1"], presentationMode: "reference-above-canvas", stimulusVersion: "v1" } }
                : {}),
            })
          }
        />
      </div>
    );
  }
  if (asset.kind === "point-connection") {
    return (
      <MocaPointConnection
        points={asset.points ?? []}
        onComplete={(result) => onComplete({ answered: true, pointOrder: result.order, pointConnection: result })}
      />
    );
  }
  return (
    <div className="space-y-3">
      <MocaStimulusRenderer asset={asset} />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onComplete({ answered: true })} className="min-h-14 flex-1 rounded-2xl bg-brand-600 px-6 text-lg font-bold text-white hover:bg-brand-700">
          پاسخ دادم
        </button>
        <button type="button" onClick={() => onComplete({ answered: false })} className="min-h-14 flex-1 rounded-2xl border border-slate-300 bg-white px-6 text-lg font-bold text-slate-700 hover:bg-slate-50">
          بدون پاسخ ادامه بده
        </button>
      </div>
    </div>
  );
}
