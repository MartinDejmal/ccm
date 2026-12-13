<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class MediaSummaryTest extends TestCase
{
    use RefreshDatabase;

    private function vehicle(string $unit = 'km'): array
    {
        $v = $this->postJson('/api/v1/vehicles', ['name' => 'Souhrn', 'distance_unit' => $unit, 'currency_code' => 'CZK', 'fuel_sort_id' => 1])->assertCreated()->json();
        $v['stream'] = $this->getJson("/api/v1/vehicles/{$v['id']}/streams")->json('0.id');

        return $v;
    }

    private function fill(array $v, string $date, string $odometer, string $quantity, string $amount, array $changes = []): array
    {
        return $this->postJson("/api/v1/vehicles/{$v['id']}/events", array_replace([
            'request_key' => (string) Str::uuid(), 'kind' => 'fueling', 'occurred_on' => $date, 'odometer' => $odometer,
            'quantity' => $quantity, 'amount' => $amount, 'currency_code' => 'CZK', 'energy_stream_id' => $v['stream'],
            'fuel_sort_id' => 1, 'fueling_type_id' => 1,
        ], $changes))->assertCreated()->json();
    }

    private function summary(array $v, string $query = ''): array
    {
        return $this->getJson("/api/v1/vehicles/{$v['id']}/media-summary?$query")->assertOk()->json();
    }

    public function test_interval_coverage_and_costs_have_independent_scopes_and_ignore_diary_filters(): void
    {
        $this->actingAs(User::factory()->create());
        $v = $this->vehicle();
        $this->fill($v, '2026-01-01', '1000', '40', '1600');
        $this->fill($v, '2026-01-02', '1500', '25', '1000');
        $r = $this->summary($v, 'from=invalid&to=1900-01-01&currency=EUR&energy_stream_id=999999&page=0&kind=expense');
        $this->assertSame('all_history', $r['scope']);
        $s = $r['streams'][0];
        $this->assertSame('5.0000', $s['average_consumption']);
        $this->assertSame('500.000', $s['accounted_distance']);
        $this->assertSame('25.0000', $s['accounted_quantity']);
        $this->assertSame([['currency_code' => 'CZK', 'amount' => '2600.0000']], $s['costs']);
        $this->fill($v, '2026-01-03', '1600', '2', '15.1234', ['currency_code' => 'EUR', 'fueling_type_id' => 2]);
        $this->fill($v, '2026-01-04', '1700', '1', '-5.1234', ['currency_code' => 'EUR', 'fueling_type_id' => 2]);
        $this->postJson("/api/v1/vehicles/{$v['id']}/events", ['request_key' => (string) Str::uuid(), 'kind' => 'expense', 'occurred_on' => '2026-01-05', 'amount' => '999', 'currency_code' => 'CZK', 'expense_type_id' => 1, 'repetition_months' => 0])->assertCreated();
        $s = $this->summary($v)['streams'][0];
        $this->assertSame('5.0000', $s['average_consumption']);
        $this->assertSame([['currency_code' => 'CZK', 'amount' => '2600.0000'], ['currency_code' => 'EUR', 'amount' => '10.0000']], $s['costs']);
    }

    public function test_missing_intervals_edits_and_deletions_recompute_from_current_history(): void
    {
        $this->actingAs(User::factory()->create());
        $v = $this->vehicle('mi');
        $s = $this->summary($v)['streams'][0];
        $this->assertNull($s['average_consumption']);
        $this->assertSame([], $s['costs']);
        $this->fill($v, '2026-01-01', '0', '40', '1600');
        $s = $this->summary($v)['streams'][0];
        $this->assertSame(0, $s['interval_count']);
        $this->assertNull($s['average_consumption']);
        $this->assertSame('1600.0000', $s['costs'][0]['amount']);
        $b = $this->fill($v, '2026-01-02', '500', '25', '1000');
        $url = "/api/v1/vehicles/{$v['id']}/events/{$b['event']['id']}";
        $b = $this->putJson($url, [...$b['detail'], ...$b['event'], 'quantity' => '30', 'amount' => '1200'])->assertOk()->json();
        $s = $this->summary($v)['streams'][0];
        $this->assertSame('mi', $s['distance_unit']);
        $this->assertSame('6.0000', $s['average_consumption']);
        $this->assertSame('2800.0000', $s['costs'][0]['amount']);
        $this->deleteJson($url, ['revision' => $b['event']['revision']])->assertNoContent();
        $s = $this->summary($v)['streams'][0];
        $this->assertNull($s['average_consumption']);
        $this->assertSame('1600.0000', $s['costs'][0]['amount']);
    }

    public function test_media_and_currencies_remain_separate_and_inactive_history_is_visible(): void
    {
        $this->actingAs(User::factory()->create());
        $v = $this->vehicle();
        $this->fill($v, '2026-01-01', '0', '40', '1600');
        $this->fill($v, '2026-01-02', '500', '25', '1000');
        foreach ([[21, 'additive', 'l', 'AdBlue'], [19, 'electricity', 'kWh', 'Elektřina']] as [$fuel, $group, $unit, $name]) {
            $stream = DB::table('vehicle_energy_streams')->insertGetId(['vehicle_id' => $v['id'], 'name' => $name, 'medium_group' => $group, 'quantity_unit' => $unit, 'consumption_method' => 'delivery_only', 'is_active' => true, 'created_at' => now(), 'updated_at' => now()]);
            $extra = [...$v, 'stream' => (string) $stream];
            $this->fill($extra, '2026-01-01', '0', '1', '50', ['fuel_sort_id' => $fuel, 'fueling_type_id' => 2]);
            $this->fill($extra, '2026-01-02', '500', '2', '100', ['fuel_sort_id' => $fuel, 'fueling_type_id' => 2]);
            DB::table('vehicle_energy_streams')->where('id', $stream)->update(['is_active' => false]);
        }
        DB::table('vehicle_energy_streams')->insert(['vehicle_id' => $v['id'], 'name' => 'Bez historie', 'medium_group' => 'diesel', 'quantity_unit' => 'l', 'consumption_method' => 'full_to_full', 'is_active' => false, 'created_at' => now(), 'updated_at' => now()]);
        $streams = $this->summary($v)['streams'];
        $this->assertCount(3, $streams);
        $this->assertSame('5.0000', $streams[0]['average_consumption']);
        foreach (array_slice($streams, 1) as $s) {
            $this->assertFalse($s['is_active']);
            $this->assertNull($s['average_consumption']);
            $this->assertSame('0.4000', $s['delivery_per_distance']);
            $this->assertSame('500.000', $s['accounted_distance']);
            $this->assertSame('150.0000', $s['costs'][0]['amount']);
        }
    }

    public function test_import_reversal_updates_interval_and_financial_totals(): void
    {
        $this->actingAs(User::factory()->create());
        $v = $this->vehicle();
        $this->fill($v, '2026-01-01', '1000', '40', '1600');
        $batch = $this->postJson("/api/v1/vehicles/{$v['id']}/imports", [
            'file' => UploadedFile::fake()->createWithContent('fuel.csv', "Date;Odometer;Quantity;Total price;Currency;Type;Fuel;Consumption;BC-Consumption\n02.01.2026;1500,000;25,0000;1000,0000;CZK;1;1;0;0"),
            'kind' => 'fueling', 'profile' => 'ccm', 'distance_unit' => 'km', 'quantity_unit' => 'l',
            'energy_stream_id' => $v['stream'], 'decimal_separator' => ',',
        ])->assertCreated()->json();
        $base = "/api/v1/vehicles/{$v['id']}/imports/{$batch['id']}";
        $batch = $this->postJson("$base/review", ['revision' => $batch['revision']])->assertOk()->json();
        $this->postJson("$base/confirm", ['revision' => $batch['revision'], 'review_token' => $batch['review_token'], 'request_key' => (string) Str::uuid(), 'acknowledged' => true])->assertOk();
        $s = $this->summary($v)['streams'][0];
        $this->assertSame('5.0000', $s['average_consumption']);
        $this->assertSame('2600.0000', $s['costs'][0]['amount']);
        $state = $this->getJson("$base/reversal")->assertOk()->json();
        $this->postJson("$base/revert", ['revision' => $state['revision'], 'review_token' => $state['review_token'], 'request_key' => (string) Str::uuid(), 'conflict_policy' => 'abort', 'acknowledged' => true])->assertOk();
        $s = $this->summary($v)['streams'][0];
        $this->assertNull($s['average_consumption']);
        $this->assertSame('1600.0000', $s['costs'][0]['amount']);
    }

    public function test_authentication_ownership_and_archived_read_access(): void
    {
        $this->getJson('/api/v1/vehicles/1/media-summary')->assertUnauthorized();
        $owner = User::factory()->create();
        $this->actingAs($owner);
        $v = $this->vehicle();
        DB::table('vehicles')->where('id', $v['id'])->update(['archived_at' => now()]);
        $this->summary($v);
        $this->actingAs(User::factory()->create())->getJson("/api/v1/vehicles/{$v['id']}/media-summary")->assertNotFound();
    }
}
