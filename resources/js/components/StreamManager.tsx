import { FormEvent, useEffect, useRef, useState } from "react";
import "./StreamManager.css";

type Row = Record<string, any>;
type Props = {
    vehicle: Row;
    api: (path: string, method?: string, data?: Row | FormData) => Promise<any>;
    refresh: () => Promise<void>;
};
const groups: Record<string, string> = {
    diesel: "Nafta",
    gasoline: "Benzín",
    electricity: "Elektřina",
    additive: "Aditiva",
    lpg: "LPG",
    cng: "CNG",
    hydrogen: "Vodík",
    alcohol: "Alkoholová paliva",
    two_stroke: "Dvoutaktní směs",
};
export function StreamManager({ vehicle, api, refresh }: Props) {
    const [streams, setStreams] = useState<Row[]>([]);
    const [fuels, setFuels] = useState<Row[]>([]);
    const [names, setNames] = useState<Record<string, string>>({});
    const [revision, setRevision] = useState(vehicle.revision);
    const [fuel, setFuel] = useState("");
    const [name, setName] = useState("");
    const [busy, setBusy] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const generation = useRef(0);
    const id = String(vehicle.id);
    async function load() {
        const token = ++generation.current;
        setLoading(true);
        setError("");
        try {
            const [rows, catalogs, latest] = await Promise.all([
                api(`/vehicles/${id}/streams`),
                api("/catalogs"),
                api(`/vehicles/${id}`),
            ]);
            if (token !== generation.current) return;
            setStreams(rows);
            setNames(Object.fromEntries(rows.map((s: Row) => [s.id, s.name])));
            setFuels(catalogs.fuel_sorts ?? []);
            setRevision(latest.revision);
        } catch (e) {
            if (token === generation.current) setError((e as Error).message);
        } finally {
            if (token === generation.current) setLoading(false);
        }
    }
    useEffect(() => {
        setStreams([]);
        setNames({});
        setFuel("");
        setName("");
        setNotice("");
        setBusy(false);
        void load();
        return () => {
            generation.current++;
        };
    }, [id]);
    useEffect(() => {
        setRevision(vehicle.revision);
    }, [vehicle.revision]);
    async function mutate(path: string, method: string, data: Row) {
        if (busy) return;
        const token = generation.current;
        setBusy(true);
        setError("");
        setNotice("");
        try {
            const result = await api(path, method, { ...data, revision });
            if (token !== generation.current) return;
            setRevision(result.vehicle.revision);
            setStreams((rows) =>
                method === "POST"
                    ? [...rows, result.stream]
                    : rows.map((s) =>
                          String(s.id) === String(result.stream.id)
                              ? result.stream
                              : s,
                      ),
            );
            setNames((current) => ({
                ...current,
                [result.stream.id]: result.stream.name,
            }));
            if (method === "POST") {
                setName("");
                setFuel("");
            }
            setNotice("Médium bylo uloženo.");
            await refresh();
        } catch (e) {
            if (token === generation.current) setError((e as Error).message);
        } finally {
            if (token === generation.current) setBusy(false);
        }
    }
    function add(e: FormEvent) {
        e.preventDefault();
        void mutate(`/vehicles/${id}/streams`, "POST", {
            fuel_sort_id: fuel,
            ...(name.trim() ? { name: name.trim() } : {}),
        });
    }
    return (
        <section className="stream-manager" aria-label="Nádrže a média">
            <h3>Nádrže a média</h3>
            <p className="help">
                Elektřina a aditiva sledují dodávky na vzdálenost, ostatní média
                spotřebu plná–plná. Historické jednotky a metoda zůstávají
                zachované.
            </p>
            {vehicle.archived_at && (
                <p className="notice">
                    Archivované vozidlo: média jsou pouze pro čtení.
                </p>
            )}
            {error && (
                <p role="alert" className="error">
                    {error}
                </p>
            )}
            {notice && (
                <p role="status" className="success">
                    {notice}
                </p>
            )}
            {loading && <p role="status">Načítání médií…</p>}
            <button
                type="button"
                className="secondary"
                disabled={busy || loading}
                onClick={() => void load()}
            >
                Načíst aktuální média
            </button>
            <fieldset disabled={busy || loading || !!vehicle.archived_at}>
                <div className="stream-list">
                    {streams.map((stream) => (
                        <form
                            key={stream.id}
                            className="stream-row"
                            onSubmit={(e) => {
                                e.preventDefault();
                                void mutate(
                                    `/vehicles/${id}/streams/${stream.id}`,
                                    "PATCH",
                                    { name: names[stream.id] },
                                );
                            }}
                        >
                            <label>
                                Název média
                                <input
                                    required
                                    maxLength={100}
                                    value={names[stream.id] ?? stream.name}
                                    onChange={(e) =>
                                        setNames({
                                            ...names,
                                            [stream.id]: e.target.value,
                                        })
                                    }
                                />
                            </label>
                            <p>
                                {groups[stream.medium_group] ??
                                    stream.medium_group}{" "}
                                · {stream.quantity_unit} ·{" "}
                                {stream.consumption_method === "delivery_only"
                                    ? "Dodávky na vzdálenost"
                                    : "Plná–plná"}{" "}
                                ·{" "}
                                <strong>
                                    {stream.is_active ? "Aktivní" : "Neaktivní"}
                                </strong>
                            </p>
                            <div className="actions">
                                <button
                                    type="submit"
                                    disabled={names[stream.id] === stream.name}
                                >
                                    Přejmenovat
                                </button>
                                <button
                                    type="button"
                                    className="secondary"
                                    disabled={
                                        !!stream.is_active &&
                                        streams.filter((s) => s.is_active)
                                            .length === 1
                                    }
                                    onClick={() =>
                                        void mutate(
                                            `/vehicles/${id}/streams/${stream.id}`,
                                            "PATCH",
                                            { is_active: !stream.is_active },
                                        )
                                    }
                                >
                                    {stream.is_active
                                        ? "Deaktivovat"
                                        : "Znovu aktivovat"}
                                </button>
                            </div>
                        </form>
                    ))}
                </div>
                <form className="stream-add" onSubmit={add}>
                    <h4>Přidat nádrž / médium</h4>
                    <label>
                        Palivo / energie
                        <select
                            required
                            value={fuel}
                            onChange={(e) => setFuel(e.target.value)}
                        >
                            <option value="">Vyberte…</option>
                            {fuels.map((f) => (
                                <option key={f.id} value={f.id}>
                                    {f.name} ({f.quantity_unit})
                                </option>
                            ))}
                        </select>
                    </label>
                    <label>
                        Rozlišující název (volitelný)
                        <input
                            maxLength={100}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                        />
                    </label>
                    <p className="help">
                        Ve stejné skupině použijte různé názvy, například
                        „Hlavní nádrž“ a „Přídavná nádrž“. Alespoň jedno médium
                        musí zůstat aktivní.
                    </p>
                    <button>Přidat médium</button>
                </form>
            </fieldset>
        </section>
    );
}
