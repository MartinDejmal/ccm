import React, { useEffect, useState, useRef, FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { Garage } from "./components/Garage";
import { AnalyticsPanel } from "./components/AnalyticsPanel";
import { ConsumptionPanel } from "./components/ConsumptionPanel";
import { PlansPanel } from "./components/PlansPanel";
import { ImportPanel } from "./components/ImportPanel";
import { createRequestKey } from "./lib/request-key";
import { VehicleCard } from "./components/VehicleCard";
import { Diary } from "./components/Diary";
import { MediaSummary } from "./components/MediaSummary";
import {
    OverviewChart,
    type OverviewAnalyticsFilters,
} from "./components/OverviewChart";
import { QuickActions, fuelingDefaults } from "./components/QuickActions";
import { NextPayment, VehicleLinks } from "./components/OverviewLinks";
import "../css/overview.css";
type Row = Record<string, any>;
async function api(path: string, method = "GET", data?: Row | FormData) {
    const token = document.querySelector<HTMLMetaElement>(
        'meta[name="csrf-token"]',
    )!.content;
    const res = await fetch("/api/v1" + path, {
        method,
        headers: {
            Accept: "application/json",
            ...(data instanceof FormData
                ? {}
                : { "Content-Type": "application/json" }),
            "X-CSRF-TOKEN": token,
        },
        credentials: "same-origin",
        body:
            data instanceof FormData
                ? data
                : data
                  ? JSON.stringify(data)
                  : undefined,
    });
    if (res.status === 204) return null;
    const body = await res.json();
    if (!res.ok)
        throw new Error(
            Object.values(
                body.errors ?? { message: body.message ?? "Požadavek selhal" },
            )
                .flat()
                .join(" "),
        );
    return body;
}
function App() {
    const [user, setUser] = useState<Row | null>(null),
        [checked, setChecked] = useState(false),
        [error, setError] = useState(""),
        [busy, setBusy] = useState(false);
    const [vehicles, setVehicles] = useState<Row[]>([]),
        [catalogs, setCatalogs] = useState<Row>({}),
        [vehicle, setVehicle] = useState(""),
        [streams, setStreams] = useState<Row[]>([]);
    const [mode, setMode] = useState("garage"),
        [form, setForm] = useState<Row | null>(null),
        [editId, setEditId] = useState("");
    useEffect(() => {
        api("/me")
            .then(setUser)
            .catch(() => {})
            .finally(() => setChecked(true));
    }, []);
    useEffect(() => {
        if (user)
            Promise.all([api("/vehicles"), api("/catalogs")])
                .then(([v, c]) => {
                    setVehicles(v);
                    setCatalogs(c);
                    if (v.length) setVehicle(v[0].id);
                })
                .catch((e) => setError(e.message));
    }, [user]);
    const selected = vehicles.find((v) => v.id === vehicle);
    async function run(action: () => Promise<void>) {
        setError("");
        setBusy(true);
        try {
            await action();
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setBusy(false);
        }
    }
    function input(
        label: string,
        name: string,
        type = "text",
        required = false,
    ) {
        return (
            <label>
                {label}
                <input
                    name={name}
                    type={type}
                    required={required}
                    value={form?.[name] ?? ""}
                    onChange={(e) =>
                        setForm({
                            ...form,
                            ...(name === "energy_stream_id"
                                ? { fuel_sort_id: "" }
                                : {}),
                            [name]: e.target.value,
                        })
                    }
                    step={type === "number" ? "any" : undefined}
                />
            </label>
        );
    }
    function select(
        label: string,
        name: string,
        rows: Row[],
        key = "id",
        display = "name",
    ) {
        return (
            <label>
                {label}
                <select
                    required
                    value={form?.[name] ?? ""}
                    onChange={(e) =>
                        setForm({
                            ...form,
                            ...(name === "energy_stream_id"
                                ? { fuel_sort_id: "" }
                                : {}),
                            [name]: e.target.value,
                        })
                    }
                >
                    <option value="">Vyberte…</option>
                    {rows.map((r) => (
                        <option key={r[key]} value={r[key]}>
                            {r[display]}
                        </option>
                    ))}
                </select>
            </label>
        );
    }

    const [opened, setOpened] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0),
        [createdId, setCreatedId] = useState(""),
        [garageEdit, setGarageEdit] = useState<string>(),
        [initialFilters, setInitialFilters] =
            useState<OverviewAnalyticsFilters>(),
        [filtersHost, setFiltersHost] = useState<HTMLElement | null>(null);
    const [streamError, setStreamError] = useState(""),
        [menu, setMenu] = useState(false);
    const trigger = useRef<HTMLElement | null>(null);
    const dialog = useRef<HTMLDialogElement>(null),
        account = useRef<HTMLDetailsElement>(null),
        returnScroll = useRef(0);
    const activeStreams = streams.filter(
        (s) => String(s.vehicle_id) === vehicle && Number(s.is_active),
    );
    const refresh = () => setRefreshKey((n) => n + 1);
    useEffect(() => {
        if (!vehicle || mode === "garage") return;
        let current = true;
        setStreamError("");
        api(`/vehicles/${vehicle}/streams`)
            .then((rows) => {
                if (current) setStreams(rows);
            })
            .catch((e) => {
                if (current) {
                    setStreams([]);
                    setStreamError(e.message);
                }
            });
        return () => {
            current = false;
        };
    }, [vehicle, refreshKey, mode === "garage"]);
    useEffect(() => {
        if (form) dialog.current?.showModal();
    }, [!!form]);
    function closeEditor() {
        dialog.current?.close();
        const source = trigger.current;
        requestAnimationFrame(() => source?.focus({ preventScroll: true }));
        setForm(null);
        setEditId("");
        setError("");
    }
    function navigate(
        next: string,
        edit?: string,
        filters?: OverviewAnalyticsFilters,
    ) {
        if (busy) return;
        if (
            next !== mode &&
            document.querySelector(
                ".workspace > section form[data-dirty], .garage-editor form[data-dirty]",
            ) &&
            !window.confirm(
                "Opustit rozpracovaný formulář? Neuložené změny se ztratí.",
            )
        )
            return;
        if (mode === "overview" && next !== "overview")
            returnScroll.current = window.scrollY;
        if (next === "overview" && mode !== "overview") {
            setOpened(true);
            refresh();
            setCreatedId("");
        }
        setGarageEdit(edit);
        setMenu(false);
        setInitialFilters(filters);
        setMode(next);
        setError("");
        if (account.current) account.current.open = false;
        requestAnimationFrame(() =>
            window.scrollTo(0, next === "overview" ? returnScroll.current : 0),
        );
        return true;
    }
    function switchVehicle(id: string) {
        if (!navigate("overview")) return;
        if (id !== vehicle) {
            setVehicle(id);
            setStreams([]);
            returnScroll.current = 0;
            setCreatedId("");
        }
    }
    function newEntry(stream?: Row) {
        trigger.current = document.activeElement as HTMLElement;
        if (trigger.current?.closest(".quick-actions-choice"))
            trigger.current = document.querySelector(
                ".quick-actions-mobile button",
            );
        setEditId("");
        setError("");
        setForm({
            request_key: createRequestKey(),
            kind: stream ? "fueling" : "expense",
            occurred_on: new Date().toLocaleDateString("sv-SE"),
            currency_code: selected!.currency_code,
            repetition_months: 0,
            ...(stream
                ? {
                      fueling_type_id: 1,
                      day_sequence: 0,
                      break_before: false,
                      ...fuelingDefaults(selected!, stream, catalogs),
                  }
                : {}),
        });
    }
    function edit(id: string) {
        trigger.current = document.activeElement as HTMLElement;
        return run(async () => {
            const d = await api(`/vehicles/${vehicle}/events/${id}`);
            setForm({ ...d.detail, ...d.event });
            setEditId(id);
        });
    }
    async function save(e: FormEvent) {
        e.preventDefault();
        await run(async () => {
            const data = { ...form };
            for (const k of Object.keys(data))
                if (data[k] === "") data[k] = null;
            const saved = await api(
                `/vehicles/${vehicle}/events${editId ? "/" + editId : ""}`,
                editId ? "PUT" : "POST",
                data,
            );
            closeEditor();
            setCreatedId(editId ? "" : saved.event.id);
            refresh();
        });
    }
    async function deleteEntry(entry: Row) {
        if (
            !window.confirm(
                `Smazat záznam ze dne ${entry.occurred_on} za ${entry.amount} ${entry.currency_code}? Zmizí z historie a součtů. Případný plán spojený se zdrojem nebo platbou bude ukončen.`,
            )
        )
            return;
        await run(async () => {
            await api(`/vehicles/${vehicle}/events/${entry.id}`, "DELETE", {
                revision: entry.revision,
            });
            const rows = Array.from(
                document.querySelectorAll<HTMLElement>(".diary-expand"),
            );
            const index = rows.findIndex(
                (button) =>
                    button.getAttribute("aria-controls") ===
                    "diary-detail-" + entry.id,
            );
            (
                rows[index + 1] ??
                rows[index - 1] ??
                document.querySelector<HTMLElement>(".diary-tabs button")
            )?.focus({ preventScroll: true });
            setCreatedId("");
            refresh();
        });
    }
    if (!checked) return <main>Načítání…</main>;
    if (!user)
        return (
            <main className="login">
                <span className="badge">CCM / CAR COST MANAGEMENT</span>
                <h1>
                    Vaše auto.
                    <br />
                    Jasné náklady.
                </h1>
                <p>Tankování, servis a výdaje na jednom místě.</p>
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        const d = new FormData(e.currentTarget);
                        run(async () => {
                            await api("/login", "POST", Object.fromEntries(d));
                            location.reload();
                        });
                    }}
                >
                    <h2>Přihlášení</h2>
                    <label>
                        E-mail
                        <input
                            name="email"
                            type="email"
                            autoComplete="username"
                            required
                        />
                    </label>
                    <label>
                        Heslo
                        <input
                            name="password"
                            type="password"
                            autoComplete="current-password"
                            required
                        />
                    </label>
                    {error && (
                        <p role="alert" className="error">
                            {error}
                        </p>
                    )}
                    <button disabled={busy}>Přihlásit se</button>
                </form>
            </main>
        );

    const nav = [
        ["garage", "Moje garáž"],
        ["overview", "Přehled"],
        ["analytics", "Analytika"],
        ["plans", "Plány"],
    ];
    const current =
        mode === "consumption"
            ? "analytics"
            : mode === "import"
              ? "overview"
              : mode;
    const key = vehicle + "-" + refreshKey;
    return (
        <>
            <header className="mast">
                <div className="mast-inner">
                    <button
                        className="brand"
                        aria-label="CCM – Moje garáž"
                        onClick={() => navigate("garage")}
                    >
                        <svg
                            width="40"
                            height="28"
                            viewBox="0 0 42 28"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                        >
                            <path d="M2 25a19 19 0 1 1 38 0M21 6v4M7 13l3 3m25-3-3 3M21 24l8-12" />
                            <circle cx="21" cy="24" r="2" fill="currentColor" />
                        </svg>
                        ccm
                    </button>
                    <button
                        className="menu-toggle"
                        aria-expanded={menu}
                        onClick={() => setMenu(!menu)}
                    >
                        ☰ Menu
                    </button>
                    <nav
                        aria-label="Hlavní navigace"
                        className={menu ? "expanded" : ""}
                    >
                        {nav.map(([id, label]) => (
                            <button
                                key={id}
                                disabled={
                                    busy || (!selected && id !== "garage")
                                }
                                aria-current={
                                    current === id ? "page" : undefined
                                }
                                onClick={() => navigate(id)}
                            >
                                {label}
                            </button>
                        ))}
                    </nav>
                    <details ref={account} className="account">
                        <summary aria-label="Účet">
                            <b>
                                {user.name
                                    .split(" ")
                                    .slice(0, 2)
                                    .map((w: string) => w[0])
                                    .join("")
                                    .toUpperCase()}
                            </b>
                            <span>{user.name}</span>⌄
                        </summary>
                        <button
                            className="secondary"
                            onClick={() =>
                                run(async () => {
                                    await api("/logout", "POST");
                                    location.reload();
                                })
                            }
                        >
                            Odhlásit
                        </button>
                    </details>
                </div>
            </header>
            <main
                className="workspace"
                onChange={(e) => {
                    const el = e.target as HTMLElement;
                    const f = el.closest("form");
                    if (f && !f.closest(".dashboard, dialog, .filters"))
                        f.dataset.dirty = "true";
                }}
                onSubmitCapture={(e) => {
                    delete (e.target as HTMLFormElement).dataset.dirty;
                }}
            >
                {error && !form && (
                    <p role="alert" className="error">
                        {error}
                    </p>
                )}
                {mode === "garage" ? (
                    <>
                        <h1>Moje garáž</h1>{" "}
                        <Garage
                            vehicles={vehicles}
                            catalogs={catalogs}
                            api={api}
                            changed={(v) => {
                                if (!vehicle) setVehicle(v.id);
                                setVehicles((current) =>
                                    [
                                        ...current.filter((x) => x.id !== v.id),
                                        v,
                                    ].sort(
                                        (a, b) =>
                                            Number(!!a.archived_at) -
                                                Number(!!b.archived_at) ||
                                            a.name.localeCompare(b.name, "cs"),
                                    ),
                                );
                            }}
                            editVehicleId={garageEdit}
                            open={(v) => switchVehicle(v.id)}
                            refresh={async () =>
                                setVehicles(await api("/vehicles"))
                            }
                        />
                    </>
                ) : (
                    selected && (
                        <>
                            <div className="crumb">
                                <button onClick={() => navigate("garage")}>
                                    Moje garáž
                                </button>{" "}
                                /{" "}
                                <button onClick={() => navigate("overview")}>
                                    {selected.name}
                                </button>
                                {mode !== "overview" &&
                                    " / " +
                                        (
                                            {
                                                import: "Import CSV",
                                                analytics: "Analytika",
                                                plans: "Plány",
                                                consumption: "Spotřeba",
                                            } as Row
                                        )[mode]}
                            </div>
                            {selected.archived_at && (
                                <p className="notice">
                                    Archivované vozidlo · Pouze pro čtení.
                                    Obnovení je dostupné v garáži.
                                </p>
                            )}
                            {streamError && (
                                <p role="alert" className="error">
                                    {streamError}{" "}
                                    <button onClick={refresh}>
                                        Načíst znovu
                                    </button>
                                </p>
                            )}
                            {mode === "plans" && (
                                <PlansPanel
                                    key={key}
                                    api={api}
                                    vehicle={selected}
                                    pay={(p) => {
                                        trigger.current =
                                            document.activeElement as HTMLElement;
                                        setEditId("");
                                        setForm({
                                            request_key: createRequestKey(),
                                            kind: "expense",
                                            occurred_on:
                                                new Date().toLocaleDateString(
                                                    "sv-SE",
                                                ),
                                            amount: p.estimated_amount,
                                            currency_code: p.currency_code,
                                            expense_type_id: p.expense_type_id,
                                            repetition_months: 0,
                                            note: p.name,
                                            plan_id: p.id,
                                            plan_revision: p.revision,
                                            plan_due_on: p.next_due_on,
                                        });
                                    }}
                                />
                            )}
                            {mode === "import" && (
                                <ImportPanel
                                    key={vehicle}
                                    api={api}
                                    vehicle={selected}
                                    streams={activeStreams}
                                />
                            )}
                            {mode === "analytics" && (
                                <AnalyticsPanel
                                    key={JSON.stringify(initialFilters)}
                                    initialFilters={initialFilters}
                                    api={api}
                                    vehicle={selected}
                                    streams={streams}
                                    catalogs={catalogs}
                                />
                            )}
                            {mode === "consumption" && (
                                <ConsumptionPanel
                                    key={key}
                                    api={api}
                                    vehicle={selected}
                                    streams={streams}
                                    edit={edit}
                                />
                            )}
                        </>
                    )
                )}
                {selected && opened && (
                    <div hidden={mode !== "overview"} key={vehicle}>
                        <div className="dashboard">
                            <div className="overview-primary">
                                <div className="vehicle-slot">
                                    <VehicleCard
                                        key={key}
                                        vehicle={selected}
                                        vehicles={vehicles}
                                        api={api}
                                        onSwitch={switchVehicle}
                                    />
                                </div>
                                <div className="summary-slot">
                                    <MediaSummary
                                        key={key}
                                        vehicle={selected}
                                        api={api}
                                    />
                                </div>
                                <div className="chart-slot">
                                    <OverviewChart
                                        vehicle={selected}
                                        api={api}
                                        refreshKey={refreshKey}
                                        onAnalytics={(f) =>
                                            navigate("analytics", undefined, f)
                                        }
                                        onDetail={() => navigate("consumption")}
                                    />
                                </div>
                                <div className="diary-slot">
                                    <Diary
                                        vehicle={selected}
                                        api={api}
                                        refreshKey={refreshKey}
                                        onEdit={edit}
                                        onDelete={deleteEntry}
                                        busy={busy}
                                        filtersHost={filtersHost}
                                        createdId={createdId}
                                    />
                                </div>
                            </div>
                            <div className="overview-aside">
                                <div className="quick-slot">
                                    <QuickActions
                                        vehicle={selected}
                                        streams={activeStreams}
                                        onFuel={newEntry}
                                        onExpense={() => newEntry()}
                                    />
                                </div>
                                <div
                                    className="filters-slot"
                                    ref={setFiltersHost}
                                />
                                <div className="payment-slot">
                                    <NextPayment
                                        key={key}
                                        vehicle={selected}
                                        api={api}
                                        onPlans={() => navigate("plans")}
                                    />
                                </div>
                                <div className="links-slot">
                                    <VehicleLinks
                                        vehicle={selected}
                                        onEdit={() =>
                                            navigate("garage", vehicle)
                                        }
                                        onGarage={() => navigate("garage")}
                                        onImport={() => navigate("import")}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                )}
                <dialog
                    className="entry-modal"
                    ref={dialog}
                    aria-label="Záznam vozidla"
                    onCancel={(e) => {
                        e.preventDefault();
                        if (!busy) closeEditor();
                    }}
                >
                    {form && (
                        <form className="editor" onSubmit={save}>
                            <h2>
                                {editId
                                    ? "Upravit záznam"
                                    : form.kind === "fueling"
                                      ? "Nové tankování"
                                      : "Nový výdaj"}
                            </h2>
                            <div className="fields">
                                {input("Datum", "occurred_on", "date", true)}
                                {input(
                                    `Tachometr (${selected?.distance_unit})`,
                                    "odometer",
                                    "number",
                                )}
                                {input(
                                    "Celková cena (záporně pro vratku)",
                                    "amount",
                                    "number",
                                    true,
                                )}
                                {form.kind === "fueling" ? (
                                    <>
                                        {select(
                                            "Nádrž / médium",
                                            "energy_stream_id",
                                            activeStreams,
                                        )}
                                        {select(
                                            "Palivo",
                                            "fuel_sort_id",
                                            (catalogs.fuel_sorts ?? []).filter(
                                                (f: Row) =>
                                                    activeStreams.some(
                                                        (s) =>
                                                            String(s.id) ===
                                                                String(
                                                                    form.energy_stream_id,
                                                                ) &&
                                                            s.medium_group ===
                                                                f.medium_group &&
                                                            s.quantity_unit ===
                                                                f.quantity_unit,
                                                    ),
                                            ),
                                        )}
                                        {input(
                                            `Množství (${streams.find((s) => String(s.id) === String(form.energy_stream_id))?.quantity_unit ?? ""})`,
                                            "quantity",
                                            "number",
                                            true,
                                        )}
                                        {select(
                                            "Typ tankování",
                                            "fueling_type_id",
                                            catalogs.fueling_types ?? [],
                                        )}
                                        <label>
                                            Pořadí tankování ve stejném dni (0 =
                                            neurčeno)
                                            <input
                                                name="day_sequence"
                                                type="number"
                                                min="0"
                                                max="10000"
                                                step="1"
                                                value={form.day_sequence ?? 0}
                                                onChange={(e) =>
                                                    setForm({
                                                        ...form,
                                                        day_sequence:
                                                            e.target.value,
                                                    })
                                                }
                                            />
                                            <small>
                                                Pokud je v nádrži více záznamů v
                                                jednom dni, určete všem různé
                                                pořadí 1, 2, …
                                            </small>
                                        </label>
                                        <label className="check">
                                            <input
                                                name="break_before"
                                                type="checkbox"
                                                checked={!!form.break_before}
                                                onChange={(e) =>
                                                    setForm({
                                                        ...form,
                                                        break_before:
                                                            e.target.checked,
                                                    })
                                                }
                                            />
                                            Před tímto tankováním chybí část
                                            historie.
                                        </label>
                                    </>
                                ) : (
                                    <>
                                        {select(
                                            "Kategorie",
                                            "expense_type_id",
                                            catalogs.expense_types ?? [],
                                            "id",
                                            "label",
                                        )}
                                        {select(
                                            "Interval opakování (měsíce)",
                                            "repetition_months",
                                            catalogs.repetition_intervals ?? [],
                                        )}
                                        {!form.plan_id &&
                                            !form.recurring_plan_id && (
                                                <label className="check">
                                                    <input
                                                        type="checkbox"
                                                        checked={
                                                            !!form.create_plan
                                                        }
                                                        onChange={(e) =>
                                                            setForm({
                                                                ...form,
                                                                create_plan:
                                                                    e.target
                                                                        .checked,
                                                            })
                                                        }
                                                    />
                                                    Výslovně vytvořit plán
                                                    opakovaných plateb (vyžaduje
                                                    nenulový interval)
                                                </label>
                                            )}
                                        {form.recurring_plan_id && (
                                            <p>
                                                Zdroj plánu #
                                                {form.recurring_plan_id}.
                                                Termíny upravíte v záložce
                                                Plány.
                                            </p>
                                        )}
                                        {form.payment_plan_id && (
                                            <p>
                                                Propojená platba plánu #
                                                {form.payment_plan_id} za termín{" "}
                                                {form.payment_due_on}. Oprava
                                                výdaje neposouvá plán znovu.
                                            </p>
                                        )}
                                        {form.plan_id && (
                                            <p>
                                                Platba plánu #{form.plan_id} za
                                                termín {form.plan_due_on}.
                                                Posune se právě jeden termín.
                                            </p>
                                        )}
                                    </>
                                )}
                                {select(
                                    "Měna",
                                    "currency_code",
                                    catalogs.currencies ?? [],
                                    "code",
                                    "code",
                                )}
                            </div>
                            <label>
                                Poznámka
                                <textarea
                                    value={form.note ?? ""}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            note: e.target.value,
                                        })
                                    }
                                />
                            </label>
                            {error && (
                                <p role="alert" className="error">
                                    {error}
                                </p>
                            )}
                            <div className="actions">
                                <button disabled={busy}>Uložit</button>
                                <button
                                    type="button"
                                    className="secondary"
                                    disabled={busy}
                                    onClick={closeEditor}
                                >
                                    Zrušit
                                </button>
                            </div>
                        </form>
                    )}
                </dialog>
            </main>
        </>
    );
}
createRoot(document.getElementById("root")!).render(<App />);
