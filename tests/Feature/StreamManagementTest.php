<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class StreamManagementTest extends TestCase
{
    use RefreshDatabase;

    private function vehicle(): array
    {
        return $this->postJson('/api/v1/vehicles', ['name' => 'Dvě média', 'distance_unit' => 'km', 'currency_code' => 'CZK', 'fuel_sort_id' => 1])->assertCreated()->json();
    }

    private function fueling(string $stream, int $fuel = 1): array
    {
        return ['request_key' => (string) Str::uuid(), 'kind' => 'fueling', 'occurred_on' => '2026-12-01',
            'amount' => '1600.1234', 'currency_code' => 'CZK', 'odometer' => '1000', 'quantity' => '40.1234',
            'energy_stream_id' => $stream, 'fuel_sort_id' => $fuel, 'fueling_type_id' => 1];
    }

    public function test_additive_lifecycle_preserves_history_and_audits_stream_snapshots(): void
    {
        $this->actingAs(User::factory()->create());
        $id = $this->vehicle()['id'];
        $diesel = $this->getJson("/api/v1/vehicles/$id/streams")->json('0.id');
        $event = $this->postJson("/api/v1/vehicles/$id/events", $this->fueling($diesel))->assertCreated()->json('event');
        $before = DB::table('fuelings')->where('event_id', $event['id'])->first();
        $fuel = DB::table('fuel_sorts')->where('medium_group', 'additive')->first();
        $adblue = $this->postJson("/api/v1/vehicles/$id/streams", ['revision' => 1, 'fuel_sort_id' => $fuel->id, 'name' => 'AdBlue'])
            ->assertCreated()->assertJsonPath('vehicle.revision', 2)->assertJsonPath('stream.consumption_method', 'delivery_only')->json('stream.id');
        $this->patchJson("/api/v1/vehicles/$id/streams/$adblue", ['revision' => 2, 'name' => 'AdBlue doplňování'])->assertOk()->assertJsonPath('vehicle.revision', 3);
        $this->patchJson("/api/v1/vehicles/$id/streams/$adblue", ['revision' => 3, 'is_active' => false])->assertOk()->assertJsonPath('stream.is_active', false);
        $this->getJson("/api/v1/vehicles/$id/streams")->assertJsonCount(2);
        $this->postJson("/api/v1/vehicles/$id/events", $this->fueling($adblue, $fuel->id))->assertUnprocessable();
        $this->patchJson("/api/v1/vehicles/$id/streams/$adblue", ['revision' => 4, 'is_active' => true])->assertOk()->assertJsonPath('stream.id', $adblue);
        $this->assertEquals($before, DB::table('fuelings')->where('event_id', $event['id'])->first());
        $this->assertDatabaseCount('vehicle_events', 1);
        $this->getJson("/api/v1/vehicles/$id/summary")->assertJsonPath('0.total', '1600.1234');
        $audit = DB::table('vehicle_revisions')->where('action', 'stream_create')->first();
        $this->assertCount(1, json_decode($audit->before_snapshot, true)['streams']);
        $this->assertCount(2, json_decode($audit->after_snapshot, true)['streams']);
    }

    public function test_names_last_active_immutable_metadata_and_stale_revision(): void
    {
        $this->actingAs(User::factory()->create());
        $id = $this->vehicle()['id'];
        $stream = $this->getJson("/api/v1/vehicles/$id/streams")->json('0.id');
        $this->patchJson("/api/v1/vehicles/$id/streams/$stream", ['revision' => 1, 'is_active' => false])->assertUnprocessable()->assertJsonValidationErrors('is_active');
        $this->postJson("/api/v1/vehicles/$id/streams", ['revision' => 1, 'fuel_sort_id' => 1, 'name' => ' diesel '])->assertUnprocessable()->assertJsonValidationErrors('name');
        $second = $this->postJson("/api/v1/vehicles/$id/streams", ['revision' => 1, 'fuel_sort_id' => 2, 'name' => 'Přídavná nádrž'])->assertCreated()->json('stream.id');
        $this->patchJson("/api/v1/vehicles/$id/streams/$second", ['revision' => 1, 'name' => 'Zastaralý požadavek'])->assertConflict();
        $this->patchJson("/api/v1/vehicles/$id/streams/$second", ['revision' => 2, 'name' => 'DIESEL'])->assertUnprocessable();
        foreach (['medium_group' => 'additive', 'quantity_unit' => 'kg', 'consumption_method' => 'delivery_only', 'fuel_sort_id' => 1] as $key => $value) {
            $this->patchJson("/api/v1/vehicles/$id/streams/$second", ['revision' => 2, $key => $value])->assertUnprocessable()->assertJsonValidationErrors($key);
        }
        $this->assertDatabaseCount('vehicle_revisions', 2);
        $this->getJson("/api/v1/vehicles/$id")->assertJsonPath('revision', 2);
    }

    public function test_owner_archive_and_fuel_compatibility_are_enforced(): void
    {
        $owner = User::factory()->create();
        $this->actingAs($owner);
        $id = $this->vehicle()['id'];
        $stream = $this->getJson("/api/v1/vehicles/$id/streams")->json('0.id');
        $other = $this->vehicle()['id'];
        $otherStream = $this->getJson("/api/v1/vehicles/$other/streams")->json('0.id');
        $this->patchJson("/api/v1/vehicles/$id/streams/$otherStream", ['revision' => 1, 'name' => 'Cizí'])->assertNotFound();
        $this->postJson("/api/v1/vehicles/$id/events", $this->fueling($otherStream))->assertUnprocessable();
        $incompatible = DB::table('fuel_sorts')->where('medium_group', 'electricity')->value('id');
        $this->postJson("/api/v1/vehicles/$id/events", $this->fueling($stream, $incompatible))->assertUnprocessable();
        $this->actingAs(User::factory()->create());
        $this->getJson("/api/v1/vehicles/$id/streams")->assertNotFound();
        $this->postJson("/api/v1/vehicles/$id/streams", ['revision' => 1, 'fuel_sort_id' => 1])->assertNotFound();
        $this->patchJson("/api/v1/vehicles/$id/streams/$stream", ['revision' => 1, 'name' => 'Cizí'])->assertNotFound();
        $this->actingAs($owner);
        $this->patchJson("/api/v1/vehicles/$id/archive", ['revision' => 1, 'archived' => true])->assertOk();
        $this->postJson("/api/v1/vehicles/$id/streams", ['revision' => 2, 'fuel_sort_id' => 2])->assertConflict();
        $this->patchJson("/api/v1/vehicles/$id/streams/$stream", ['revision' => 2, 'name' => 'Archiv'])->assertConflict();
        $this->assertDatabaseCount('vehicle_events', 0);
    }

    public function test_csv_preview_cannot_use_inactive_stream(): void
    {
        $this->actingAs(User::factory()->create());
        $id = $this->vehicle()['id'];
        $stream = $this->getJson("/api/v1/vehicles/$id/streams")->json('0.id');
        $this->postJson("/api/v1/vehicles/$id/streams", ['revision' => 1, 'fuel_sort_id' => 1, 'name' => 'Druhá nádrž'])->assertCreated();
        $this->patchJson("/api/v1/vehicles/$id/streams/$stream", ['revision' => 2, 'is_active' => false])->assertOk();
        $this->postJson("/api/v1/vehicles/$id/imports", [
            'file' => UploadedFile::fake()->createWithContent('fuel.csv', "Date;Fuel;Quantity;Total price;Currency\n01.12.2026;1;20;800;CZK"),
            'kind' => 'fueling', 'profile' => 'spritmonitor', 'decimal_separator' => ',', 'distance_unit' => 'km',
            'quantity_unit' => 'l', 'energy_stream_id' => $stream,
        ])->assertUnprocessable();
        $this->assertDatabaseCount('vehicle_events', 0);
        $this->assertDatabaseCount('import_batches', 0);
    }
}
