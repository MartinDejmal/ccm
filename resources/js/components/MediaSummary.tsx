import { useEffect, useState } from "react";
import "./MediaSummary.css";

type Stream = {
    id: string;
    name: string;
    medium_group: string;
    quantity_unit: string;
    method: string;
    is_active: boolean;
    interval_count: number;
    average_consumption: string | null;
    delivery_per_distance: string | null;
    accounted_distance: string;
    accounted_quantity: string;
    costs: { currency_code: string; amount: string }[];
};
type Report = { vehicle_id: string; distance_unit: string; streams: Stream[] };
type Props = {
    vehicle: Record<string, any>;
    api: (
        path: string,
        method?: string,
        data?: Record<string, any> | FormData,
    ) => Promise<any>;
};
// Format decimal strings without conversion to binary floats or loss of stored precision.
function decimal(value: string) {
    const [whole, fraction = ""] = value.split(".");
    const rest = fraction.replace(/0+$/, "");
    return (
        whole.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f") +
        (rest ? `,${rest}` : "")
    );
}
function MediumIcon({ group }: { group: string }) {
    return (
        <svg
            className={`media-summary-icon ${group === "additive" ? "is-additive" : ""}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
        >
            {group === "additive" ? (
                <path d="M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13Z" />
            ) : group === "electricity" ? (
                <path d="m14 2-9 12h6l-1 8 9-12h-6l1-8Z" />
            ) : (
                <>
                    <path d="M4 21V4a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v17M2 21h15M6 5h7v6H6z" />
                    <path d="m16 4 4 4v10a2 2 0 0 1-4 0v-5h-1M18 6v4h2" />
                </>
            )}
        </svg>
    );
}
export function MediaSummary({ vehicle, api }: Props) {
    const [result, setResult] = useState<Report | null>(null);
    const [error, setError] = useState("");
    const [retry, setRetry] = useState(0);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        let current = true;
        setResult(null);
        setError("");
        setLoading(true);
        api(`/vehicles/${vehicle.id}/media-summary`)
            .then((data: Report) => {
                if (current && data.vehicle_id === vehicle.id) setResult(data);
            })
            .catch((e: Error) => {
                if (current)
                    setError(e.message || "Nepodařilo se načíst souhrn médií.");
            })
            .finally(() => {
                if (current) setLoading(false);
            });
        return () => {
            current = false;
        };
    }, [vehicle.id, retry]);
    const report = result?.vehicle_id === vehicle.id ? result : null;
    return (
        <section
            className="media-summary"
            aria-label="Souhrn médií za celou historii"
            aria-busy={loading}
        >
            <div className="media-summary-heading">
                <h2>Souhrn médií</h2>
                <span>Celá historie</span>
            </div>
            {loading && (
                <p className="media-summary-state" role="status">
                    Načítání souhrnu médií…
                </p>
            )}
            {error && (
                <div className="media-summary-state" role="alert">
                    <p>Souhrn médií se nepodařilo načíst. {error}</p>
                    <button type="button" onClick={() => setRetry(retry + 1)}>
                        Zkusit znovu
                    </button>
                </div>
            )}
            {report && (
                <>
                    {report.streams.length === 0 ? (
                        <p className="media-summary-state">
                            Zatím nejsou evidována žádná média.
                        </p>
                    ) : (
                        <table>
                            <caption className="media-summary-sr">
                                Souhrn jednotlivých médií za celou historii
                                vozidla
                            </caption>
                            <thead>
                                <tr>
                                    <th scope="col">Médium</th>
                                    <th scope="col">
                                        Na 100 {report.distance_unit}
                                    </th>
                                    <th scope="col">Vzdálenost</th>
                                    <th scope="col">Množství</th>
                                    <th scope="col">Náklady</th>
                                </tr>
                            </thead>
                            <tbody>
                                {report.streams.map((stream) => {
                                    const available = stream.interval_count > 0;
                                    const rate =
                                        stream.method === "delivery_only"
                                            ? stream.delivery_per_distance
                                            : stream.average_consumption;
                                    const unavailable =
                                        "Chybí úplný platný interval mezi doloženými odečty.";
                                    return (
                                        <tr key={stream.id}>
                                            <th scope="row">
                                                <div className="media-summary-name">
                                                    <MediumIcon
                                                        group={
                                                            stream.medium_group
                                                        }
                                                    />
                                                    <div>
                                                        {stream.name}
                                                        {!stream.is_active && (
                                                            <small>
                                                                Neaktivní
                                                            </small>
                                                        )}
                                                        {stream.method ===
                                                            "delivery_only" && (
                                                            <small>
                                                                Dodávky na
                                                                vzdálenost
                                                            </small>
                                                        )}
                                                    </div>
                                                </div>
                                                {!available && (
                                                    <small className="media-summary-unavailable">
                                                        {unavailable}
                                                    </small>
                                                )}
                                            </th>
                                            <td
                                                data-label={`Na 100 ${report.distance_unit}`}
                                            >
                                                <strong
                                                    title={
                                                        rate
                                                            ? `${decimal(rate)} ${stream.quantity_unit}/100 ${report.distance_unit}`
                                                            : unavailable
                                                    }
                                                >
                                                    {available && rate != null
                                                        ? `${decimal(rate)} ${stream.quantity_unit}`
                                                        : "—"}
                                                </strong>
                                            </td>
                                            <td data-label="Vzdálenost">
                                                <span
                                                    title={
                                                        available
                                                            ? undefined
                                                            : unavailable
                                                    }
                                                >
                                                    {available
                                                        ? `${decimal(stream.accounted_distance)} ${report.distance_unit}`
                                                        : "—"}
                                                </span>
                                            </td>
                                            <td data-label="Množství">
                                                <span
                                                    title={
                                                        available
                                                            ? undefined
                                                            : unavailable
                                                    }
                                                >
                                                    {available
                                                        ? `${decimal(stream.accounted_quantity)} ${stream.quantity_unit}`
                                                        : "—"}
                                                </span>
                                            </td>
                                            <td
                                                data-label="Náklady"
                                                className="media-summary-cost"
                                            >
                                                {stream.costs.length ? (
                                                    stream.costs.map((cost) => (
                                                        <strong
                                                            key={
                                                                cost.currency_code
                                                            }
                                                        >
                                                            {decimal(
                                                                cost.amount,
                                                            )}{" "}
                                                            {cost.currency_code ===
                                                            "CZK"
                                                                ? "Kč"
                                                                : cost.currency_code}
                                                        </strong>
                                                    ))
                                                ) : (
                                                    <span title="Žádné evidované nákupy média.">
                                                        —
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                    <details className="media-summary-note">
                        <summary>Jak se počítají hodnoty?</summary>
                        Vzdálenost a množství zahrnují pouze úplné platné
                        intervaly. Náklady zahrnují všechny nákupy média včetně
                        první a neuzavřené nádrže, po vratkách, odděleně podle
                        měny. Dodávky na vzdálenost nejsou měřenou spotřebou.
                        Vzdálenosti různých médií se nesčítají.
                    </details>
                </>
            )}
        </section>
    );
}
