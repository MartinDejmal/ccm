import { useEffect, useState } from "react";
import { createRequestKey } from "../lib/request-key";
import "../../css/quick-actions.css";

type Row = Record<string, any>;

export function fuelingDefaults(vehicle: Row, stream: Row, catalogs: Row): Row {
    const compatible = (catalogs.fuel_sorts ?? []).filter(
        (fuel: Row) =>
            fuel.medium_group === stream.medium_group &&
            fuel.quantity_unit === stream.quantity_unit,
    );
    const now = new Date();
    const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    return {
        request_key: createRequestKey(),
        kind: "fueling",
        occurred_on: localDate,
        currency_code: vehicle.currency_code ?? "CZK",
        energy_stream_id: stream.id,
        quantity_unit: stream.quantity_unit,
        consumption_distance_unit: vehicle.distance_unit,
        fuel_sort_id: compatible.length === 1 ? compatible[0].id : "",
        fueling_type_id: 1,
        repetition_months: 0,
        day_sequence: 0,
        break_before: false,
    };
}

function actionName(stream: Row, streams: Row[]): string {
    const names: Record<string, string> = {
        diesel: "Tankování nafty",
        gasoline: "Tankování benzínu",
        petrol: "Tankování benzínu",
        electricity: "Nabíjení",
        additive: "Doplnění AdBlue",
        lpg: "Tankování LPG",
        cng: "Tankování CNG",
    };
    const name = names[stream.medium_group] ?? `Doplnění ${stream.name}`;
    return streams.filter((other) => other.medium_group === stream.medium_group)
        .length > 1
        ? `${name} · ${stream.name}`
        : name;
}

export function QuickActions({
    vehicle,
    streams,
    onFuel,
    onExpense,
}: {
    vehicle: Row;
    streams: Row[];
    onFuel: (stream: Row) => void;
    onExpense: () => void;
}) {
    const [choosing, setChoosing] = useState(false);
    useEffect(() => setChoosing(false), [vehicle.id]);
    const active = streams.filter(
        (stream) =>
            Boolean(stream.is_active) &&
            String(stream.is_active) !== "0" &&
            String(stream.vehicle_id) === String(vehicle.id),
    );
    const archived = !!vehicle.archived_at;
    const fuel = (stream: Row) => {
        if (archived) return;
        setChoosing(false);
        onFuel(stream);
    };
    return (
        <section className="quick-actions" aria-label="Nový záznam">
            <h2>Nový záznam</h2>
            {archived && (
                <p className="quick-actions-note">
                    Archivované vozidlo je pouze pro čtení.
                </p>
            )}
            <div className="quick-actions-desktop">
                {active.map((stream) => (
                    <button
                        type="button"
                        key={stream.id}
                        disabled={archived}
                        className={`quick-action ${stream.medium_group === "additive" ? "quick-action-additive" : ""}`}
                        onClick={() => fuel(stream)}
                    >
                        <span aria-hidden="true">＋</span>
                        {actionName(stream, active)}
                    </button>
                ))}
                <button
                    type="button"
                    disabled={archived}
                    className="quick-action quick-action-expense"
                    onClick={onExpense}
                >
                    <span aria-hidden="true">＋</span>Přidat výdaj
                </button>
            </div>
            <div className="quick-actions-mobile">
                <button
                    type="button"
                    className="quick-action"
                    disabled={archived || !active.length}
                    aria-expanded={active.length > 1 ? choosing : undefined}
                    onClick={() =>
                        active.length === 1
                            ? fuel(active[0])
                            : setChoosing(!choosing)
                    }
                >
                    <span aria-hidden="true">＋</span>
                    {active.length === 1 &&
                    active[0].medium_group === "electricity"
                        ? "Nabíjení"
                        : "Tankovat"}
                </button>
                <button
                    type="button"
                    disabled={archived}
                    className="quick-action quick-action-expense"
                    onClick={onExpense}
                >
                    <span aria-hidden="true">＋</span>Výdaj
                </button>
                {choosing && (
                    <div
                        className="quick-actions-choice"
                        aria-label="Vyberte médium"
                    >
                        {active.map((stream) => (
                            <button
                                type="button"
                                className="quick-action"
                                disabled={archived}
                                key={stream.id}
                                onClick={() => fuel(stream)}
                            >
                                {actionName(stream, active)}
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
}
