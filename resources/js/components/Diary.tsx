import { Fragment, useEffect, useRef, useState } from "react";
import "../../css/diary.css";
export type Row = Record<string, any>;
type Props = { vehicle: Row; api: (path: string) => Promise<any>; refreshKey: number; onEdit: (id: string) => void; onDelete: (entry: Row) => void; busy: boolean; filtersHost: HTMLElement | null; createdId: string };
const decimal = (v: string | null | undefined) => {
    if (v == null) return "—";
    const [whole, fraction = ""] = String(v).split(".");
    const rest = fraction.replace(/0+$/, "");
    return whole.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f") + (rest ? "," + rest : "");
};
const date = (v: string) => v.split("-").reverse().map(Number).join(". ");
const reasons: Record<string, string> = {
    full_anchor: "Výchozí plná nádrž; množství je mimo první interval.", delivery_anchor: "Výchozí odečet; množství je mimo první interval.",
    partial_fueling: "Částečné tankování čeká na plnou nádrž.", partial_in_complete_interval: "Započteno u následujícího uzavíracího tankování.",
    missing_anchor: "Chybí předchozí plná nádrž.", first_fueling: "První tankování zahajuje historii.", invalid_fueling: "Neplatné tankování přerušuje výpočet.",
    missing_odometer: "Chybí tachometr.", odometer_decrease: "Tachometr klesl.", zero_distance: "Nulová vzdálenost.", ambiguous_order: "Nejednoznačné pořadí tankování v tomto dni.",
    unit_mismatch: "Jednotky se neshodují.", medium_mismatch: "Palivo neodpovídá médiu.", history_gap: "Před tankováním chybí historie.", interrupted_interval: "Interval přerušuje chybějící či nepoužitelná historie.",
};
function Icon({kind}: {kind: string}) {
    const path = kind === "edit" ? "m4 16 1 4 4-1L20 8l-5-5L4 16m9-11 5 5" : kind === "delete" ? "m6 6 12 12M18 6 6 18" : kind === "additive" ? "M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13Z" : kind === "expense" ? "m14 4 3 3-4 4-3-3-7 7 4 4 7-7 3 3 4-4-1-6-3 3-3-3 3-3Z" : "M4 21V4h10v17M2 21h14M6 7h6v5H6Zm8 0 4 3v7a2 2 0 0 0 4 0v-6l-3-3";
    return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={path}/></svg>;
}
export function Diary({vehicle, api, refreshKey, onEdit, onDelete, busy}: Props) {
    const [kind, setKind] = useState("");
    const [direction, setDirection] = useState("desc");
    const [page, setPage] = useState(1);
    const [report, setReport] = useState<Row | null>(null);
    const [expanded, setExpanded] = useState<string[]>([]);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [retry, setRetry] = useState(0);
    const version = useRef(0);
    useEffect(() => { setKind(""); setDirection("desc"); setPage(1); setReport(null); setExpanded([]); }, [vehicle.id]);
    useEffect(() => {
        const n = ++version.current;
        setLoading(true); setError("");
        api(`/vehicles/${vehicle.id}/diary?${new URLSearchParams({kind, direction, page: String(page)})}`)
            .then(d => { if (version.current === n) { setReport({...d, vehicle_id: vehicle.id}); if (d.current_page !== page) setPage(d.current_page); } })
            .catch(e => { if (version.current === n) setError(e.message); })
            .finally(() => { if (version.current === n) setLoading(false); });
        return () => { version.current++; };
    }, [vehicle.id, kind, direction, page, refreshKey, retry]);
    const current = report?.vehicle_id === vehicle.id ? report : null;
    return <section className="diary" aria-label="Deník vozidla" aria-busy={loading}>
        <header className="diary-heading"><h2>Deník vozidla</h2><div className="diary-tabs" aria-label="Druh záznamů">{[["", "Vše"], ["fueling", "Tankování"], ["expense", "Výdaje"]].map(([value,label]) => <button key={value} type="button" aria-pressed={kind===value} onClick={() => {setKind(value);setPage(1);}}>{label}</button>)}</div></header>
        {error && <p role="alert">{error} <button type="button" onClick={() => setRetry(retry+1)}>Zkusit znovu</button></p>}
        {loading && !current && <p role="status">Načítání deníku…</p>}
        {current && <><table className="diary-table"><thead><tr><th aria-sort={direction === "desc" ? "descending" : "ascending"}><button type="button" className="diary-sort" onClick={() => {setDirection(direction === "desc" ? "asc" : "desc");setPage(1);}}>Datum {direction === "desc" ? "⌄" : "⌃"}</button></th><th>Tachometr</th><th>Typ záznamu</th><th>Množství</th><th>Na 100 {vehicle.distance_unit}</th><th>Částka</th><th><span className="diary-action-label">Akce</span></th></tr></thead><tbody>
            {current.data.map((row: Row) => {
                const open = expanded.includes(row.id), c = row.consumption;
                const rate = c?.computed_consumption ?? c?.delivery_per_distance;
                const explanation = row.kind === "expense" ? "Pro výdaj se spotřeba nepočítá." : reasons[c?.reason] ?? "Chybí úplný použitelný interval. Podrobnosti ve Spotřebě.";
                return <Fragment key={row.id}><tr className={open ? "is-expanded" : ""}><td><button className="diary-expand" type="button" aria-expanded={open} aria-controls={`diary-detail-${row.id}`} onClick={() => setExpanded(open ? expanded.filter(id => id !== row.id) : [...expanded,row.id])}><span aria-hidden="true">{open ? "⌄" : "›"}</span> {date(row.occurred_on)}<span className="diary-sr"> · podrobnosti záznamu</span></button></td><td className="diary-extra">{decimal(row.odometer)} {row.odometer == null ? "" : vehicle.distance_unit}</td><td className="diary-type"><Icon kind={row.kind === "expense" ? "expense" : row.medium_group}/><span>{row.kind === "expense" ? row.expense_label : row.stream_name}<small>{row.kind === "fueling" ? row.fuel_name : ""}</small></span></td><td className="diary-extra">{decimal(row.quantity)} {row.quantity_unit}</td><td className="diary-extra"><span title={rate == null ? explanation : c?.delivery_per_distance ? "Dodávka na vzdálenost, nejde o měřenou spotřebu." : "Úplný interval plná–plná."}>{decimal(rate)} {rate == null ? "" : row.quantity_unit}{c?.delivery_per_distance != null && " †"}</span></td><td className="diary-amount">{decimal(row.amount)} {row.currency_code === "CZK" ? "Kč" : row.currency_code}</td><td className="diary-actions"><button className="diary-edit" aria-label={`Upravit záznam ${date(row.occurred_on)}`} disabled={busy || !!vehicle.archived_at} onClick={() => onEdit(row.id)}><Icon kind="edit"/></button><button className="diary-delete" aria-label={`Vyřadit záznam ${date(row.occurred_on)}`} disabled={busy || !!vehicle.archived_at} onClick={() => onDelete(row)}><Icon kind="delete"/></button></td></tr>
                {open && <tr id={`diary-detail-${row.id}`} className="diary-detail"><td colSpan={7}><dl><div><dt>Tachometr</dt><dd>{decimal(row.odometer)} {vehicle.distance_unit}</dd></div><div><dt>Množství</dt><dd>{decimal(row.quantity)} {row.quantity_unit}</dd></div><div><dt>Na 100 {vehicle.distance_unit}</dt><dd>{decimal(rate)} {rate == null ? explanation : `${row.quantity_unit}${c?.delivery_per_distance != null ? " · Dodávka na vzdálenost, nikoli měřená spotřeba." : " · Úplný interval plná–plná."}`}</dd></div><div><dt>Poznámka</dt><dd>{row.note || "Bez poznámky"}</dd></div><div><dt>Původ</dt><dd>{row.import_batch_id ? `Import CSV: ${row.original_filename} · dávka ${row.import_batch_id} · řádek ${row.import_row_id}` : "Ruční záznam"}</dd></div></dl></td></tr>}
                </Fragment>;
            })}
        </tbody></table>{!current.total && <p className="diary-empty">V deníku zatím nejsou žádné odpovídající záznamy.</p>}
        <footer className="diary-footer"><span>{current.from}–{current.to} z {current.total} záznamů</span><nav aria-label="Stránkování deníku"><button disabled={loading || current.current_page <= 1} onClick={() => setPage(current.current_page-1)} aria-label="Předchozí stránka">‹</button><span>{current.current_page} / {current.last_page}</span><button disabled={loading || current.current_page >= current.last_page} onClick={() => setPage(current.current_page+1)} aria-label="Další stránka">›</button></nav></footer></>}
    </section>;
}
