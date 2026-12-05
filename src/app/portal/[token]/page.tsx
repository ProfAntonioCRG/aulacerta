"use client";

import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { BrandCredits, BrandLogo } from "@/components/Brand";
import { Badge, Button, Card, Notice, Spinner } from "@/components/ui";
import { api } from "@/lib/client";
import { WEEKDAY_SHORT } from "@/lib/types";

type PortalData = {
  schoolName: string;
  year: string;
  weekdays: number[];
  teacher: {
    id: number;
    name: string;
    email: string | null;
    whatsapp: string | null;
    color: string;
    maxHoursPerDay: number;
    availabilityUpdatedAt: string | null;
  };
  shifts: {
    id: number;
    name: string;
    color: string;
    periods: { id: number; periodIndex: number; startTime: string; endTime: string; isBreak: boolean }[];
  }[];
  availability: { weekday: number; periodId: number; available: boolean }[];
};

export default function AvailabilityPortalPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [data, setData] = useState<PortalData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [shiftId, setShiftId] = useState<string>("");
  const [grid, setGrid] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await api<PortalData>(`/api/portal/${token}`);
        setData(res);
        setShiftId(String(res.shifts[0]?.id ?? ""));
        const initial: Record<string, boolean> = {};
        for (const a of res.availability) initial[`${a.weekday}|${a.periodId}`] = a.available;
        setGrid(initial);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Link inválido");
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const shift = useMemo(() => data?.shifts.find((s) => String(s.id) === shiftId), [data, shiftId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 text-sm text-ink-500">
        <Spinner /> Carregando portal...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <Card className="max-w-md">
          <Notice tone="danger">{error ?? "Não foi possível carregar o portal."}</Notice>
          <p className="mt-3 text-xs text-ink-500">
            Solicite um novo link à secretaria da escola.
          </p>
        </Card>
      </div>
    );
  }

  const totalSlots = (shift?.periods ?? []).filter((p) => !p.isBreak).length * data.weekdays.length;
  const marked = Object.entries(grid).filter(([key, value]) => {
    if (!value) return false;
    const periodId = Number(key.split("|")[1]);
    return shift?.periods.some((p) => p.id === periodId);
  }).length;

  function toggle(weekday: number, periodId: number) {
    const key = `${weekday}|${periodId}`;
    setGrid((prev) => ({ ...prev, [key]: !prev[key] }));
    setSaved(null);
  }

  function fillDay(weekday: number, value: boolean) {
    setGrid((prev) => {
      const next = { ...prev };
      for (const p of shift?.periods ?? []) {
        if (p.isBreak) continue;
        next[`${weekday}|${p.id}`] = value;
      }
      return next;
    });
    setSaved(null);
  }

  const save = async () => {
    setSaving(true);
    try {
      const availability: { weekday: number; periodId: number; available: boolean }[] = [];
      for (const s of data.shifts) {
        for (const p of s.periods) {
          if (p.isBreak) continue;
          for (const d of data.weekdays) {
            availability.push({ weekday: d, periodId: p.id, available: Boolean(grid[`${d}|${p.id}`]) });
          }
        }
      }
      await api(`/api/portal/${token}`, { method: "POST", json: { availability } });
      setSaved(new Date().toLocaleString("pt-BR"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao salvar");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-ink-100 px-4 py-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <header className="rounded-xl border border-white/5 bg-[#071a33] px-6 py-6 text-white">
          <BrandLogo priority className="mb-4 w-40 rounded-lg" />
          <p className="text-[11px] uppercase tracking-widest text-brand-300">
            Portal do professor · {data.schoolName}
          </p>
          <h1 className="mt-1 text-2xl font-semibold">Marcar disponibilidade de horários</h1>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold text-white"
              style={{ backgroundColor: data.teacher.color }}
            >
              {data.teacher.name
                .split(" ")
                .slice(0, 2)
                .map((p) => p[0])
                .join("")
                .toUpperCase()}
            </span>
            <div>
              <p className="text-sm font-medium">{data.teacher.name}</p>
              <p className="text-xs text-ink-400">
                Ano letivo {data.year} · até {data.teacher.maxHoursPerDay} aulas por dia
              </p>
            </div>
            <Badge tone="brand" className="ml-auto">
              {marked} de {totalSlots} horários disponíveis
            </Badge>
          </div>
        </header>

        {error && <Notice tone="danger">{error}</Notice>}
        {saved && <Notice tone="success">Disponibilidade salva em {saved}. A secretaria já consegue usar esses dados na geração da grade.</Notice>}

        <Card
          title="Seus horários"
          subtitle="Marque os períodos em que você PODE dar aula. Os desmarcados ficam bloqueados para a coordenação."
          actions={
            data.shifts.length > 1 ? (
              <select
                value={shiftId}
                onChange={(e) => setShiftId(e.target.value)}
                className="rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-sm"
              >
                {data.shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    Turno {s.name}
                  </option>
                ))}
              </select>
            ) : undefined
          }
        >
          {!shift || !shift.periods.length ? (
            <Notice tone="warning">
              A escola ainda não configurou os horários de aula deste turno. Avise a secretaria.
            </Notice>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="w-36 border-b border-ink-100 bg-ink-50 px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-ink-400">
                      Aula
                    </th>
                    {data.weekdays.map((d) => (
                      <th
                        key={d}
                        className="border-b border-l border-ink-100 bg-ink-50 px-3 py-2 text-center text-xs font-medium uppercase tracking-wide text-ink-500"
                      >
                        {WEEKDAY_SHORT[d] ?? d}
                        <div className="mt-1 flex justify-center gap-1">
                          <button
                            onClick={() => fillDay(d, true)}
                            className="rounded px-1.5 py-0.5 text-[10px] font-normal text-brand-700 hover:bg-brand-50"
                          >
                            todos
                          </button>
                          <button
                            onClick={() => fillDay(d, false)}
                            className="rounded px-1.5 py-0.5 text-[10px] font-normal text-ink-400 hover:bg-ink-100"
                          >
                            limpar
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shift.periods.map((p) => (
                    <tr key={p.id}>
                      <td className="border-b border-ink-100 px-3 py-1.5">
                        <p className="text-xs font-semibold text-ink-700">
                          {p.isBreak ? "Recreio" : `${p.periodIndex}ª aula`}
                        </p>
                        <p className="text-[11px] text-ink-400">
                          {p.startTime}–{p.endTime}
                        </p>
                      </td>
                      {data.weekdays.map((d) => {
                        if (p.isBreak) {
                          return (
                            <td key={d} className="border-b border-l border-ink-100 bg-amber-50/40 p-1">
                              <div className="min-h-[40px] rounded-md border border-dashed border-amber-200" />
                            </td>
                          );
                        }
                        const key = `${d}|${p.id}`;
                        const active = Boolean(grid[key]);
                        return (
                          <td key={d} className="border-b border-l border-ink-100 p-1">
                            <button
                              onClick={() => toggle(d, p.id)}
                              className={`min-h-[40px] w-full rounded-md text-[11px] font-medium transition-colors ${
                                active
                                  ? "bg-brand-600 text-white hover:bg-brand-700"
                                  : "bg-ink-100 text-ink-400 hover:bg-red-50 hover:text-red-500"
                              }`}
                            >
                              {active ? "disponível" : "indisponível"}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-ink-400">
              {data.teacher.availabilityUpdatedAt
                ? `Última atualização: ${new Date(data.teacher.availabilityUpdatedAt).toLocaleString("pt-BR")}`
                : "Você ainda não informou sua disponibilidade — por padrão, todos os horários são considerados disponíveis."}
            </p>
            <Button loading={saving} onClick={save}>
              Salvar disponibilidade
            </Button>
          </div>
        </Card>

        <p className="text-center text-xs text-ink-400">
          Este link é pessoal e não exige login. Não compartilhe com outras pessoas.
        </p>
        <BrandCredits className="text-center text-ink-500" />
      </div>
    </div>
  );
}
