<?php

namespace App\Http\Controllers;

use App\Services\Consumption\ConsumptionCalculator;
use Brick\Math\BigDecimal;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MediaSummaryController extends Controller
{
    public function show(Request $r, string $vehicle, ConsumptionCalculator $calculator, ConsumptionController $consumption): array
    {
        return DB::transaction(function () use ($r, $vehicle, $calculator, $consumption) {
            // This panel always covers the entire history, independently of diary filters.
            $historyRequest = Request::create($r->url(), 'GET');
            $historyRequest->setUserResolver($r->getUserResolver());
            $report = $consumption->report($historyRequest, $vehicle, $calculator, false);
            $history = collect($report['observations'])->pluck('energy_stream_id')->flip();
            $costs = DB::table('vehicle_events as e')->join('fuelings as f', 'f.event_id', '=', 'e.id')
                ->where('e.vehicle_id', $report['vehicle_id'])->where('e.kind', 'fueling')->whereNull('e.deleted_at')
                ->select('f.energy_stream_id', 'e.currency_code')->selectRaw('SUM(e.amount) as amount')
                ->groupBy('f.energy_stream_id', 'e.currency_code')->orderBy('e.currency_code')->get()->groupBy('energy_stream_id');
            $streams = [];
            foreach ($report['streams'] as $stream) {
                if (! $stream['is_active'] && ! $history->has($stream['id'])) {
                    continue;
                }
                $stream['costs'] = ($costs->get($stream['id']) ?? collect())->map(fn ($cost) => [
                    'currency_code' => $cost->currency_code,
                    'amount' => (string) BigDecimal::of($cost->amount)->toScale(4),
                ])->values()->all();
                $streams[] = $stream;
            }

            return ['vehicle_id' => $report['vehicle_id'], 'distance_unit' => $report['distance_unit'], 'scope' => 'all_history', 'streams' => $streams];
        });
    }
}
