import {
  DEFAULT_ENGINE,
  DEFAULT_HAF_TABLE,
  DEFAULT_WEIGHTS,
  hafForRegency,
  type ClassLite,
  type DistanceLite,
  type EngineOptions,
  type GeneratedSlot,
  type GenerationResult,
  type LessonPlanLite,
  type PeriodLite,
  type RoomLite,
  type SchedulerInput,
  type SubjectLite,
  type TeacherLite,
  type UnplacedLesson,
  type Weights,
} from "./types";

/* ------------------------------------------------------------------ */
/* utilidades                                                          */
/* ------------------------------------------------------------------ */

function seededRandom(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((v) => parseInt(v, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

/** penalidade por aula não alocada — domina qualquer custo flexível */
const UNPLACED_PENALTY = 150;

type Slot = GeneratedSlot & { shiftId: number | null };

/* ------------------------------------------------------------------ */
/* contexto imutável da geração                                        */
/* ------------------------------------------------------------------ */

type Ctx = {
  input: SchedulerInput;
  weights: Weights;
  classPeriods: Map<number, PeriodLite[]>;
  classShift: Map<number, number>;
  classById: Map<number, ClassLite>;
  subjectById: Map<number, SubjectLite>;
  teacherById: Map<number, TeacherLite>;
  siteOfClass: Map<number, number | null>;
  defaultRoom: Map<number, RoomLite | undefined>;
  available: Map<number, Set<string>>;
  hasAvailability: Set<number>;
  travel: Map<string, number>;
  periodMinutes: Map<number, number>;
  periodById: Map<number, PeriodLite>;
  rng: () => number;
  lockedPlans: Set<number>;
  allPeriods: PeriodLite[];
  periodsByShift: Map<number, PeriodLite[]>;
  hafTable: { regency: number; haf: number }[];
};

function buildCtx(input: SchedulerInput, weights: Weights, seed: number): Ctx {
  const periodsByShift = new Map<number, PeriodLite[]>();
  for (const p of input.periods) {
    const list = periodsByShift.get(p.shiftId) ?? [];
    list.push(p);
    periodsByShift.set(p.shiftId, list);
  }
  for (const list of periodsByShift.values()) {
    list.sort((a, b) => a.periodIndex - b.periodIndex);
  }

  const classPeriods = new Map<number, PeriodLite[]>();
  const classShift = new Map<number, number>();
  const siteOfClass = new Map<number, number | null>();
  const defaultRoom = new Map<number, RoomLite | undefined>();

  for (const c of input.classes) {
    const shiftId = c.shiftId ?? -1;
    classShift.set(c.id, shiftId);
    siteOfClass.set(c.id, c.siteId ?? null);
    classPeriods.set(c.id, (periodsByShift.get(shiftId) ?? []).filter((p) => !p.isBreak));

    const fixed = input.rooms.find((r) => r.id === c.defaultRoomId);
    if (fixed) {
      defaultRoom.set(c.id, fixed);
      continue;
    }
    const sameSite = input.rooms.filter(
      (r) =>
        r.roomType === "sala_aula" &&
        (!c.siteId || !r.siteId || r.siteId === c.siteId) &&
        r.capacity >= c.size,
    );
    const fallback = input.rooms.filter((r) => r.roomType === "sala_aula" && r.capacity >= c.size);
    defaultRoom.set(c.id, sameSite[0] ?? fallback[0] ?? input.rooms[0]);
  }

  // apenas indisponibilidades explícitas bloqueiam horários;
  // professor sem marcação é considerado disponível em todos os períodos
  const available = new Map<number, Set<string>>();
  const hasAvailability = new Set<number>();
  for (const a of input.availability) {
    hasAvailability.add(a.teacherId);
    if (a.available) continue;
    const set = available.get(a.teacherId) ?? new Set<string>();
    set.add(`${a.weekday}|${a.periodId}`);
    available.set(a.teacherId, set);
  }

  const travel = new Map<string, number>();
  for (const d of input.distances) {
    travel.set(`${d.from}|${d.to}`, d.minutes);
    if (!travel.has(`${d.to}|${d.from}`)) travel.set(`${d.to}|${d.from}`, d.minutes);
  }

  const periodMinutes = new Map<number, number>();
  const periodById = new Map<number, PeriodLite>();
  for (const p of input.periods) {
    periodById.set(p.id, p);
    periodMinutes.set(p.id, Math.max(30, toMinutes(p.endTime) - toMinutes(p.startTime)));
  }

  return {
    input,
    weights,
    classPeriods,
    classShift,
    classById: new Map(input.classes.map((c) => [c.id, c])),
    subjectById: new Map(input.subjects.map((s) => [s.id, s])),
    teacherById: new Map(input.teachers.map((t) => [t.id, t])),
    siteOfClass,
    defaultRoom,
    available,
    hasAvailability,
    travel,
    periodMinutes,
    periodById,
    rng: seededRandom(seed),
    lockedPlans: new Set((input.lessonPlans as (LessonPlanLite & { locked?: boolean })[]).filter((p) => p.locked).map((p) => p.id)),
    allPeriods: input.periods.filter((p) => !p.isBreak),
    periodsByShift,
    hafTable: (input as SchedulerInput & { hafTable?: { regency: number; haf: number }[] }).hafTable ?? DEFAULT_HAF_TABLE,
  };
}

function travelMinutes(ctx: Ctx, from: number | null, to: number | null): number {
  if (!from || !to || from === to) return 0;
  return ctx.travel.get(`${from}|${to}`) ?? 0;
}

/** quantidade de períodos letivos (sem recreio) entre dois índices */
function gapBetween(periods: PeriodLite[], a: number, b: number): number {
  const [lo, hi] = a < b ? [a, b] : [b, a];
  let gap = 0;
  for (const p of periods) {
    if (p.periodIndex > lo && p.periodIndex < hi && !p.isBreak) gap++;
  }
  return gap;
}

/* ------------------------------------------------------------------ */
/* estado da solução                                                   */
/* ------------------------------------------------------------------ */

class State {
  slots: Slot[] = [];
  classDay = new Map<number, Map<number, Map<number, Slot>>>();
  teacherDay = new Map<number, Map<number, Slot[]>>();
  teacherBusy = new Set<string>();
  roomBusy = new Set<string>();
  teacherWeek = new Map<number, number>();

  constructor(private ctx: Ctx) {}

  classSlots(classId: number | null, weekday: number, extra?: Slot): Slot[] {
    if (classId == null) return extra ? [extra] : [];
    const day = this.classDay.get(classId)?.get(weekday);
    const base = day ? [...day.values()] : [];
    return extra ? [...base, extra] : base;
  }

  teacherSlots(teacherId: number, weekday: number, extra?: Slot): Slot[] {
    const base = this.teacherDay.get(teacherId)?.get(weekday) ?? [];
    return extra ? [...base, extra] : base;
  }

  subjectCount(classId: number | null, weekday: number, subjectId: number | null, extra?: Slot): number {
    if (classId == null || subjectId == null) return 0;
    const day = this.classDay.get(classId)?.get(weekday);
    let n = day ? [...day.values()].filter((s) => s.subjectId === subjectId).length : 0;
    if (extra && extra.subjectId === subjectId) n++;
    return n;
  }

  planCount(lessonPlanId: number | null, weekday: number, extra?: Slot): number {
    if (lessonPlanId == null) return 0;
    let n = this.slots.filter((s) => s.lessonPlanId === lessonPlanId && s.weekday === weekday).length;
    if (extra && extra.lessonPlanId === lessonPlanId && extra.weekday === weekday) n++;
    return n;
  }

  add(slot: Slot) {
    this.slots.push(slot);
    if (slot.classId != null && slot.slotKind === "aula") {
      const cd =
        this.classDay.get(slot.classId) ??
        this.classDay.set(slot.classId, new Map()).get(slot.classId)!;
      const day = cd.get(slot.weekday) ?? cd.set(slot.weekday, new Map()).get(slot.weekday)!;
      day.set(slot.periodIndex, slot);
    }

    if (slot.teacherId != null) {
      const td =
        this.teacherDay.get(slot.teacherId) ??
        this.teacherDay.set(slot.teacherId, new Map()).get(slot.teacherId)!;
      const list = td.get(slot.weekday) ?? td.set(slot.weekday, []).get(slot.weekday)!;
      list.push(slot);
      this.teacherBusy.add(`${slot.teacherId}|${slot.weekday}|${slot.periodId}`);
      this.teacherWeek.set(slot.teacherId, (this.teacherWeek.get(slot.teacherId) ?? 0) + 1);
    }
    if (slot.roomId != null && slot.slotKind === "aula") {
      this.roomBusy.add(`${slot.roomId}|${slot.weekday}|${slot.periodId}`);
    }
  }

  remove(slot: Slot) {
    const i = this.slots.indexOf(slot);
    if (i >= 0) this.slots.splice(i, 1);
    if (slot.classId != null) this.classDay.get(slot.classId)?.get(slot.weekday)?.delete(slot.periodIndex);
    if (slot.teacherId != null) {
      const list = this.teacherDay.get(slot.teacherId)?.get(slot.weekday);
      if (list) {
        const j = list.indexOf(slot);
        if (j >= 0) list.splice(j, 1);
      }
      this.teacherBusy.delete(`${slot.teacherId}|${slot.weekday}|${slot.periodId}`);
      this.teacherWeek.set(slot.teacherId, Math.max(0, (this.teacherWeek.get(slot.teacherId) ?? 1) - 1));
    }
    if (slot.roomId != null) {
      this.roomBusy.delete(`${slot.roomId}|${slot.weekday}|${slot.periodId}`);
    }
  }
}

/* ------------------------------------------------------------------ */
/* função de custo (restrições flexíveis)                              */
/* ------------------------------------------------------------------ */

function windowsOf(periods: PeriodLite[], occupied: Set<number>): number {
  let first = -1;
  let last = -1;
  let count = 0;
  for (const p of periods) {
    if (occupied.has(p.periodIndex)) {
      if (first < 0) first = p.periodIndex;
      last = p.periodIndex;
      count++;
    }
  }
  if (first < 0) return 0;
  let span = 0;
  for (const p of periods) {
    if (!p.isBreak && p.periodIndex >= first && p.periodIndex <= last) span++;
  }
  return Math.max(0, span - count);
}

function periodsForTeacherDay(ctx: Ctx, list: Slot[]): PeriodLite[] {
  const shiftIds = new Set<number>();
  for (const s of list) {
    if (s.shiftId != null) shiftIds.add(s.shiftId);
    if (s.classId != null) {
      const sh = ctx.classShift.get(s.classId);
      if (sh != null) shiftIds.add(sh);
    }
  }
  if (shiftIds.size === 0) return ctx.allPeriods;
  const periods: PeriodLite[] = [];
  for (const sid of shiftIds) periods.push(...(ctx.periodsByShift.get(sid) ?? []));
  periods.sort((a, b) => a.periodIndex - b.periodIndex || a.startTime.localeCompare(b.startTime));
  return periods.filter((p) => !p.isBreak);
}

function teacherDayCost(ctx: Ctx, state: State, teacherId: number, weekday: number, extra?: Slot): number {
  const list = state.teacherSlots(teacherId, weekday, extra);
  if (list.length === 0) return 0;
  const periods = periodsForTeacherDay(ctx, list);
  const occupied = new Set(list.map((s) => s.periodIndex));
  const windows = windowsOf(periods, occupied);
  let penalty = windows * ctx.weights.teacherWindows;
  const sites = new Set(list.map((s) => s.siteId ?? 0).filter((x) => x !== 0));
  if (sites.size > 1) penalty += ctx.weights.siteChange * (sites.size - 1);
  return penalty;
}

function classDayCost(ctx: Ctx, state: State, classId: number, weekday: number, extra?: Slot): number {
  const list = state.classSlots(classId, weekday, extra).filter((s) => s.slotKind === "aula");
  if (list.length === 0) return 0;
  const periods = ctx.classPeriods.get(classId) ?? [];
  const occupied = new Set(list.map((s) => s.periodIndex));
  let penalty = windowsOf(periods, occupied) * ctx.weights.classWindows;

  const bySubject = new Map<number, number[]>();
  for (const s of list) {
    if (s.subjectId == null) continue;
    const arr = bySubject.get(s.subjectId) ?? [];
    arr.push(s.periodIndex);
    bySubject.set(s.subjectId, arr);
  }

  const nonBreak = periods.filter((p) => !p.isBreak);
  for (const [subjectId, idxs] of bySubject) {
    idxs.sort((a, b) => a - b);
    const subject = ctx.subjectById.get(subjectId);
    let pairs = 0;
    for (let i = 0; i < idxs.length - 1; i++) {
      if (idxs[i + 1] - idxs[i] === 1) {
        const between = gapBetween(periods, idxs[i], idxs[i + 1]);
        if (between === 0) pairs++;
      }
    }
    if (subject?.preferDouble) {
      penalty += ctx.weights.doubleLessons * Math.max(0, idxs.length - pairs * 2);
    } else {
      penalty += ctx.weights.sameSubjectDay * Math.max(0, idxs.length - 1);
      penalty += ctx.weights.sameSubjectDay * 0.5 * pairs;
    }
    if (subject?.isHeavy) {
      for (const idx of idxs) {
        const rank = nonBreak.findIndex((p) => p.periodIndex === idx);
        if (rank > 0) penalty += ctx.weights.heavyLate * (rank / Math.max(1, nonBreak.length - 1));
      }
    }
  }
  return penalty;
}

/** custo de uma turma considerando dias vizinhos (mesma disciplina em dias consecutivos) */
function classCostDays(
  ctx: Ctx,
  state: State,
  classId: number,
  days: number[],
  extra?: Slot,
): number {
  let total = 0;
  for (const d of days) total += classDayCost(ctx, state, classId, d, extra);
  const w = ctx.weights.consecutiveDays;
  if (w > 0) {
    const subjectsByDay = new Map<number, Set<number>>();
    for (const d of days) {
      const set = new Set<number>();
      for (const s of state.classSlots(classId, d)) if (s.subjectId != null) set.add(s.subjectId);
      if (extra && extra.weekday === d && extra.subjectId != null) set.add(extra.subjectId);
      subjectsByDay.set(d, set);
    }
    for (const d of days) {
      const here = subjectsByDay.get(d);
      const prev = subjectsByDay.get(d - 1);
      const next = subjectsByDay.get(d + 1);
      if (!here) continue;
      for (const sId of here) {
        if (prev?.has(sId)) total += w;
        if (next?.has(sId)) total += w;
      }
    }
  }
  return total;
}

function daysAround(weekday: number): number[] {
  return [weekday - 1, weekday, weekday + 1];
}

function totalCost(ctx: Ctx, state: State, unplacedPeriods: number): number {
  let cost = unplacedPeriods * UNPLACED_PENALTY;
  const teachersSeen = new Set<number>();
  const days = new Set<number>();
  for (const s of state.slots) {
    days.add(s.weekday);
    if (s.teacherId != null) teachersSeen.add(s.teacherId);
  }
  for (const t of ctx.input.teachers) {
    for (const d of days) cost += teacherDayCost(ctx, state, t.id, d);
  }
  for (const c of ctx.input.classes) {
    for (const d of days) cost += classDayCost(ctx, state, c.id, d);
  }
  return cost;
}

/* ------------------------------------------------------------------ */
/* viabilidade (restrições rígidas)                                    */
/* ------------------------------------------------------------------ */

function roomCandidates(ctx: Ctx, plan: LessonPlanLite, subject: SubjectLite | undefined): RoomLite[] {
  const cls = ctx.classById.get(plan.classId);
  if (!cls) return [];
  if (plan.roomId) {
    const r = ctx.input.rooms.find((x) => x.id === plan.roomId);
    return r ? [r] : [];
  }
  if (subject?.roomType) {
    const typed = ctx.input.rooms.filter((r) => r.roomType === subject.roomType);
    const sameSite = typed.filter((r) => !cls.siteId || !r.siteId || r.siteId === cls.siteId);
    return [...sameSite, ...typed.filter((r) => !sameSite.includes(r))];
  }
  const def = ctx.defaultRoom.get(cls.id);
  return def ? [def] : [];
}

function teacherFree(ctx: Ctx, state: State, plan: LessonPlanLite, weekday: number, period: PeriodLite): boolean {
  const tid = plan.teacherId;
  if (tid == null) return true;
  if (state.teacherBusy.has(`${tid}|${weekday}|${period.id}`)) return false;
  if (ctx.available.get(tid)?.has(`${weekday}|${period.id}`)) return false;
  const teacher = ctx.teacherById.get(tid);
  if (teacher) {
    const dayCount = state.teacherSlots(tid, weekday).length;
    if (dayCount >= teacher.maxHoursPerDay) return false;
    if ((state.teacherWeek.get(tid) ?? 0) >= teacher.maxHoursPerWeek) return false;
  }
  return true;
}

function travelOk(
  ctx: Ctx,
  state: State,
  teacherId: number | null,
  weekday: number,
  periodIndex: number,
  siteId: number | null,
  periods: PeriodLite[],
  ignore?: Slot,
): boolean {
  if (teacherId == null) return false || true;
  const others = state.teacherSlots(teacherId, weekday).filter((s) => s !== ignore);
  for (const o of others) {
    const minutes = travelMinutes(ctx, o.siteId, siteId);
    if (minutes <= 0) continue;
    const duration = ctx.periodMinutes.get(o.periodId) ?? 50;
    const needed = Math.max(1, Math.ceil(minutes / duration));
    if (gapBetween(periods, o.periodIndex, periodIndex) < needed) return false;
  }
  return true;
}

function makeSlot(
  ctx: Ctx,
  plan: LessonPlanLite,
  weekday: number,
  period: PeriodLite,
  room: RoomLite | undefined,
): Slot {
  const cls = ctx.classById.get(plan.classId);
  const isAsync = Boolean(plan.isAsync);
  return {
    lessonPlanId: plan.id,
    classId: isAsync ? null : plan.classId,
    teacherId: plan.teacherId,
    subjectId: plan.subjectId,
    roomId: isAsync ? null : (room?.id ?? null),
    siteId: isAsync ? (cls?.siteId ?? null) : (room?.siteId ?? cls?.siteId ?? null),
    weekday,
    periodId: period.id,
    periodIndex: period.periodIndex,
    groupId: null,
    slotKind: isAsync ? "async" : "aula",
    label: null,
    shiftId: period.shiftId,
  };
}

type Candidate = { weekday: number; period: PeriodLite; room: RoomLite | undefined; cost: number };

function candidatesFor(
  ctx: Ctx,
  state: State,
  plan: LessonPlanLite,
  remaining: number,
  _ignore?: Slot,
): Candidate[] {
  const isAsync = Boolean(plan.isAsync);
  const cls = ctx.classById.get(plan.classId);
  const subject = ctx.subjectById.get(plan.subjectId);
  if (!isAsync && !cls) return [];

  const periods = isAsync ? ctx.allPeriods : (ctx.classPeriods.get(plan.classId) ?? []);
  const rooms = isAsync ? [] : roomCandidates(ctx, plan, subject);
  if (!isAsync && rooms.length === 0) return [];

  const out: Candidate[] = [];
  const maxPerDay = Math.max(1, plan.maxPerDay ?? subject?.maxPerDay ?? 2);

  for (const weekday of ctx.input.weekdays) {
    const usedToday = isAsync
      ? state.planCount(plan.id, weekday)
      : state.subjectCount(plan.classId, weekday, plan.subjectId);
    if (usedToday >= maxPerDay) continue;

    for (const period of periods) {
      if (!isAsync) {
        const classDay = state.classDay.get(plan.classId)?.get(weekday);
        if (classDay?.has(period.periodIndex)) continue;
      }
      if (!teacherFree(ctx, state, plan, weekday, period)) continue;

      let room: RoomLite | undefined;
      if (!isAsync) {
        room =
          rooms.find((r) => !state.roomBusy.has(`${r.id}|${weekday}|${period.id}`)) ??
          ctx.input.rooms.find(
            (r) =>
              (!subject?.roomType || r.roomType === subject.roomType) &&
              !state.roomBusy.has(`${r.id}|${weekday}|${period.id}`) &&
              r.capacity >= (cls?.size ?? 0),
          );
        if (!room) continue;
        if (
          !travelOk(
            ctx,
            state,
            plan.teacherId,
            weekday,
            period.periodIndex,
            room.siteId ?? cls?.siteId ?? null,
            periods,
          )
        ) {
          continue;
        }
      }

      const slot = makeSlot(ctx, plan, weekday, period, room);
      const teacherBefore = plan.teacherId != null ? teacherDayCost(ctx, state, plan.teacherId, weekday) : 0;
      const teacherAfter = plan.teacherId != null ? teacherDayCost(ctx, state, plan.teacherId, weekday, slot) : 0;
      let cost = teacherAfter - teacherBefore;

      if (!isAsync && cls) {
        const days = daysAround(weekday);
        cost += classCostDays(ctx, state, plan.classId, days, slot) - classCostDays(ctx, state, plan.classId, days);
        cost += state.classSlots(plan.classId, weekday).length * 0.4;
        if (subject?.isHeavy) cost += period.periodIndex * ctx.weights.heavyLate * 0.2;
        if ((plan.preferDouble || subject?.preferDouble) && remaining >= 2) {
        const neighbour =
          state.classDay.get(plan.classId)?.get(weekday)?.get(period.periodIndex - 1)?.subjectId === plan.subjectId ||
          state.classDay.get(plan.classId)?.get(weekday)?.get(period.periodIndex + 1)?.subjectId === plan.subjectId;
        if (neighbour) cost -= ctx.weights.doubleLessons * 2;
        const prefDay = (plan as { doubleWeekday?: number | null }).doubleWeekday;
        if (prefDay && prefDay === weekday) cost -= ctx.weights.doubleLessons * 1.5;
      }
      } else {
        // async: prefere horários sem criar janela extra
        cost += period.periodIndex * 0.05;
      }
      cost += ctx.rng() * 0.8;
      out.push({ weekday, period, room, cost });
    }
  }
  out.sort((a, b) => a.cost - b.cost);
  return out;
}

/* ------------------------------------------------------------------ */
/* construção                                                          */
/* ------------------------------------------------------------------ */

function planDifficulty(ctx: Ctx, plan: LessonPlanLite): number {
  const subject = ctx.subjectById.get(plan.subjectId);
  let d = plan.periodsPerWeek * 3;
  if (plan.teacherId != null) {
    d += Math.min(150, (ctx.available.get(plan.teacherId)?.size ?? 0) * 4);
    const load = ctx.input.lessonPlans.filter((p) => p.teacherId === plan.teacherId);
    d += load.reduce((acc, p) => acc + p.periodsPerWeek, 0);
  }
  if (subject?.roomType) d += 40;
  if ((plan.preferDouble || subject?.preferDouble) && !plan.isAsync) d += 15;
  if (plan.roomId) d += 10;
  if (plan.isAsync) d -= 20; // mais flexível, agenda por último
  return d;
}

function construct(ctx: Ctx, state: State): Map<number, number> {
  const missing = new Map<number, number>();
  const planById = new Map(ctx.input.lessonPlans.map((p) => [p.id, p]));
  const plans = [...ctx.input.lessonPlans].sort((a, b) => planDifficulty(ctx, b) - planDifficulty(ctx, a));

  for (const plan of plans) {
    const subject = ctx.subjectById.get(plan.subjectId);
    const isAsync = Boolean(plan.isAsync);
    const wantDouble = !isAsync && (plan.preferDouble || !!subject?.preferDouble);
    let remaining = Math.max(0, plan.periodsPerWeek);

    while (remaining > 0) {
      let placed = false;

      if (wantDouble && remaining >= 2) {
        const single = candidatesFor(ctx, state, plan, remaining);
        const prefDay = (plan as { doubleWeekday?: number | null }).doubleWeekday;
        const ordered = prefDay ? [...single].sort((a,b)=> (a.weekday===prefDay?-5:0) - (b.weekday===prefDay?-5:0) + (a.cost-b.cost)) : single;
        const best = ordered.slice(0, 16);
        for (const c of best) {
          if (!c.room) continue;
          const periods = ctx.classPeriods.get(plan.classId) ?? [];
          const next = periods.find((p) => p.periodIndex === c.period.periodIndex + 1);
          if (!next) continue;
          if (state.classDay.get(plan.classId)?.get(c.weekday)?.has(next.periodIndex)) continue;
          if (!teacherFree(ctx, state, plan, c.weekday, next)) continue;
          if (state.roomBusy.has(`${c.room.id}|${c.weekday}|${next.id}`)) continue;
          const maxPerDay = Math.max(1, plan.maxPerDay ?? subject?.maxPerDay ?? 2);
          if (state.subjectCount(plan.classId, c.weekday, plan.subjectId) + 1 >= maxPerDay) continue;

          state.add(makeSlot(ctx, plan, c.weekday, c.period, c.room));
          state.add(makeSlot(ctx, plan, c.weekday, next, c.room));
          remaining -= 2;
          placed = true;
          break;
        }
        if (placed) continue;
      }

      const list = candidatesFor(ctx, state, plan, remaining);
      if (list.length > 0) {
        const pick = list[0];
        state.add(makeSlot(ctx, plan, pick.weekday, pick.period, pick.room));
        remaining--;
        placed = true;
      } else if (!isAsync) {
        const victim = ejectRandom(ctx, state, plan.classId);
        const again = victim ? candidatesFor(ctx, state, plan, remaining) : [];
        if (victim && again.length > 0) {
          const pick = again[0];
          state.add(makeSlot(ctx, plan, pick.weekday, pick.period, pick.room));
          remaining--;
          placed = true;
          if (victim.lessonPlanId != null) {
            const victimPlan = planById.get(victim.lessonPlanId);
            if (victimPlan) {
              const back = candidatesFor(ctx, state, victimPlan, 1);
              if (back.length > 0) state.add(makeSlot(ctx, victimPlan, back[0].weekday, back[0].period, back[0].room));
              else missing.set(victimPlan.id, (missing.get(victimPlan.id) ?? 0) + 1);
            }
          }
        } else if (victim) {
          state.add(victim);
        }
      }

      if (!placed) break;
    }
    if (remaining > 0) missing.set(plan.id, (missing.get(plan.id) ?? 0) + remaining);
  }
  return missing;
}

/** segunda tentativa: encaixa as aulas que ficaram de fora */
function fillMissing(ctx: Ctx, state: State, missing: Map<number, number>): Map<number, number> {
  const stillMissing = new Map<number, number>();
  const plans = [...missing.entries()]
    .map(([id, count]) => ({ plan: ctx.input.lessonPlans.find((p) => p.id === id), count }))
    .filter((x): x is { plan: LessonPlanLite; count: number } => Boolean(x.plan));

  for (const { plan, count } of plans) {
    let remaining = count;
    while (remaining > 0) {
      const list = candidatesFor(ctx, state, plan, remaining);
      if (!list.length) break;
      const pick = list[0];
      state.add(makeSlot(ctx, plan, pick.weekday, pick.period, pick.room));
      remaining--;
    }
    if (remaining > 0) stillMissing.set(plan.id, remaining);
  }
  return stillMissing;
}

function ejectRandom(ctx: Ctx, state: State, classId: number): Slot | null {
  const day = state.classDay.get(classId);
  if (!day) return null;
  const options: Slot[] = [];
  for (const slots of day.values()) {
    for (const s of slots.values()) {
      if (s.lessonPlanId == null || ctx.lockedPlans.has(s.lessonPlanId)) continue;
      options.push(s);
    }
  }
  if (options.length === 0) return null;
  const victim = options[Math.floor(ctx.rng() * options.length)];
  state.remove(victim);
  return victim;
}

/* ------------------------------------------------------------------ */
/* busca local (simulated annealing)                                   */
/* ------------------------------------------------------------------ */

function localSearch(ctx: Ctx, state: State, iterations: number, unplacedPeriods: number): number {
  const movable = state.slots.filter((s) => s.slotKind === "aula" && s.classId != null && s.lessonPlanId != null);
  if (movable.length === 0) return totalCost(ctx, state, unplacedPeriods);
  const t0 = 6;
  const t1 = 0.05;
  let current = totalCost(ctx, state, unplacedPeriods);
  let best = current;
  let bestSlots: Slot[] = state.slots.slice();

  for (let i = 0; i < iterations; i++) {
    const progress = iterations > 1 ? i / (iterations - 1) : 1;
    const temperature = t0 * Math.pow(t1 / t0, progress);
    const slot = movable[Math.floor(ctx.rng() * movable.length)];
    if (!slot || !state.slots.includes(slot)) continue;
    if (slot.lessonPlanId != null && ctx.lockedPlans.has(slot.lessonPlanId)) continue;

    const periods = ctx.classPeriods.get(slot.classId!) ?? [];
    if (periods.length === 0) continue;
    const target = periods[Math.floor(ctx.rng() * periods.length)];
    const weekday = ctx.input.weekdays[Math.floor(ctx.rng() * ctx.input.weekdays.length)];
    if (weekday === slot.weekday && target.periodIndex === slot.periodIndex) continue;

    const classId = slot.classId!;
    const affectedClassDays = Array.from(new Set([...daysAround(slot.weekday), ...daysAround(weekday)]));

    const before =
      (slot.teacherId != null ? teacherDayCost(ctx, state, slot.teacherId, slot.weekday) : 0) +
      (slot.teacherId != null ? teacherDayCost(ctx, state, slot.teacherId, weekday) : 0) +
      classCostDays(ctx, state, classId, affectedClassDays);

    const occupied = state.classDay.get(classId)?.get(weekday);
    if (occupied?.has(target.periodIndex)) continue;
    if (slot.teacherId != null && state.teacherBusy.has(`${slot.teacherId}|${weekday}|${target.id}`)) continue;
    if (slot.roomId != null && state.roomBusy.has(`${slot.roomId}|${weekday}|${target.id}`)) continue;

    const plan: LessonPlanLite = {
      id: slot.lessonPlanId!,
      classId,
      subjectId: slot.subjectId ?? 0,
      teacherId: slot.teacherId,
      roomId: slot.roomId,
      periodsPerWeek: 1,
      maxPerDay: 99,
      preferDouble: false,
      isAsync: false,
    };
    if (!teacherFree(ctx, state, plan, weekday, target)) continue;
    if (!travelOk(ctx, state, slot.teacherId, weekday, target.periodIndex, slot.siteId, periods)) continue;

    const subject = slot.subjectId != null ? ctx.subjectById.get(slot.subjectId) : undefined;
    const maxPerDay = Math.max(1, subject?.maxPerDay ?? 2);
    if (state.subjectCount(classId, weekday, slot.subjectId, undefined) >= maxPerDay) continue;

    state.remove(slot);
    const moved: Slot = { ...slot, weekday, periodId: target.id, periodIndex: target.periodIndex };
    state.add(moved);

    const after =
      (slot.teacherId != null ? teacherDayCost(ctx, state, slot.teacherId, slot.weekday) : 0) +
      (slot.teacherId != null ? teacherDayCost(ctx, state, slot.teacherId, weekday) : 0) +
      classCostDays(ctx, state, classId, affectedClassDays);

    const delta = after - before;
    const accept = delta <= 0 || ctx.rng() < Math.exp(-delta / Math.max(0.001, temperature));
    if (accept) {
      current += delta;
      if (current < best) {
        best = current;
        bestSlots = state.slots.slice();
      }
    } else {
      state.remove(moved);
      state.add(slot);
    }
  }

  if (bestSlots !== state.slots) {
    const fresh = new State(ctx);
    for (const s of bestSlots) fresh.add(s);
    state.slots = fresh.slots;
    state.classDay = fresh.classDay;
    state.teacherDay = fresh.teacherDay;
    state.teacherBusy = fresh.teacherBusy;
    state.roomBusy = fresh.roomBusy;
    state.teacherWeek = fresh.teacherWeek;
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* HAF (Hora Atividade Funcional)                                      */
/* ------------------------------------------------------------------ */

function placeHafSlots(ctx: Ctx, state: State): { placed: number; unplaced: number } {
  let placed = 0;
  let unplaced = 0;

  for (const teacher of ctx.input.teachers) {
    // regência = aulas presenciais (não assíncronas)
    const regency = state.slots.filter(
      (s) => s.teacherId === teacher.id && s.slotKind === "aula",
    ).length;
    const targetHaf = hafForRegency(regency, ctx.hafTable);
    if (targetHaf <= 0) continue;

    let remaining = targetHaf;
    // coleta candidatos: períodos livres do professor, respeitando disponibilidade e carga
    const candidates: { weekday: number; period: PeriodLite; cost: number }[] = [];
    const teacherShiftIds = new Set<number>();
    for (const s of state.teacherSlots(teacher.id, 0)) {
      if (s.shiftId != null) teacherShiftIds.add(s.shiftId);
    }
    // fallback: considerar todos os turnos onde o professor já tem aula
    const relevantPeriods = ctx.allPeriods.filter(
      (p) => teacherShiftIds.size === 0 || teacherShiftIds.has(p.shiftId),
    );
    const periodsToCheck = relevantPeriods.length ? relevantPeriods : ctx.allPeriods;

    for (const weekday of ctx.input.weekdays) {
      const dayList = state.teacherSlots(teacher.id, weekday);
      const occupied = new Set(dayList.map((s) => s.periodIndex));
      for (const period of periodsToCheck) {
        if (occupied.has(period.periodIndex)) continue;
        if (state.teacherBusy.has(`${teacher.id}|${weekday}|${period.id}`)) continue;
        if (ctx.available.get(teacher.id)?.has(`${weekday}|${period.id}`)) continue;
        if (dayList.length >= teacher.maxHoursPerDay) continue;
        if ((state.teacherWeek.get(teacher.id) ?? 0) + (targetHaf - remaining) >= teacher.maxHoursPerWeek + targetHaf) {
          // HAF conta na jornada, mas não bloqueamos rigidamente além do razoável
        }
        // prefere não criar janelas (encostar em aulas existentes)
        const hasNeighbor = dayList.some((s) => Math.abs(s.periodIndex - period.periodIndex) === 1);
        let cost = hasNeighbor ? 0 : 3;
        cost += period.periodIndex * 0.2;
        cost += ctx.rng() * 0.3;
        candidates.push({ weekday, period, cost });
      }
    }
    candidates.sort((a, b) => a.cost - b.cost);

    for (const c of candidates) {
      if (remaining <= 0) break;
      if (state.teacherBusy.has(`${teacher.id}|${c.weekday}|${c.period.id}`)) continue;
      const slot: Slot = {
        lessonPlanId: null,
        classId: null,
        teacherId: teacher.id,
        subjectId: null,
        roomId: null,
        siteId: null,
        weekday: c.weekday,
        periodId: c.period.id,
        periodIndex: c.period.periodIndex,
        groupId: null,
        slotKind: "haf",
        label: "HAF",
        shiftId: c.period.shiftId,
      };
      state.add(slot);
      placed++;
      remaining--;
    }
    unplaced += remaining;
  }

  return { placed, unplaced };
}

/* ------------------------------------------------------------------ */
/* validação de restrições rígidas                                     */
/* ------------------------------------------------------------------ */

function validate(ctx: Ctx, state: State): number {
  let conflicts = 0;
  const classKey = new Set<string>();
  const teacherKey = new Set<string>();
  const roomKey = new Set<string>();
  for (const s of state.slots) {
    if (s.slotKind === "aula" && s.classId != null) {
      const k = `${s.classId}|${s.weekday}|${s.periodIndex}`;
      if (classKey.has(k)) conflicts++;
      classKey.add(k);
    }
    if (s.teacherId != null) {
      const k = `${s.teacherId}|${s.weekday}|${s.periodId}`;
      if (teacherKey.has(k)) conflicts++;
      teacherKey.add(k);
    }
    if (s.roomId != null && s.slotKind === "aula") {
      const k = `${s.roomId}|${s.weekday}|${s.periodId}`;
      if (roomKey.has(k)) conflicts++;
      roomKey.add(k);
    }
  }
  return conflicts;
}

/* ------------------------------------------------------------------ */
/* API pública                                                         */
/* ------------------------------------------------------------------ */

export function generateTimetable(
  input: SchedulerInput & { hafTable?: { regency: number; haf: number }[] },
  options?: Partial<EngineOptions>,
): GenerationResult {
  const started = Date.now();
  const engine: EngineOptions = { ...DEFAULT_ENGINE, ...options };
  const weights: Weights = { ...DEFAULT_WEIGHTS, ...input.weights };
  const totalLessons = input.lessonPlans.reduce((acc, p) => acc + p.periodsPerWeek, 0);

  let bestResult: { slots: Slot[]; cost: number } | null = null;

  const restarts = Math.max(1, engine.restarts);
  for (let r = 0; r < restarts; r++) {
    const ctx = buildCtx(input, weights, engine.seed + r * 7919);
    const state = new State(ctx);
    const missing = construct(ctx, state);
    const firstMissing = [...missing.values()].reduce((a, b) => a + b, 0);
    localSearch(ctx, state, engine.iterations, firstMissing);
    const filled = fillMissing(ctx, state, missing);
    placeHafSlots(ctx, state);
    const missingPeriods = [...filled.values()].reduce((a, b) => a + b, 0);
    const cost = totalCost(ctx, state, missingPeriods);
    if (!bestResult || cost < bestResult.cost) {
      bestResult = { slots: state.slots.slice(), cost };
    }
    if (Date.now() - started > engine.timeBudgetMs) break;
  }

  const finalCtx = buildCtx(input, weights, engine.seed);
  const finalState = new State(finalCtx);
  for (const s of bestResult?.slots ?? []) finalState.add(s);

  const finalMissing = new Map<number, number>();
  for (const plan of input.lessonPlans) {
    const placed = finalState.slots.filter((x) => x.lessonPlanId === plan.id).length;
    if (placed < plan.periodsPerWeek) finalMissing.set(plan.id, plan.periodsPerWeek - placed);
  }

  const slots = assignGroups(finalState.slots);
  const aulaSlots = slots.filter((s) => s.slotKind === "aula" || s.slotKind === "async");
  const placed = aulaSlots.length;
  const unplacedPeriods = totalLessons - placed;

  let teacherWindows = 0;
  let classWindows = 0;
  let doubles = 0;
  let siteChanges = 0;
  for (const t of input.teachers) {
    for (const d of input.weekdays) {
      const list = finalState.teacherSlots(t.id, d).filter((s) => s.slotKind === "aula");
      if (list.length === 0) continue;
      const refClass = list.find((s) => s.classId != null)?.classId;
      teacherWindows += windowsOf(refClass ? (finalCtx.classPeriods.get(refClass) ?? []) : [], new Set(list.map((s) => s.periodIndex)));
      const sites = new Set(list.map((s) => s.siteId ?? 0).filter((x) => x !== 0));
      if (sites.size > 1) siteChanges++;
    }
  }
  for (const c of input.classes) {
    for (const d of input.weekdays) {
      const list = finalState.classSlots(c.id, d);
      if (list.length === 0) continue;
      classWindows += windowsOf(finalCtx.classPeriods.get(c.id) ?? [], new Set(list.map((s) => s.periodIndex)));
      const byPlan = new Map<number, number[]>();
      for (const s of list) {
        if (s.lessonPlanId == null) continue;
        const arr = byPlan.get(s.lessonPlanId) ?? [];
        arr.push(s.periodIndex);
        byPlan.set(s.lessonPlanId, arr);
      }
      for (const idxs of byPlan.values()) {
        idxs.sort((a, b) => a - b);
        for (let i = 0; i < idxs.length - 1; i++) if (idxs[i + 1] - idxs[i] === 1) doubles++;
      }
    }
  }

  const hardConflicts = validate(finalCtx, finalState);
  const unplaced: UnplacedLesson[] = [...finalMissing.entries()].map(([planId, miss]) => {
    const plan = input.lessonPlans.find((p) => p.id === planId);
    return {
      lessonPlanId: planId,
      classId: plan?.classId ?? null,
      subjectId: plan?.subjectId ?? null,
      teacherId: plan?.teacherId ?? null,
      missing: miss,
      reason: plan?.isAsync ? "sem horário disponível para aula assíncrona" : "sem horário/sala/professor disponível",
    };
  });

  const costPerLesson = totalLessons > 0 ? (bestResult?.cost ?? 0) : 0;
  const normalized = totalLessons > 0 ? costPerLesson / (totalLessons * 12) : 0;
  let score = Math.round(100 * (1 - Math.min(1, normalized)));
  if (totalLessons > 0) score = Math.round((score * placed) / totalLessons);
  if (hardConflicts > 0) score = Math.max(0, score - hardConflicts * 5);
  score = Math.max(0, Math.min(100, score));

  return {
    slots,
    unplaced,
    stats: {
      totalLessons,
      placed,
      unplaced: unplacedPeriods,
      teacherWindows,
      classWindows,
      doubles,
      siteChanges,
      hardConflicts,
      iterations: engine.iterations,
      restarts,
      elapsedMs: Date.now() - started,
    },
    score,
  };
}

function assignGroups(slots: Slot[]): GeneratedSlot[] {
  let groupSeq = 1;
  const byClassDay = new Map<string, Slot[]>();
  for (const s of slots) {
    if (s.slotKind !== "aula" || s.classId == null) continue;
    const key = `${s.classId}|${s.weekday}`;
    const arr = byClassDay.get(key) ?? [];
    arr.push(s);
    byClassDay.set(key, arr);
  }
  for (const arr of byClassDay.values()) {
    arr.sort((a, b) => a.periodIndex - b.periodIndex);
    let prevPlan: number | null = null;
    let prevIndex = -10;
    let currentGroup: number | null = null;
    for (const s of arr) {
      if (currentGroup != null && s.lessonPlanId === prevPlan && s.periodIndex === prevIndex + 1) {
        s.groupId = currentGroup;
      } else {
        currentGroup = null;
        const next = arr.find((x) => x.lessonPlanId === s.lessonPlanId && x.periodIndex === s.periodIndex + 1);
        if (next) {
          currentGroup = groupSeq++;
          s.groupId = currentGroup;
          next.groupId = currentGroup;
        }
      }
      prevPlan = s.lessonPlanId;
      prevIndex = s.periodIndex;
    }
  }
  return slots.map(({ shiftId: _shiftId, ...rest }) => rest);
}

