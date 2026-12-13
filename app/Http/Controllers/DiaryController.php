<?php

namespace App\Http\Controllers;

use App\Models\Vehicle;
use App\Services\Consumption\ConsumptionCalculator;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class DiaryController extends Controller
{
    public function show(Request $r, string $vehicle, ConsumptionCalculator $calculator, ConsumptionController $consumption): array
    {
        return DB::transaction(function () use ($r, $vehicle, $calculator, $consumption) {
            $v = Vehicle::where('owner_id', $r->user()->id)->sharedLock()->findOrFail($vehicle);
            $d = $r->validate([
                'kind' => ['nullable', Rule::in(['fueling', 'expense'])],
                'direction' => ['nullable', Rule::in(['asc', 'desc'])],
                'page' => 'nullable|integer|min:1|max:1000000',
            ]);
            $q = DB::table('vehicle_events as e')
                ->leftJoin('fuelings as f', 'f.event_id', '=', 'e.id')
                ->leftJoin('fuel_sorts as s', 's.id', '=', 'f.fuel_sort_id')
                ->leftJoin('vehicle_energy_streams as m', 'm.id', '=', 'f.energy_stream_id')
                ->leftJoin('expenses as x', 'x.event_id', '=', 'e.id')
                ->leftJoin('expense_types as t', 't.id', '=', 'x.expense_type_id')
                ->leftJoin('import_batches as b', 'b.id', '=', 'e.import_batch_id')
                ->where('e.vehicle_id', $v->id)->whereNull('e.deleted_at')
                ->when($r->filled('kind'), fn ($q) => $q->where('e.kind', $d['kind']));
            $direction = $d['direction'] ?? 'desc';
            $total = (clone $q)->count();
            $page = min((int) ($d['page'] ?? 1), max(1, (int) ceil($total / 25)));
            $rows = $q->select(['e.id', 'e.kind', 'e.occurred_on', 'e.day_sequence', 'e.odometer', 'e.amount', 'e.currency_code', 'e.note', 'e.revision', 'e.import_batch_id', 'e.import_row_id', 'b.original_filename', 'f.quantity', 'f.quantity_unit', 'f.fuel_sort_id', 's.name as fuel_name', 's.medium_group', 'm.name as stream_name', 'x.expense_type_id', 't.label as expense_label'])
                ->orderBy('e.occurred_on', $direction)->orderBy('e.day_sequence', $direction)->orderBy('e.id', $direction)->forPage($page, 25)->get();
            // Deliberately omit diary filters: intervals need every historical fueling.
            $context = Request::create($r->url(), 'GET');
            $context->setUserResolver(fn () => $r->user());
            $observations = collect($consumption->report($context, $vehicle, $calculator, false)['observations'])->keyBy('event_id');
            $rows = $rows->map(function ($row) use ($observations) {
                foreach (['id', 'import_batch_id', 'import_row_id', 'fuel_sort_id', 'expense_type_id'] as $field) {
                    $row->$field = $row->$field === null ? null : (string) $row->$field;
                }
                $row->consumption = $observations->get($row->id);

                return $row;
            });

            return ['data' => $rows, 'total' => $total, 'current_page' => $page, 'last_page' => max(1, (int) ceil($total / 25)), 'from' => $total ? ($page - 1) * 25 + 1 : 0, 'to' => min($page * 25, $total)];
        });
    }
}
