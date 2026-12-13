import { useEffect, useState } from "react";
import { VehicleImage } from "./Garage";
import "../../css/vehicle-card.css";

type Row = Record<string, any>;
type Odometer = {
    value: string | null;
    occurred_on: string | null;
    distance_unit: string;
    source: "event" | "initial" | "unknown";
    uncertain: boolean;
};
export function VehicleCard({
    vehicle,
    vehicles,
    onSwitch,
    api,
}: {
    vehicle: Row;
    vehicles: Row[];
    onSwitch: (id: string) => void;
    api: (path: string) => Promise<any>;
}) {
    const [reading, setReading] = useState<Odometer | null>(null);
    const [error, setError] = useState("");
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let current = true;
        setReading(null);
        setError("");
        api(`/vehicles/${vehicle.id}/odometer`)
            .then((result) => {
                if (current) setReading(result);
            })
            .catch((e) => {
                if (current) setError(e.message);
            });
        return () => {
            current = false;
        };
    }, [vehicle.id, attempt, api]);
    const transmissions: Record<string, string> = {
        manual: "Manuální převodovka",
        automatic: "Automatická převodovka",
        other: "Jiná převodovka",
    };
    const transmission = transmissions[vehicle.transmission];
    return (
        <section className="vehicle-overview-card" aria-label="Vybrané vozidlo">
            <VehicleImage vehicle={vehicle} />
            <div className="vehicle-overview-identity">
                <label htmlFor="overview-vehicle">Vybrané vozidlo</label>
                <select
                    id="overview-vehicle"
                    value={vehicle.id}
                    onChange={(e) => onSwitch(e.target.value)}
                >
                    {vehicles.map((v) => (
                        <option value={v.id} key={v.id}>
                            {v.name}
                            {v.archived_at ? " (archiv)" : ""}
                        </option>
                    ))}
                </select>
                {vehicle.archived_at && (
                    <strong className="vehicle-archive-label">
                        Archivované vozidlo · pouze pro čtení
                    </strong>
                )}
                <p>
                    {[
                        vehicle.make,
                        vehicle.model,
                        vehicle.trim,
                        vehicle.manufacture_year,
                        transmission,
                    ]
                        .filter(Boolean)
                        .join(" · ") || "Technické údaje neuvedeny"}
                </p>
                {vehicle.registration_plate && (
                    <span className="vehicle-registration">
                        {vehicle.registration_plate}
                    </span>
                )}
            </div>
            <div className="vehicle-overview-odometer" aria-live="polite">
                <span>Poslední stav tachometru</span>
                {error ? (
                    <>
                        <p role="alert">
                            Stav tachometru se nepodařilo načíst. {error}
                        </p>
                        <button
                            className="secondary"
                            onClick={() => setAttempt((n) => n + 1)}
                        >
                            Zkusit znovu
                        </button>
                    </>
                ) : !reading ? (
                    <p>Načítání…</p>
                ) : (
                    <>
                        <strong title={reading.value ?? undefined}>
                            {reading.value !== null
                                ? `${new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 3 }).format(Number(reading.value))} ${reading.distance_unit}`
                                : "Neuvedeno"}
                        </strong>
                        <small>
                            {reading.source === "initial"
                                ? "Počáteční stav"
                                : reading.occurred_on
                                  ? new Intl.DateTimeFormat("cs-CZ").format(
                                        new Date(
                                            `${reading.occurred_on}T12:00:00`,
                                        ),
                                    )
                                  : "V historii ani u vozidla není odečet."}
                        </small>
                        {reading.uncertain && (
                            <p className="vehicle-odometer-warning">
                                Nejisté pořadí: tento den obsahuje různé odečty
                                bez jednoznačného pořadí.
                            </p>
                        )}
                    </>
                )}
            </div>
        </section>
    );
}
