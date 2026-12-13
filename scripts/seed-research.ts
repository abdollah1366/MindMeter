/**
 * داده‌ی نمایشی پژوهش: `npm run seed:research`
 * با `--with-runs` چند اجرای تکمیل‌شده‌ی مصنوعی هم ساخته می‌شود تا پنل و CSV قابل بررسی باشند.
 * این اسکریپت هیچ داده‌ی بیمار واقعی وارد نمی‌کند و فقط برای محیط توسعه است.
 */
import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";
import { PrismaClient } from "@prisma/client";

import {
  DEFAULT_RESEARCH_PROTOCOL,
  RESEARCH_SCORING_VERSION,
  normalizeProtocolConfig,
} from "../src/lib/research-types";
import { generateResearchPlan, type CptPlan, type SstPlan, type VsPlan } from "../src/lib/research-plan";
import { scoreResearchRun, type ResearchRawEvent } from "../src/lib/research-scoring";

const db = new PrismaClient();
const scrypt = promisify(scryptCallback) as (password: string, salt: string, keylen: number) => Promise<Buffer>;

const DEMO_PASSWORD = "ResearchDemo123!";
const withRuns = process.argv.includes("--with-runs");

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = await scrypt(password, salt, 64);
  return `${salt}:${derived.toString("hex")}`;
}

async function ensureUser(username: string, role: string, firstName: string, lastName: string) {
  const existing = await db.user.findUnique({ where: { username } });
  if (existing) return existing;
  return db.user.create({
    data: {
      username,
      role,
      firstName,
      lastName,
      passwordHash: await hashPassword(DEMO_PASSWORD),
    },
  });
}

function utcDaysAgo(days: number) {
  return new Date(Date.now() - days * 86400_000);
}

const config = normalizeProtocolConfig(DEFAULT_RESEARCH_PROTOCOL);

type Synthetic = { events: ResearchRawEvent[]; plan: CptPlan | VsPlan | SstPlan };

function cptSynthetic(taskKey: "cpt", seed: string): Synthetic {
  const plan = generateResearchPlan(taskKey, config, seed) as CptPlan;
  const events: ResearchRawEvent[] = [];
  const push = (trial: CptPlan["practice"][number], respond: boolean, sequence: number) => {
    events.push({
      kind: "TRIAL",
      practice: trial.practice,
      blockIndex: trial.blockIndex,
      sequence,
      stimulus: trial.shape,
      isTarget: trial.isTarget,
      position: null,
      round: null,
      response: respond ? "space" : "",
      outcome: trial.isTarget ? (respond ? "hit" : "miss") : respond ? "false_alarm" : "correct_rejection",
      onsetMs: sequence * 1250,
      rtMs: respond ? 380 + ((sequence * 7) % 180) : null,
      flags: [],
      extra: { earlyResponsePolicy: config.tasks.cpt.earlyResponsePolicy },
    });
  };
  plan.practice.forEach((trial, index) => push(trial, trial.isTarget ? index % 4 !== 0 : index % 3 === 0, index + 1));
  const formal = plan.blocks.flatMap((block) => block.trials);
  formal.forEach((trial, index) => {
    const hit = trial.isTarget && trial.sequence % 5 !== 0;
    const falseAlarm = !trial.isTarget && trial.sequence % 10 === 0;
    push(trial, hit || falseAlarm, 100 + index);
  });
  return { events, plan };
}

function vsSynthetic(taskKey: "vs", seed: string): Synthetic {
  const plan = generateResearchPlan(taskKey, config, seed) as VsPlan;
  const events: ResearchRawEvent[] = [];
  let sequence = 1;
  for (const block of plan.blocks) {
    let previousTarget: number | null = null;
    for (const round of block.rounds) {
      if (previousTarget != null && (round.round + block.index) % 3 === 0) {
        events.push({
          kind: "SELECTION",
          practice: false,
          blockIndex: block.index,
          sequence: sequence++,
          stimulus: `level-${block.level}`,
          isTarget: false,
          position: previousTarget,
          round: round.round,
          response: String(previousTarget),
          outcome: "empty",
          onsetMs: sequence * 900,
          rtMs: 600,
          flags: ["between-search"],
          extra: { level: block.level, betweenSearchError: true, withinSearchError: false, input: "mouse" },
        });
      }
      events.push({
        kind: "SELECTION",
        practice: false,
        blockIndex: block.index,
        sequence: sequence++,
        stimulus: `level-${block.level}`,
        isTarget: true,
        position: round.targetPosition,
        round: round.round,
        response: String(round.targetPosition),
        outcome: "found",
        onsetMs: sequence * 900,
        rtMs: 700,
        flags: [],
        extra: { level: block.level, betweenSearchError: false, withinSearchError: false, input: "mouse" },
      });
      previousTarget = round.targetPosition;
    }
  }
  return { events, plan };
}

function sstSynthetic(taskKey: "sst", seed: string): Synthetic {
  const plan = generateResearchPlan(taskKey, config, seed) as SstPlan;
  const events: ResearchRawEvent[] = [];
  let sequence = 1;
  for (const trial of plan.blocks.flatMap((block) => block.trials)) {
    const isStop = trial.isStop;
    const omission = !isStop && trial.sequence % 25 === 0;
    const directionError = !isStop && !omission && trial.sequence % 20 === 0;
    const stopFailure = isStop && trial.sequence % 5 === 0;
    const responded = isStop ? stopFailure : !omission;
    const response = responded ? (directionError ? (trial.direction === "left" ? "right" : "left") : trial.direction) : "";
    events.push({
      kind: "TRIAL",
      practice: false,
      blockIndex: trial.blockIndex,
      sequence: sequence++,
      stimulus: trial.direction,
      isTarget: false,
      position: null,
      round: null,
      response,
      outcome: isStop ? (stopFailure ? "stop_failure" : "stop_success") : omission ? "omission" : directionError ? "incorrect" : "correct",
      onsetMs: sequence * 1400,
      rtMs: responded ? (isStop ? 330 : 450 + ((sequence * 11) % 160)) : null,
      flags: [],
      extra: {
        isStop,
        direction: trial.direction,
        directionCorrect: !isStop && responded && !directionError,
        stopResponded: stopFailure,
        stopPlannedSsdMs: isStop ? 200 : null,
        stopMeasuredSsdMs: isStop ? 200 : null,
        stopSignalOnsetMs: isStop ? 200 : null,
        input: "keyboard",
      },
    });
  }
  return { events, plan };
}

async function writeRun(options: {
  studyId: string;
  participantId: string;
  sessionId: string;
  assignmentId: string;
  protocolId: string;
  taskKey: "cpt" | "vs" | "sst";
  seed: string;
  startedAt: Date;
  selected: boolean;
}) {
  const existing = await db.researchRun.findFirst({
    where: { assignmentId: options.assignmentId, status: "COMPLETED" },
    select: { id: true },
  });
  if (existing) return existing.id;

  const synthetic =
    options.taskKey === "cpt"
      ? cptSynthetic("cpt", options.seed)
      : options.taskKey === "vs"
        ? vsSynthetic("vs", options.seed)
        : sstSynthetic("sst", options.seed);
  const score = scoreResearchRun(options.taskKey, synthetic.events, config, synthetic.plan);
  const completedAt = new Date(options.startedAt.getTime() + 20 * 60_000);
  const run = await db.researchRun.create({
    data: {
      studyId: options.studyId,
      participantId: options.participantId,
      sessionId: options.sessionId,
      assignmentId: options.assignmentId,
      taskKey: options.taskKey,
      protocolVersionId: options.protocolId,
      protocolSnapshot: JSON.stringify(config),
      scoringVersion: RESEARCH_SCORING_VERSION,
      seed: options.seed,
      planJson: JSON.stringify(synthetic.plan),
      status: "COMPLETED",
      qualityStatus: score.qualityStatus,
      qualityReason: score.qualityReason,
      scoreMain: score.scoreMain,
      validEvents: score.validEvents,
      metricsJson: JSON.stringify(score.metrics),
      deviceType: "desktop",
      inputType: "keyboard",
      selectedForAnalysis: options.selected,
      startedAt: options.startedAt,
      completedAt,
    },
  });
  const rows = synthetic.events.map((event, index) => ({
    runId: run.id,
    clientEventId: `syn-${run.id}-${index}`,
    kind: event.kind,
    practice: event.practice,
    blockIndex: event.blockIndex,
    sequence: event.sequence,
    stimulus: event.stimulus,
    isTarget: event.isTarget,
    position: event.position,
    round: event.round,
    response: event.response,
    outcome: event.outcome,
    onsetMs: event.onsetMs,
    rtMs: event.rtMs,
    flags: JSON.stringify(event.flags),
    extra: JSON.stringify(event.extra),
  }));
  for (let index = 0; index < rows.length; index += 200) {
    await db.researchEvent.createMany({ data: rows.slice(index, index + 200) });
  }
  await db.researchAssignment.update({
    where: { id: options.assignmentId },
    data: { status: "COMPLETED", completedAt },
  });
  return run.id;
}

async function main() {
  const pi = await ensureUser("research_pi", "PSYCHOLOGIST", "مدیر", "پژوهش");
  const researcher = await ensureUser("research_ra", "PSYCHOLOGIST", "همکار", "پژوهش");
  const blind = await ensureUser("research_blind", "PSYCHOLOGIST", "ارزیاب", "کور");
  const participantUsers = [];
  for (let index = 1; index <= 4; index++) {
    participantUsers.push(await ensureUser(`research_p${index}`, "PATIENT", `شرکت‌کننده`, `${index}`));
  }

  const study = await db.researchStudy.upsert({
    where: { code: "DEMO-COG" },
    update: {},
    create: {
      code: "DEMO-COG",
      title: "مطالعه‌ی نمایشی ارزیابی شناختی",
      description: "داده‌ی نمایشی برای بررسی جریان پژوهش؛ فاقد داده‌ی واقعی.",
      status: "ACTIVE",
      collectionEnabled: true,
      blindMode: true,
      participantScoreVisible: false,
    },
  });

  for (const [user, role, canViewGroup] of [
    [pi, "PI", true],
    [researcher, "RESEARCHER", true],
    [blind, "BLIND_ASSESSOR", false],
  ] as const) {
    await db.researchMember.upsert({
      where: { studyId_userId: { studyId: study.id, userId: user.id } },
      update: { role, canViewGroup },
      create: { studyId: study.id, userId: user.id, role, canViewGroup },
    });
  }

  let protocols = await db.researchProtocolVersion.findMany({ where: { studyId: study.id }, orderBy: { version: "asc" } });
  if (!protocols.length) {
    await db.researchProtocolVersion.create({
      data: {
        studyId: study.id,
        version: 1,
        status: "ARCHIVED",
        configJson: JSON.stringify(config),
        scoringVersion: RESEARCH_SCORING_VERSION,
      },
    });
    protocols = [
      await db.researchProtocolVersion.create({
        data: {
          studyId: study.id,
          version: 2,
          status: "ACTIVE",
          configJson: JSON.stringify(config),
          scoringVersion: RESEARCH_SCORING_VERSION,
          activatedAt: new Date(),
        },
      }),
    ];
  }
  const active = protocols.find((protocol) => protocol.status === "ACTIVE") ?? protocols[protocols.length - 1];

  const groups = ["A", "B"];
  const participants = [];
  for (let index = 0; index < participantUsers.length; index++) {
    const user = participantUsers[index];
    const researchCode = `P-${String(index + 1).padStart(2, "0")}`;
    const participant = await db.researchParticipant.upsert({
      where: { studyId_userId: { studyId: study.id, userId: user.id } },
      update: {},
      create: {
        studyId: study.id,
        userId: user.id,
        researchCode,
        groupCode: groups[index % groups.length],
        lastInterventionAt: index < 2 ? utcDaysAgo(30) : null,
      },
    });
    participants.push(participant);
  }

  let runCount = 0;
  for (let index = 0; index < participants.length; index++) {
    const participant = participants[index];
    for (const label of ["PRE", "POST"] as const) {
      const sequence = 1;
      const session = await db.researchSession.upsert({
        where: { participantId_label_sequence: { participantId: participant.id, label, sequence } },
        update: {},
        create: {
          studyId: study.id,
          participantId: participant.id,
          label,
          sequence,
          status: "SCHEDULED",
          scheduledAt: label === "PRE" ? utcDaysAgo(31) : utcDaysAgo(1),
          ...(label === "POST" && participant.lastInterventionAt ? { interventionGapDays: 30 } : {}),
        },
      });
      for (const [order, taskKey] of config.taskOrder.entries()) {
        const assignment = await db.researchAssignment.upsert({
          where: { sessionId_taskKey: { sessionId: session.id, taskKey } },
          update: {},
          create: {
            studyId: study.id,
            participantId: participant.id,
            sessionId: session.id,
            kind: "ASSESSMENT",
            taskKey,
            order,
          },
        });
        if (!withRuns) continue;
        // پیش‌آزمون برای همه و پس‌آزمون فقط برای دو نفر اول تا مقایسه‌ی ناقص هم دیده شود.
        if (label === "POST" && index >= 2) continue;
        runCount++;
        await writeRun({
          studyId: study.id,
          participantId: participant.id,
          sessionId: session.id,
          assignmentId: assignment.id,
          protocolId: active.id,
          taskKey,
          seed: randomBytes(8).toString("hex"),
          startedAt: label === "PRE" ? utcDaysAgo(31) : utcDaysAgo(1),
          selected: true,
        });
      }
      if (withRuns && label === "POST" && index < 2) {
        await db.researchSession.update({
          where: { id: session.id },
          data: { status: "COMPLETED", startedAt: utcDaysAgo(1), completedAt: new Date(), interventionGapDays: 30 },
        });
      }
    }

    // برنامه‌ی تمرین شناختی: ۱۲ جلسه برای هر شرکت‌کننده (بین PRE و POST)
    for (let sessionNo = 1; sessionNo <= 12; sessionNo++) {
      let training = await db.researchAssignment.findFirst({
        where: { participantId: participant.id, kind: "TRAINING", programCode: "REHAB12", sessionNo },
      });
      if (!training) {
        training = await db.researchAssignment.create({
          data: {
            studyId: study.id,
            participantId: participant.id,
            kind: "TRAINING",
            taskKey: "REHAB12",
            programCode: "REHAB12",
            sessionNo,
            order: sessionNo,
            status: "ASSIGNED",
          },
        });
      }
      // برای دو شرکت‌کننده‌ی اول، چهار جلسه‌ی نخست تکمیل‌شده‌ی مصنوعی ثبت می‌شود.
      if (withRuns && index < 2 && sessionNo <= 4 && training.status !== "COMPLETED") {
        const metrics = {
          "attention-sustained": { trials: 36, correct: 30 + sessionNo, accuracy: (30 + sessionNo) / 36, meanRtMs: 520, levelReached: 1 },
          "attention-selective": { trials: 24, correct: 19 + sessionNo, accuracy: (19 + sessionNo) / 24, meanRtMs: 640, levelReached: 1 },
          "wm-nback": { trials: 20, correct: 15 + sessionNo, accuracy: (15 + sessionNo) / 20, meanRtMs: null, levelReached: 1 },
          "wm-digit-span": { trials: 8, correct: 4 + sessionNo, accuracy: (4 + sessionNo) / 8, meanRtMs: null, levelReached: 4 },
          "inhibition-gonogo": { trials: 40, correct: 34 + sessionNo, accuracy: (34 + sessionNo) / 40, meanRtMs: 410, levelReached: 1 },
          "flexibility-switch": { trials: 48, correct: 36 + sessionNo, accuracy: (36 + sessionNo) / 48, meanRtMs: 780, levelReached: 1 },
          durationMs: 1500000,
        };
        const score = Math.round(Object.values(metrics).filter((v) => typeof v === "object").reduce((sum, v) => sum + (v as { accuracy: number }).accuracy, 0) / 6 * 10000) / 100;
        await db.researchAssignment.update({
          where: { id: training.id },
          data: {
            status: "COMPLETED",
            scoreMain: score,
            metricsJson: JSON.stringify(metrics),
            startedAt: utcDaysAgo(28 - sessionNo * 2),
            completedAt: new Date(Date.now() - (28 - sessionNo * 2) * 86400_000),
          },
        });
      }
    }
  }

  console.log("✅ داده‌ی نمایشی پژوهش آماده شد.");
  console.log(`   مطالعه: ${study.code} (${study.id})`);
  console.log(`   اعضا: research_pi (PI), research_ra (RESEARCHER), research_blind (BLIND_ASSESSOR)`);
  console.log(`   شرکت‌کنندگان: research_p1..research_p4 با کدهای P-01..P-04`);
  console.log(`   رمز همه‌ی حساب‌های نمایشی: ${DEMO_PASSWORD}`);
  console.log(`   اجراهای مصنوعی: ${withRuns ? runCount : "ساخته نشد (با --with-runs اجرا کنید)"}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
