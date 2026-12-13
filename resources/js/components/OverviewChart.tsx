import { useEffect, useRef, useState } from "react";
import "./OverviewChart.css";

type Row = Record<string, any>;
export type OverviewAnalyticsFilters = {
    from: string;
    to: string;
    energy_stream_id: string;
};
type Period = "12" | "6" | "all";
const number = (value: string | number) =>
    Number(value).toLocaleString("cs-CZ", { maximumFractionDigits: 4 });
const monthIndex = (month: string) =>
    Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
const monthDate = (month: string) =>
    new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1);
const monthLabel = (month: string, short = false) =>
    monthDate(month).toLocaleDateString("cs-CZ", {
        month: short ? "short" : "long",
        year: "numeric",
    });
const localDate = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
function range(period: Period) {
    const today = new Date();
    return {
        from:
            period === "all"
                ? ""
                : localDate(
                      new Date(
                          today.getFullYear(),
                          today.getMonth() - Number(period) + 1,
                          1,
                      ),
                  ),
        to: localDate(today),
    };
}
function MonthlyChart({
    stream,
    from,
    to,
}: {
    stream: Row;
    from: string;
    to: string;
}) {
    const rows: Row[] = stream.monthly;
    const plot = useRef<SVGSVGElement>(null);
    const [width, setWidth] = useState(840);
    useEffect(() => {
        if (!plot.current) return;
        const observer = new ResizeObserver(([entry]) => {
            if (entry.contentRect.width)
                setWidth(Math.max(240, Math.round(entry.contentRect.width)));
        });
        observer.observe(plot.current);
        return () => observer.disconnect();
    }, [rows.length]);
    const start = width < 500 ? 42 : 56,
        end = width - 12;
    const [active, setActive] = useState<string | null>(null);
    const unit = `${stream.quantity_unit}/100 ${stream.distance_unit}`;
    const average = stream.average_consumption ?? stream.delivery_per_distance;
    if (!rows.length)
        return (
            <p className="overview-chart-empty">
                Pro zvolené období chybí úplné intervaly. Zkuste delší období
                nebo jiné médium.
            </p>
        );
    const first = monthIndex(from || rows[0].month);
    const last = Math.max(first, monthIndex(to || rows.at(-1)!.month));
    const values = rows.map((row) => Number(row.value));
    if (average !== null) values.push(Number(average));
    const low = Math.min(...values),
        high = Math.max(...values);
    const padding = Math.max((high - low) * 0.2, high * 0.06, 0.05);
    const minimum = Math.max(0, low - padding),
        maximum = high + padding;
    const x = (row: Row) =>
        first === last
            ? (start + end) / 2
            : start +
              ((monthIndex(row.month) - first) / (last - first)) *
                  (end - start);
    const y = (value: string | number) =>
        112 - ((Number(value) - minimum) / (maximum - minimum)) * 100;
    const groups: Row[][] = [];
    rows.forEach((row, i) => {
        if (!i || monthIndex(row.month) - monthIndex(rows[i - 1].month) > 1)
            groups.push([]);
        groups[groups.length - 1].push(row);
    });
    const visible = rows.find((row) => row.month === active);
    const ticks = Array.from(
        new Set(
            width < 480
                ? [first, last]
                : [first, Math.round((first + last) / 2), last],
        ),
    );
    return (
        <>
            <div className="overview-chart-legend">
                <span className="overview-chart-dot" />
                {stream.name}
                <span className="overview-chart-dash" />
                Vážený průměr {average === null ? "—" : number(average)} {unit}
            </div>
            <svg
                className="overview-chart-svg"
                ref={plot}
                viewBox={`0 0 ${width} 140`}
                role="group"
                aria-label={`Měsíční ${stream.method === "delivery_only" ? "dodávky na vzdálenost" : "spotřeba"} v ${unit}. Přesné údaje jsou v tabulce.`}
            >
                {[0, 1, 2, 3, 4].map((tick) => {
                    const value = minimum + ((maximum - minimum) * tick) / 4;
                    return (
                        <g key={tick}>
                            <line
                                x1={start}
                                x2={end}
                                y1={y(value)}
                                y2={y(value)}
                                stroke="#d8e1db"
                            />
                            <text
                                x={start - 6}
                                y={y(value) + 4}
                                textAnchor="end"
                            >
                                {value.toLocaleString("cs-CZ", {
                                    maximumFractionDigits: 2,
                                })}
                            </text>
                        </g>
                    );
                })}
                {groups.map((group) => {
                    const line = group
                        .map(
                            (row, i) =>
                                `${i ? "L" : "M"}${x(row)},${y(row.value)}`,
                        )
                        .join(" ");
                    return (
                        <g key={group[0].month}>
                            {group.length > 1 && (
                                <path
                                    d={`${line} L${x(group.at(-1)!)},112 L${x(group[0])},112 Z`}
                                    fill="#087948"
                                    fillOpacity=".1"
                                />
                            )}
                            <path
                                d={line}
                                fill="none"
                                stroke="#087948"
                                strokeWidth="2"
                            />
                        </g>
                    );
                })}
                {average !== null && (
                    <line
                        x1={start}
                        x2={end}
                        y1={y(average)}
                        y2={y(average)}
                        stroke="#62776f"
                        strokeDasharray="7 6"
                        strokeWidth="1.5"
                    />
                )}
                {rows.map((row) => {
                    const description = `${monthLabel(row.month)}: ${number(row.value)} ${unit}; ${row.interval_count} intervalů; vzdálenost ${number(row.distance)} ${stream.distance_unit}`;
                    return (
                        <g key={row.month}>
                            <circle
                                className="overview-chart-point"
                                cx={x(row)}
                                cy={y(row.value)}
                                r="12"
                                fill="transparent"
                                tabIndex={0}
                                role="button"
                                aria-label={description}
                                onPointerEnter={() => setActive(row.month)}
                                onPointerLeave={() => setActive(null)}
                                onFocus={() => setActive(row.month)}
                                onBlur={() => setActive(null)}
                                onClick={() => setActive(row.month)}
                                onKeyDown={(event) => {
                                    if (
                                        event.key === "Enter" ||
                                        event.key === " "
                                    ) {
                                        event.preventDefault();
                                        setActive(row.month);
                                    }
                                    if (event.key === "Escape") setActive(null);
                                }}
                            >
                                <title>{description}</title>
                            </circle>
                            <circle
                                cx={x(row)}
                                cy={y(row.value)}
                                r="3.8"
                                fill="white"
                                stroke="#087948"
                                strokeWidth="2"
                                pointerEvents="none"
                            />
                        </g>
                    );
                })}
                {ticks.map((tick) => {
                    const month = `${Math.floor(tick / 12)}-${String((tick % 12) + 1).padStart(2, "0")}`;
                    return (
                        <text
                            key={tick}
                            x={
                                first === last
                                    ? (start + end) / 2
                                    : start +
                                      ((tick - first) / (last - first)) *
                                          (end - start)
                            }
                            y="134"
                            textAnchor={
                                first === last
                                    ? "middle"
                                    : tick === last
                                      ? "end"
                                      : tick === first
                                        ? "start"
                                        : "middle"
                            }
                        >
                            {monthLabel(month, true)}
                        </text>
                    );
                })}
            </svg>
            {visible && (
                <p className="overview-chart-tooltip" role="status">
                    {monthLabel(visible.month)}:{" "}
                    <strong>
                        {number(visible.value)} {unit}
                    </strong>{" "}
                    · {visible.interval_count} intervalů ·{" "}
                    {number(visible.distance)} {stream.distance_unit}
                </p>
            )}
            <details className="overview-chart-data">
                <summary>Data a pravidla grafu</summary>
                <p>
                    Započítány jsou celé úplné intervaly uvnitř období, podle
                    měsíce uzavření. Vážený průměr = 100 × součet množství /
                    součet vzdáleností. Měsíce bez dat se nespojují.
                </p>
                <div className="overview-chart-table">
                    <table>
                        <thead>
                            <tr>
                                <th>Měsíc uzavření</th>
                                <th>{unit}</th>
                                <th>Vzdálenost ({stream.distance_unit})</th>
                                <th>Intervaly</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => (
                                <tr key={row.month}>
                                    <td>{monthLabel(row.month)}</td>
                                    <td>{number(row.value)}</td>
                                    <td>{number(row.distance)}</td>
                                    <td>{row.interval_count}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </details>
        </>
    );
}

export function OverviewChart({
    vehicle,
    api,
    onAnalytics,
    onDetail,
    refreshKey = 0,
}: {
    vehicle: Row;
    api: (path: string) => Promise<any>;
    onAnalytics: (filters: OverviewAnalyticsFilters) => void;
    onDetail: () => void;
    refreshKey?: number;
}) {
    const [period, setPeriod] = useState<Period>("12");
    const [streamId, setStreamId] = useState("");
    const [streams, setStreams] = useState<Row[] | null>(null);
    const [report, setReport] = useState<Row | null>(null);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(true);
    const [retry, setRetry] = useState(0);
    const version = useRef(0);
    const dates = range(period);
    useEffect(() => {
        let cancelled = false;
        setStreams(null);
        setBusy(true);
        setError("");
        api(`/vehicles/${vehicle.id}/analytics`)
            .then((data) => {
                if (cancelled) return;
                setStreams(data.streams);
                setStreamId((previous) =>
                    data.streams.some(
                        (stream: Row) => String(stream.id) === previous,
                    )
                        ? previous
                        : String(
                              (
                                  data.streams.find(
                                      (stream: Row) =>
                                          stream.is_active &&
                                          stream.method === "full_to_full",
                                  ) ??
                                  data.streams.find(
                                      (stream: Row) => stream.sample_count > 0,
                                  ) ??
                                  data.streams[0]
                              )?.id ?? "",
                          ),
                );
                if (!data.streams.length) setBusy(false);
            })
            .catch((failure) => {
                if (!cancelled) {
                    setError(failure.message);
                    setBusy(false);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [vehicle.id, refreshKey, retry]);
    useEffect(() => {
        const request = ++version.current;
        setReport(null);
        if (!streams?.length || !streamId) return;
        setBusy(true);
        setError("");
        const filters = { ...dates, energy_stream_id: streamId };
        api(`/vehicles/${vehicle.id}/analytics?${new URLSearchParams(filters)}`)
            .then((data) => {
                if (request === version.current) setReport(data);
            })
            .catch((failure) => {
                if (request === version.current) setError(failure.message);
            })
            .finally(() => {
                if (request === version.current) setBusy(false);
            });
        return () => {
            version.current++;
        };
    }, [vehicle.id, streams, streamId, dates.from, dates.to]);
    const stream = report?.streams.find(
        (item: Row) => String(item.id) === streamId,
    );
    const formatDate = (date: string) =>
        new Date(`${date}T12:00:00`).toLocaleDateString("cs-CZ");
    return (
        <section className="overview-chart" aria-label="Vývoj spotřeby">
            <div className="overview-chart-heading">
                <h2>Vývoj spotřeby</h2>
                <button
                    className="overview-chart-link"
                    type="button"
                    onClick={onDetail}
                >
                    Detail spotřeby
                </button>
                <div className="overview-chart-controls">
                    {streams && streams.length > 1 && (
                        <label>
                            <span className="overview-chart-sr">
                                Médium grafu
                            </span>
                            <select
                                value={streamId}
                                onChange={(event) =>
                                    setStreamId(event.target.value)
                                }
                            >
                                {streams.map((item) => (
                                    <option key={item.id} value={item.id}>
                                        {item.name}
                                        {item.is_active ? "" : " (neaktivní)"}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                    <label>
                        <span className="overview-chart-sr">Období grafu</span>
                        <select
                            value={period}
                            onChange={(event) =>
                                setPeriod(event.target.value as Period)
                            }
                        >
                            <option value="12">Posledních 12 měsíců</option>
                            <option value="6">Posledních 6 měsíců</option>
                            <option value="all">Celá historie</option>
                        </select>
                    </label>
                </div>
            </div>
            <p className="overview-chart-range">
                {dates.from
                    ? `${formatDate(dates.from)} – ${formatDate(dates.to)}`
                    : `Celá historie do ${formatDate(dates.to)}`}
                {stream &&
                    ` · ${stream.quantity_unit}/100 ${stream.distance_unit}`}
            </p>
            {stream?.method === "delivery_only" && (
                <p className="overview-chart-note">
                    {stream.name}: dodávky na vzdálenost; nejde o měření
                    skutečné spotřeby.
                </p>
            )}
            {error ? (
                <p role="alert">
                    {error}{" "}
                    <button
                        type="button"
                        onClick={() => {
                            setBusy(true);
                            setRetry((value) => value + 1);
                        }}
                    >
                        Zkusit znovu
                    </button>
                </p>
            ) : busy ? (
                <p className="overview-chart-empty" role="status">
                    Načítání grafu…
                </p>
            ) : stream ? (
                <MonthlyChart
                    key={`${streamId}-${period}`}
                    stream={stream}
                    {...dates}
                />
            ) : (
                <p className="overview-chart-empty">
                    Vozidlo nemá evidované médium.
                </p>
            )}
            <div className="overview-chart-footer">
                <button
                    className="overview-chart-link"
                    type="button"
                    disabled={!streamId}
                    onClick={() =>
                        onAnalytics({ ...dates, energy_stream_id: streamId })
                    }
                >
                    Otevřít Analytiku →
                </button>
            </div>
        </section>
    );
}
