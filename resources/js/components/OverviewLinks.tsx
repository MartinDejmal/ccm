import { useEffect, useState } from "react";
import "../../css/overview-links.css";

type Row = Record<string, any>;
type Api = (path: string, method?: string, data?: Row) => Promise<any>;

function localDay() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function dateLabel(value: string) {
    const [year, month, day] = value.slice(0, 10).split("-");
    return `${Number(day)}. ${Number(month)}. ${year}`;
}

export function NextPayment({
    vehicle,
    api,
    onPlans,
}: {
    vehicle: Row;
    api: Api;
    onPlans: () => void;
}) {
    const [retry, setRetry] = useState(0);
    const [result, setResult] = useState<{
        vehicleId: string;
        plan: Row | null;
        error: string;
        loading: boolean;
    }>({ vehicleId: "", plan: null, error: "", loading: true });
    useEffect(() => {
        let current = true;
        let request = 0;
        const vehicleId = String(vehicle.id);
        async function load() {
            const version = ++request;
            setResult({ vehicleId, plan: null, error: "", loading: true });
            try {
                // The API orders all active plans by the unpaid due date and then ID.
                const response = await api(
                    `/vehicles/${vehicleId}/plans?status=active&page=1`,
                );
                if (current && request === version)
                    setResult({
                        vehicleId,
                        plan: response.data[0] ?? null,
                        error: "",
                        loading: false,
                    });
            } catch (error) {
                if (current && request === version)
                    setResult({
                        vehicleId,
                        plan: null,
                        error: (error as Error).message,
                        loading: false,
                    });
            }
        }
        load();
        window.addEventListener("focus", load);
        return () => {
            current = false;
            window.removeEventListener("focus", load);
        };
    }, [vehicle.id, api, retry]);
    const loading = result.vehicleId !== String(vehicle.id) || result.loading;
    const plan = loading ? null : result.plan;
    const due = plan?.next_due_on?.slice(0, 10);
    const status =
        due && due < localDay()
            ? "Po splatnosti"
            : due === localDay()
              ? "Dnes"
              : "";
    const amount = plan
        ? new Intl.NumberFormat("cs-CZ", {
              style: "currency",
              currency: plan.currency_code,
              minimumFractionDigits: 0,
              maximumFractionDigits: 4,
          }).format(Number(plan.estimated_amount))
        : "";
    return (
        <section
            className="overview-payment overview-side-card"
            aria-label="Nejbližší platba"
            aria-busy={loading}
        >
            <h2>Nejbližší platba</h2>
            <div className="overview-payment-content" aria-live="polite">
                {loading ? (
                    <p>Načítání platby…</p>
                ) : result.error ? (
                    <div role="alert">
                        <p>{result.error}</p>
                        <button
                            type="button"
                            className="overview-text-button"
                            onClick={() => setRetry(retry + 1)}
                        >
                            Zkusit znovu
                        </button>
                    </div>
                ) : plan ? (
                    <>
                        <div className="overview-payment-detail">
                            <svg
                                className="overview-side-icon"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.7"
                                aria-hidden="true"
                            >
                                <rect
                                    x="3"
                                    y="5"
                                    width="18"
                                    height="16"
                                    rx="2"
                                />
                                <path d="M7 2v6m10-6v6M3 11h18M7 15h2m3 0h2m3 0h1M7 18h2m3 0h2" />
                            </svg>
                            <div className="overview-payment-name">
                                <strong>{plan.name}</strong>
                                <time dateTime={due}>{dateLabel(due)}</time>
                                {status && (
                                    <span className="overview-payment-status">
                                        {status}
                                    </span>
                                )}
                            </div>
                            <strong
                                className="overview-payment-amount"
                                title={amount}
                            >
                                {amount}
                            </strong>
                        </div>
                        <p className="overview-payment-estimate">
                            Odhad · nezapočítává se do nákladů
                        </p>
                    </>
                ) : (
                    <p>Žádná plánovaná platba</p>
                )}
            </div>
            <button
                type="button"
                className="overview-text-button overview-plans-button"
                onClick={onPlans}
            >
                Všechny plány <span aria-hidden="true">→</span>
            </button>
        </section>
    );
}

export function VehicleLinks({
    vehicle,
    onEdit,
    onImport,
    onGarage,
}: {
    vehicle: Row;
    onEdit: () => void;
    onImport: () => void;
    onGarage: () => void;
}) {
    const archived = !!vehicle.archived_at;
    return (
        <section
            className="overview-management overview-side-card"
            aria-label="Správa vozidla"
        >
            <h2>Správa vozidla</h2>
            {archived && (
                <p className="overview-archive-note">
                    Archivované vozidlo je pouze pro čtení.
                </p>
            )}
            <button
                type="button"
                className="overview-management-link"
                onClick={onEdit}
                disabled={archived}
            >
                <svg
                    className="overview-side-icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    aria-hidden="true"
                >
                    <path d="m15 4 5 5M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14z" />
                </svg>
                Upravit vozidlo <span aria-hidden="true">›</span>
            </button>
            <button
                type="button"
                className="overview-management-link"
                onClick={onImport}
                disabled={archived}
            >
                <svg
                    className="overview-side-icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    aria-hidden="true"
                >
                    <path d="M12 2v14m-5-5 5 5 5-5M4 16v5h16v-5" />
                </svg>
                Import CSV <span aria-hidden="true">›</span>
            </button>
            <button
                type="button"
                className="overview-management-link"
                onClick={onGarage}
            >
                Moje garáž <span aria-hidden="true">›</span>
            </button>
        </section>
    );
}
