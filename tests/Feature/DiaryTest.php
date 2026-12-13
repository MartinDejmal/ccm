<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\VehicleEvent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class DiaryTest extends TestCase
{
    use RefreshDatabase;

    private function vehicle(): array
    {
        $v = $this->postJson('/api/v1/vehicles', ['name' => 'Deník', 'distance_unit' => 'km', 'currency_code' => 'CZK', 'fuel_sort_id' => 1])->assertCreated()->json();
        $v['stream'] = $this->getJson("/api/v1/vehicles/{$v['id']}/streams")->json('0.id');

        return $v;
    }

    private function expense(array $v, array $changes = []): array
    {
        return $this->postJson("/api/v1/vehicles/{$v['id']}/events", array_replace(['request_key' => (string) Str::uuid(), 'kind' => 'expense', 'occurred_on' => '2026-01-02', 'amount' => '100', 'currency_code' => 'CZK', 'expense_type_id' => 2, 'repetition_months' => 0], $changes))->assertCreated()->json();
    }

    public function test_mixed_diary_is_stable_in_both_directions_and_keeps_full_consumption_context(): void
    {
        $this->actingAs(User::factory()->create());
        $v = $this->vehicle();
        foreach ([['2026-01-01', '1000', '40'], ['2026-01-03', '1500', '25']] as [$date, $odo, $quantity]) {
            $this->postJson("/api/v1/vehicles/{$v['id']}/events", ['request_key' => (string) Str::uuid(), 'kind' => 'fueling', 'occurred_on' => $date, 'odometer' => $odo, 'quantity' => $quantity, 'amount' => '1000', 'currency_code' => 'CZK', 'energy_stream_id' => $v['stream'], 'fuel_sort_id' => 1, 'fueling_type_id' => 1])->assertCreated();
        }
        for ($i = 1; $i <= 24; $i++) {
            $e = $this->expense($v);
            DB::table('vehicle_events')->where('id', $e['event']['id'])->update(['day_sequence' => $i % 3]);
        }
        $base = "/api/v1/vehicles/{$v['id']}/diary";
        $first = $this->getJson($base)->assertOk()->assertJsonPath('total', 26)->assertJsonPath('data.0.consumption.computed_consumption', '5.0000')->json('data');
        $second = $this->getJson($base.'?page=2')->assertOk()->assertJsonCount(1, 'data')->json('data');
        $ids = array_column([...$first, ...$second], 'id');
        $this->assertCount(26, array_unique($ids));
        $ascending = [...$this->getJson($base.'?direction=asc')->json('data'), ...$this->getJson($base.'?direction=asc&page=2')->json('data')];
        $this->assertSame(array_reverse($ids), array_column($ascending, 'id'));
        $this->getJson($base.'?kind=fueling')->assertJsonPath('total', 2)->assertJsonPath('data.0.consumption.computed_consumption', '5.0000');
        $this->getJson($base.'?kind=expense')->assertJsonPath('total', 24)->assertJsonPath('data.0.expense_label', DB::table('expense_types')->find(2)->label);
        VehicleEvent::findOrFail($second[0]['id'])->delete();
        $this->getJson($base.'?page=2')->assertJsonPath('current_page', 1)->assertJsonPath('total', 25);
        DB::table('vehicles')->where('id', $v['id'])->update(['archived_at' => now()]);
        $this->getJson($base)->assertOk();
        $this->actingAs(User::factory()->create())->getJson($base)->assertNotFound();
    }

    public function test_combined_search_dates_currency_category_and_totals_are_scoped_and_literal(): void
    {
        $this->actingAs(User::factory()->create());
        $v = $this->vehicle();
        $base = "/api/v1/vehicles/{$v['id']}/diary";
        $target = $this->expense($v, ['occurred_on' => '2025-01-01', 'note' => 'Cena 10%_ servis', 'amount' => '-20.50']);
        for ($i = 0; $i < 26; $i++) {
            $this->expense($v, ['note' => 'Cena 100X servis']);
        }
        $this->expense($v, ['occurred_on' => '2025-01-01', 'note' => 'Cena 10%_ servis', 'currency_code' => 'EUR']);
        $removed = $this->expense($v, ['occurred_on' => '2025-01-01', 'note' => 'Cena 10%_ servis']);
        VehicleEvent::findOrFail($removed['event']['id'])->delete();
        $other = $this->vehicle();
        $this->expense($other, ['occurred_on' => '2025-01-01', 'note' => 'Cena 10%_ servis']);
        $this->getJson($base.'?'.http_build_query(['search' => '  10%_ SERvis ', 'from' => '2025-01-01', 'to' => '2025-01-01', 'currency' => 'CZK', 'expense_type_id' => 2]))
            ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $target['event']['id'])->assertJsonPath('totals.0.total', '-20.5000');
        $label = DB::table('expense_types')->find(2)->label;
        $this->getJson($base.'?'.http_build_query(['search' => mb_strtoupper($label)]))->assertOk()->assertJsonPath('total', 28);
        $this->getJson($base.'?search=not-found')->assertJsonPath('total', 0)->assertJsonCount(0, 'totals');
        $this->getJson($base.'?from=2026-02-01&to=2026-01-01')->assertUnprocessable();
        $this->getJson($base.'?kind=fueling&expense_type_id=2')->assertJsonPath('total', 0);
        $this->getJson($base.'?'.http_build_query(['created_id' => $target['event']['id'], 'from' => '2026-01-01']))->assertJsonPath('created_visible', false);
        $this->getJson($base.'?'.http_build_query(['created_id' => $target['event']['id']]))->assertJsonPath('created_visible', true);
        $this->getJson($base.'?page=2')->assertJsonPath('current_page', 2);
    }
}
