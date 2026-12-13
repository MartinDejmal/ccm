import { FormEvent, Fragment, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "../../css/diary.css";
export type Row = Record<string, any>;
type Props = {
    vehicle: Row;
    api: (path: string) => Promise<any>;
    refreshKey: number;
    onEdit: (id: string) => void;
    onDelete: (entry: Row) => void;
    busy: boolean;
    filtersHost: HTMLElement | null;
    createdId: string;
};
const decimal = (v: string | null | undefined) => {
    if (v == null) return "—";
    const [whole, fraction = ""] = String(v).split(".");
    const rest = fraction.replace(/0+$/, "");
    return (
        whole.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f") +
        (rest ? "," + rest : "")
    );
};
const date = (v: string) => v.split("-").reverse().map(Number).join(". ");
const reasons: Record<string, string> = {
    full_anchor: "Výchozí plná nádrž; množství je mimo první interval.",
    delivery_anchor: "Výchozí odečet; množství je mimo první interval.",
    partial_fueling: "Částečné tankování čeká na plnou nádrž.",
    partial_in_complete_interval:
        "Započteno u následujícího uzavíracího tankování.",
    missing_anchor: "Chybí předchozí plná nádrž.",
    first_fueling: "První tankování zahajuje historii.",
    invalid_fueling: "Neplatné tankování přerušuje výpočet.",
    missing_odometer: "Chybí tachometr.",
    odometer_decrease: "Tachometr klesl.",
    zero_distance: "Nulová vzdálenost.",
    ambiguous_order: "Nejednoznačné pořadí tankování v tomto dni.",
    unit_mismatch: "Jednotky se neshodují.",
    medium_mismatch: "Palivo neodpovídá médiu.",
    history_gap: "Před tankováním chybí historie.",
    interrupted_interval:
        "Interval přerušuje chybějící či nepoužitelná historie.",
};
function Icon({ kind }: { kind: string }) {
    const path =
        kind === "edit"
            ? "m4 16 1 4 4-1L20 8l-5-5L4 16m9-11 5 5"
            : kind === "delete"
              ? "m6 6 12 12M18 6 6 18"
              : kind === "additive"
                ? "M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13Z"
                : kind === "expense"
                  ? "m14 4 3 3-4 4-3-3-7 7 4 4 7-7 3 3 4-4-1-6-3 3-3-3 3-3Z"
                  : "M4 21V4h10v17M2 21h14M6 7h6v5H6Zm8 0 4 3v7a2 2 0 0 0 4 0v-6l-3-3";
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d={path} />
        </svg>
    );
}
const emptyFilters = {
    search: "",
    from: "",
    to: "",
    currency: "",
    expense_type_id: "",
    fuel_sort_id: "",
};
export function Diary({
    vehicle,
    api,
    refreshKey,
    onEdit,
    onDelete,
    busy,
    filtersHost,
    createdId,
}: Props) {
    const [panelOpen, setPanelOpen] = useState(
        () => window.matchMedia("(min-width:1100px)").matches,
    );
    useEffect(() => {
        const media = window.matchMedia("(min-width:1100px)");
        const sync = () => setPanelOpen(media.matches);
        media.addEventListener("change", sync);
        return () => media.removeEventListener("change", sync);
    }, []);
    const [draft, setDraft] = useState(emptyFilters);
    const [filters, setFilters] = useState(emptyFilters);
    const [dateError, setDateError] = useState("");
    const [kind, setKind] = useState("");
    const [direction, setDirection] = useState("desc");
    const [page, setPage] = useState(1);
    const [report, setReport] = useState<Row | null>(null);
    const [expanded, setExpanded] = useState<string[]>([]);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [retry, setRetry] = useState(0);
    const version = useRef(0);
    useEffect(() => {
        setKind("");
        setDirection("desc");
        setPage(1);
        setReport(null);
        setExpanded([]);
        setDraft(emptyFilters);
        setFilters(emptyFilters);
        setDateError("");
    }, [vehicle.id]);
    useEffect(() => {
        const n = ++version.current;
        setLoading(true);
        setError("");
        api(
            `/vehicles/${vehicle.id}/diary?${new URLSearchParams({ ...filters, kind, direction, page: String(page), created_id: createdId || "" })}`,
        )
            .then((d) => {
                if (version.current === n) {
                    setReport({ ...d, vehicle_id: vehicle.id });
                    if (d.current_page !== page) setPage(d.current_page);
                }
            })
            .catch((e) => {
                if (version.current === n) setError(e.message);
            })
            .finally(() => {
                if (version.current === n) setLoading(false);
            });
        return () => {
            version.current++;
        };
    }, [
        vehicle.id,
        kind,
        direction,
        page,
        filters,
        refreshKey,
        retry,
        createdId,
    ]);
    const current = report?.vehicle_id === vehicle.id ? report : null;
    const active =
        Object.values(filters).filter(Boolean).length + (kind ? 1 : 0);
    function reset() {
        setDraft(emptyFilters);
        setFilters(emptyFilters);
        setKind("");
        setDirection("desc");
        setPage(1);
        setDateError("");
    }
    function apply(e: FormEvent) {
        e.preventDefault();
        if (draft.from && draft.to && draft.from > draft.to) {
            setDateError("Datum do nesmí předcházet datu od.");
            return;
        }
        setDateError("");
        setFilters({ ...draft, search: draft.search.trim() });
        setPage(1);
    }
    function changeKind(value: string) {
        setKind(value);
        setPage(1);
        const compatible = (f: typeof emptyFilters) => ({
            ...f,
            expense_type_id: value === "fueling" ? "" : f.expense_type_id,
            fuel_sort_id: value === "expense" ? "" : f.fuel_sort_id,
        });
        setDraft(compatible);
        setFilters(compatible);
    }
    const category = draft.expense_type_id
        ? `expense:${draft.expense_type_id}`
        : draft.fuel_sort_id
          ? `fuel:${draft.fuel_sort_id}`
          : "";
    const filterPanel = (
        <details
            className="diary-filters"
            open={panelOpen}
            onToggle={(e) => setPanelOpen(e.currentTarget.open)}
        >
            <summary>
                Filtry deníku{" "}
                <small>
                    {active ? `${active} aktivní · ` : ""}
                    {current?.total ?? "…"} záznamů
                </small>
            </summary>
            <form onSubmit={apply}>
                <label>
                    Hledat v poznámkách
                    <input
                        type="search"
                        value={draft.search}
                        maxLength={500}
                        placeholder="Hledat v poznámkách"
                        onChange={(e) =>
                            setDraft({ ...draft, search: e.target.value })
                        }
                    />
                </label>
                <div className="diary-date-fields">
                    <label>
                        Od
                        <input
                            type="date"
                            value={draft.from}
                            aria-invalid={!!dateError}
                            aria-describedby={
                                dateError ? "diary-date-error" : undefined
                            }
                            onChange={(e) =>
                                setDraft({ ...draft, from: e.target.value })
                            }
                        />
                    </label>
                    <label>
                        Do
                        <input
                            type="date"
                            value={draft.to}
                            aria-invalid={!!dateError}
                            aria-describedby={
                                dateError ? "diary-date-error" : undefined
                            }
                            onChange={(e) =>
                                setDraft({ ...draft, to: e.target.value })
                            }
                        />
                    </label>
                </div>
                {dateError && (
                    <p role="alert" id="diary-date-error">
                        {dateError}
                    </p>
                )}
                <label>
                    Kategorie / palivo
                    <select
                        value={category}
                        onChange={(e) => {
                            const [type, id] = e.target.value.split(":");
                            setDraft({
                                ...draft,
                                expense_type_id: type === "expense" ? id : "",
                                fuel_sort_id: type === "fuel" ? id : "",
                            });
                        }}
                    >
                        <option value="">Všechny kategorie a paliva</option>
                        {kind !== "fueling" && (
                            <optgroup label="Výdaje">
                                {current?.options.expenses.map((x: Row) => (
                                    <option
                                        key={x.id}
                                        value={`expense:${x.id}`}
                                    >
                                        {x.label}
                                    </option>
                                ))}
                            </optgroup>
                        )}
                        {kind !== "expense" && (
                            <optgroup label="Paliva">
                                {current?.options.fuels.map((x: Row) => (
                                    <option key={x.id} value={`fuel:${x.id}`}>
                                        {x.name}
                                    </option>
                                ))}
                            </optgroup>
                        )}
                    </select>
                </label>
                <label>
                    Měna
                    <select
                        value={draft.currency}
                        onChange={(e) =>
                            setDraft({ ...draft, currency: e.target.value })
                        }
                    >
                        <option value="">Všechny měny</option>
                        {current?.options.currencies.map((code: string) => (
                            <option key={code}>{code}</option>
                        ))}
                    </select>
                </label>
                <button type="submit">Použít filtry</button>
                <button type="button" className="diary-reset" onClick={reset}>
                    Zrušit filtry
                </button>
            </form>
        </details>
    );
    return (
        <>
            <>
                {filtersHost
                    ? createPortal(filterPanel, filtersHost)
                    : filterPanel}
            </>
            <section
                className="diary"
                aria-label="Deník vozidla"
                aria-busy={loading}
            >
                <div className="diary-heading">
                    <h2>Deník vozidla</h2>
                    <div className="diary-tabs" aria-label="Druh záznamů">
                        {[
                            ["", "Vše"],
                            ["fueling", "Tankování"],
                            ["expense", "Výdaje"],
                        ].map(([value, label]) => (
                            <button
                                key={value}
                                type="button"
                                aria-pressed={kind === value}
                                onClick={() => {
                                    changeKind(value);
                                }}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>
                <p className="diary-filter-status" role="status">
                    {active
                        ? `Aktivní filtry (${active}): ${[kind === "fueling" ? "Tankování" : kind === "expense" ? "Výdaje" : "", filters.search && `„${filters.search}“`, filters.from && `od ${date(filters.from)}`, filters.to && `do ${date(filters.to)}`, filters.currency, filters.expense_type_id && current?.options.expenses.find((x: Row) => String(x.id) === filters.expense_type_id)?.label, filters.fuel_sort_id && current?.options.fuels.find((x: Row) => String(x.id) === filters.fuel_sort_id)?.name].filter(Boolean).join(" · ")}`
                        : "Všechny záznamy"}{" "}
                    · {current?.total ?? "…"} výsledků
                </p>
                {createdId && current?.created_visible === false && (
                    <p role="status" className="diary-saved">
                        Záznam byl uložen. Aktivní filtry jej skrývají.{" "}
                        <button onClick={reset}>Zrušit filtry</button>
                    </p>
                )}
                {error && (
                    <p role="alert">
                        {error}{" "}
                        <button
                            type="button"
                            onClick={() => setRetry(retry + 1)}
                        >
                            Zkusit znovu
                        </button>
                    </p>
                )}
                {loading && !current && <p role="status">Načítání deníku…</p>}
                {current && (
                    <>
                        <table className="diary-table">
                            <thead>
                                <tr>
                                    <th
                                        aria-sort={
                                            direction === "desc"
                                                ? "descending"
                                                : "ascending"
                                        }
                                    >
                                        <button
                                            type="button"
                                            className="diary-sort"
                                            onClick={() => {
                                                setDirection(
                                                    direction === "desc"
                                                        ? "asc"
                                                        : "desc",
                                                );
                                                setPage(1);
                                            }}
                                        >
                                            Datum{" "}
                                            {direction === "desc" ? "⌄" : "⌃"}
                                        </button>
                                    </th>
                                    <th>Tachometr</th>
                                    <th>Typ záznamu</th>
                                    <th>Množství</th>
                                    <th>Na 100 {vehicle.distance_unit}</th>
                                    <th>Částka</th>
                                    <th>
                                        <span className="diary-action-label">
                                            Akce
                                        </span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {current.data.map((row: Row) => {
                                    const open = expanded.includes(row.id),
                                        c = row.consumption;
                                    const rate =
                                        c?.computed_consumption ??
                                        c?.delivery_per_distance;
                                    const explanation =
                                        row.kind === "expense"
                                            ? "Pro výdaj se spotřeba nepočítá."
                                            : (reasons[c?.reason] ??
                                              "Chybí úplný použitelný interval. Podrobnosti ve Spotřebě.");
                                    return (
                                        <Fragment key={row.id}>
                                            <tr
                                                className={
                                                    open ? "is-expanded" : ""
                                                }
                                            >
                                                <td>
                                                    <button
                                                        className="diary-expand"
                                                        type="button"
                                                        aria-expanded={open}
                                                        aria-controls={`diary-detail-${row.id}`}
                                                        onClick={() =>
                                                            setExpanded(
                                                                open
                                                                    ? expanded.filter(
                                                                          (
                                                                              id,
                                                                          ) =>
                                                                              id !==
                                                                              row.id,
                                                                      )
                                                                    : [
                                                                          ...expanded,
                                                                          row.id,
                                                                      ],
                                                            )
                                                        }
                                                    >
                                                        <span aria-hidden="true">
                                                            {open ? "⌄" : "›"}
                                                        </span>{" "}
                                                        {date(row.occurred_on)}
                                                        <span className="diary-sr">
                                                            {" "}
                                                            · podrobnosti
                                                            záznamu
                                                        </span>
                                                    </button>
                                                </td>
                                                <td className="diary-extra">
                                                    {decimal(row.odometer)}{" "}
                                                    {row.odometer == null
                                                        ? ""
                                                        : vehicle.distance_unit}
                                                </td>
                                                <td className="diary-type">
                                                    <Icon
                                                        kind={
                                                            row.kind ===
                                                            "expense"
                                                                ? "expense"
                                                                : row.medium_group
                                                        }
                                                    />
                                                    <span>
                                                        {row.kind === "expense"
                                                            ? row.expense_label
                                                            : row.stream_name}
                                                        <small>
                                                            {row.kind ===
                                                                "fueling" &&
                                                            row.fuel_name !==
                                                                row.stream_name
                                                                ? row.fuel_name
                                                                : ""}
                                                        </small>
                                                    </span>
                                                </td>
                                                <td className="diary-extra">
                                                    {decimal(row.quantity)}{" "}
                                                    {row.quantity_unit}
                                                </td>
                                                <td className="diary-extra">
                                                    <span
                                                        title={
                                                            rate == null
                                                                ? explanation
                                                                : c?.delivery_per_distance
                                                                  ? "Dodávka na vzdálenost, nejde o měřenou spotřebu."
                                                                  : "Úplný interval plná–plná."
                                                        }
                                                    >
                                                        {decimal(rate)}{" "}
                                                        {rate == null
                                                            ? ""
                                                            : row.quantity_unit}
                                                        {c?.delivery_per_distance !=
                                                            null && " †"}
                                                    </span>
                                                </td>
                                                <td className="diary-amount">
                                                    {decimal(row.amount)}{" "}
                                                    {row.currency_code === "CZK"
                                                        ? "Kč"
                                                        : row.currency_code}
                                                </td>
                                                <td className="diary-actions">
                                                    <button
                                                        className="diary-edit"
                                                        aria-label={`Upravit záznam ${date(row.occurred_on)}`}
                                                        disabled={
                                                            busy ||
                                                            !!vehicle.archived_at
                                                        }
                                                        onClick={() =>
                                                            onEdit(row.id)
                                                        }
                                                    >
                                                        <Icon kind="edit" />
                                                    </button>
                                                    <button
                                                        className="diary-delete"
                                                        aria-label={`Vyřadit záznam ${date(row.occurred_on)}`}
                                                        disabled={
                                                            busy ||
                                                            !!vehicle.archived_at
                                                        }
                                                        onClick={() =>
                                                            onDelete(row)
                                                        }
                                                    >
                                                        <Icon kind="delete" />
                                                    </button>
                                                </td>
                                            </tr>
                                            {open && (
                                                <tr
                                                    id={`diary-detail-${row.id}`}
                                                    className="diary-detail"
                                                >
                                                    <td colSpan={7}>
                                                        <dl>
                                                            <div>
                                                                <dt>
                                                                    Tachometr
                                                                </dt>
                                                                <dd>
                                                                    {decimal(
                                                                        row.odometer,
                                                                    )}{" "}
                                                                    {
                                                                        vehicle.distance_unit
                                                                    }
                                                                </dd>
                                                            </div>
                                                            <div>
                                                                <dt>
                                                                    Množství
                                                                </dt>
                                                                <dd>
                                                                    {decimal(
                                                                        row.quantity,
                                                                    )}{" "}
                                                                    {
                                                                        row.quantity_unit
                                                                    }
                                                                </dd>
                                                            </div>
                                                            <div>
                                                                <dt>
                                                                    Na 100{" "}
                                                                    {
                                                                        vehicle.distance_unit
                                                                    }
                                                                </dt>
                                                                <dd>
                                                                    {decimal(
                                                                        rate,
                                                                    )}{" "}
                                                                    {rate ==
                                                                    null
                                                                        ? explanation
                                                                        : `${row.quantity_unit}${c?.delivery_per_distance != null ? " · Dodávka na vzdálenost, nikoli měřená spotřeba." : " · Úplný interval plná–plná."}`}
                                                                </dd>
                                                            </div>
                                                            <div>
                                                                <dt>
                                                                    Poznámka
                                                                </dt>
                                                                <dd>
                                                                    {row.note ||
                                                                        "Bez poznámky"}
                                                                </dd>
                                                            </div>
                                                            <div>
                                                                <dt>Původ</dt>
                                                                <dd>
                                                                    {row.import_batch_id
                                                                        ? `Import CSV: ${row.original_filename} · dávka ${row.import_batch_id} · řádek ${row.import_row_id}`
                                                                        : "Ruční záznam"}
                                                                </dd>
                                                            </div>
                                                        </dl>
                                                    </td>
                                                </tr>
                                            )}
                                        </Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                        {!current.total && (
                            <p className="diary-empty">
                                V deníku zatím nejsou žádné odpovídající
                                záznamy.{" "}
                                <button onClick={reset}>Zrušit filtry</button>
                            </p>
                        )}
                        <div
                            className="diary-totals"
                            aria-label="Součty deníku po měnách"
                        >
                            {current.totals.map((t: Row) => (
                                <span key={t.currency_code}>
                                    Celkem:{" "}
                                    <strong>
                                        {decimal(t.total)}{" "}
                                        {t.currency_code === "CZK"
                                            ? "Kč"
                                            : t.currency_code}
                                    </strong>
                                </span>
                            ))}
                        </div>
                        <footer className="diary-footer">
                            <span>
                                {current.from}–{current.to} z {current.total}{" "}
                                záznamů
                            </span>
                            <nav aria-label="Stránkování deníku">
                                <button
                                    disabled={
                                        loading || current.current_page <= 1
                                    }
                                    onClick={() =>
                                        setPage(current.current_page - 1)
                                    }
                                    aria-label="Předchozí stránka"
                                >
                                    ‹
                                </button>
                                <span>
                                    {current.current_page} / {current.last_page}
                                </span>
                                <button
                                    disabled={
                                        loading ||
                                        current.current_page >=
                                            current.last_page
                                    }
                                    onClick={() =>
                                        setPage(current.current_page + 1)
                                    }
                                    aria-label="Další stránka"
                                >
                                    ›
                                </button>
                            </nav>
                        </footer>
                    </>
                )}
            </section>
        </>
    );
}
