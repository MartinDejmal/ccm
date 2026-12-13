<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class VehicleOverviewTest extends TestCase
{
    use RefreshDatabase;

    private function vehicle(array $extra = []): array
    {
        return $this->postJson('/api/v1/vehicles', $extra + [
            'name' => 'Test vehicle', 'distance_unit' => 'mi', 'currency_code' => 'CZK', 'fuel_sort_id' => 1,
        ])->assertCreated()->json();
    }

    private function event(string $vehicle, string $date, ?string $odometer, int $sequence = 0, string $kind = 'expense'): int
    {
        return DB::table('vehicle_events')->insertGetId([
            'vehicle_id' => $vehicle, 'request_key' => (string) Str::uuid(), 'request_hash' => str_repeat('0', 64),
            'kind' => $kind, 'occurred_on' => $date, 'day_sequence' => $sequence, 'odometer' => $odometer,
            'amount' => '0', 'currency_code' => 'CZK', 'created_by' => auth()->id(),
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function test_latest_reading_uses_both_event_kinds_order_and_excludes_deleted_or_empty_values(): void
    {
        $this->actingAs(User::factory()->create());
        $v = $this->vehicle(['initial_odometer' => '100']);
        $url = "/api/v1/vehicles/{$v['id']}/odometer";
        $this->event($v['id'], '2026-01-01', '999', 0, 'fueling');
        $first = $this->event($v['id'], '2026-02-01', '30', 1);
        $last = $this->event($v['id'], '2026-02-01', '0', 2, 'fueling');
        $this->event($v['id'], '2026-03-01', null);
        $this->getJson($url.'?from=2027-01-01')->assertOk()->assertJsonPath('value', '0.000')->assertJsonPath('distance_unit', 'mi')->assertJsonPath('occurred_on', '2026-02-01')->assertJsonPath('uncertain', false);
        DB::table('vehicle_events')->where('id', $last)->update(['deleted_at' => now()]);
        $this->getJson($url)->assertJsonPath('value', '30.000');
        DB::table('vehicle_events')->where('id', $first)->update(['deleted_at' => now()]);
        $this->getJson($url)->assertJsonPath('value', '999.000');
        $this->actingAs(User::factory()->create())->getJson($url)->assertNotFound();
    }

    public function test_uncertain_same_day_order_is_reported_but_deterministic(): void
    {
        $this->actingAs(User::factory()->create());
        $v = $this->vehicle();
        $url = "/api/v1/vehicles/{$v['id']}/odometer";
        $this->event($v['id'], '2026-01-01', '100');
        $this->event($v['id'], '2026-01-01', '90');
        $this->getJson($url)->assertJsonPath('value', '90.000')->assertJsonPath('uncertain', true);
        $this->event($v['id'], '2026-02-01', '85', 2);
        $this->event($v['id'], '2026-02-01', '80', 2);
        $this->getJson($url)->assertJsonPath('value', '80.000')->assertJsonPath('uncertain', true);
    }

    public function test_initial_zero_and_missing_reading_are_distinct(): void
    {
        $this->actingAs(User::factory()->create());
        $v = $this->vehicle(['initial_odometer' => '0']);
        $this->getJson("/api/v1/vehicles/{$v['id']}/odometer")->assertJsonPath('value', '0.000')->assertJsonPath('source', 'initial')->assertJsonPath('occurred_on', null);
        $v = $this->vehicle();
        $this->getJson("/api/v1/vehicles/{$v['id']}/odometer")->assertJsonPath('value', null)->assertJsonPath('source', 'unknown');
    }

    public function test_optional_technical_details_are_validated_revisioned_and_audited(): void
    {
        $this->actingAs(User::factory()->create());
        $v = $this->vehicle(['trim' => 'Comfort', 'manufacture_year' => 2005, 'transmission' => 'manual', 'registration_plate' => 'AB-CD 123']);
        $this->assertSame(2005, $v['manufacture_year']);
        $v['trim'] = 'Sport';
        $v['transmission'] = 'automatic';
        $url = "/api/v1/vehicles/{$v['id']}";
        $this->putJson($url, $v)->assertOk()->assertJsonPath('revision', 2)->assertJsonPath('trim', 'Sport')->assertJsonPath('registration_plate', 'AB-CD 123');
        $this->putJson($url, $v)->assertConflict();
        $audit = DB::table('vehicle_revisions')->where('action', 'update')->first();
        $this->assertSame('Comfort', json_decode($audit->before_snapshot, true)['trim']);
        $this->assertSame('Sport', json_decode($audit->after_snapshot, true)['trim']);
        $v['revision'] = 2;
        $v['trim'] = str_repeat('x', 101);
        $v['manufacture_year'] = 99;
        $v['transmission'] = 'invalid';
        $this->putJson($url, $v)->assertUnprocessable()->assertJsonValidationErrors(['trim', 'manufacture_year', 'transmission']);
    }
}
