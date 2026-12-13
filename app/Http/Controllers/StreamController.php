<?php

namespace App\Http\Controllers;

use App\Models\Vehicle;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StreamController extends Controller
{
    private function vehicle(Request $request, string $id): Vehicle
    {
        return Vehicle::where('owner_id', $request->user()->id)->findOrFail($id);
    }

    private function snapshot(Vehicle $vehicle): array
    {
        return $vehicle->toArray() + ['streams' => DB::table('vehicle_energy_streams')->where('vehicle_id', $vehicle->id)->orderBy('id')->get()->all()];
    }

    public function store(Request $request, string $vehicle)
    {
        return $this->mutate($request, $vehicle);
    }

    public function update(Request $request, string $vehicle, string $stream)
    {
        return $this->mutate($request, $vehicle, $stream);
    }

    private function mutate(Request $request, string $vehicle, ?string $stream = null)
    {
        $this->vehicle($request, $vehicle);
        if ($stream !== null) {
            abort_unless(DB::table('vehicle_energy_streams')->where('vehicle_id', $vehicle)->where('id', $stream)->exists(), 404);
        }
        $data = $request->validate([
            'revision' => 'required|integer|min:1',
            'name' => ($stream ? 'sometimes' : 'nullable').'|string|max:100',
            'fuel_sort_id' => $stream ? 'prohibited' : 'required|exists:fuel_sorts,id',
            'is_active' => $stream ? 'sometimes|boolean' : 'prohibited',
            'medium_group' => 'prohibited', 'quantity_unit' => 'prohibited', 'consumption_method' => 'prohibited',
        ]);

        return DB::transaction(function () use ($request, $vehicle, $stream, $data) {
            $v = Vehicle::where('owner_id', $request->user()->id)->lockForUpdate()->findOrFail($vehicle);
            abort_if($v->revision !== (int) $data['revision'], 409, 'Vozidlo bylo mezitím změněno. Načtěte aktuální údaje.');
            abort_if($v->archived_at, 409, 'Archivované vozidlo je pouze pro čtení.');
            $before = $this->snapshot($v);
            $query = DB::table('vehicle_energy_streams')->where('vehicle_id', $v->id);
            if ($stream !== null) {
                $current = (clone $query)->where('id', $stream)->first();
                abort_unless($current, 404);
                $values = ['name' => $data['name'] ?? $current->name, 'is_active' => $data['is_active'] ?? (bool) $current->is_active];
                $group = $current->medium_group;
                if (! $values['is_active'] && ! (clone $query)->where('id', '!=', $stream)->where('is_active', true)->exists()) {
                    throw ValidationException::withMessages(['is_active' => 'Vozidlo musí mít alespoň jedno aktivní médium.']);
                }
            } else {
                $fuel = DB::table('fuel_sorts')->find($data['fuel_sort_id']);
                $group = $fuel->medium_group;
                $values = ['name' => $data['name'] ?? $fuel->name, 'is_active' => true,
                    'medium_group' => $group, 'quantity_unit' => $fuel->quantity_unit,
                    'consumption_method' => in_array($group, ['electricity', 'additive']) ? 'delivery_only' : 'full_to_full'];
            }
            $values['name'] = trim($values['name']);
            $normalized = mb_strtolower($values['name']);
            $duplicate = (clone $query)->where('medium_group', $group)->when($stream, fn ($q) => $q->where('id', '!=', $stream))->get()
                ->contains(fn ($other) => mb_strtolower(trim($other->name)) === $normalized);
            if ($normalized === '' || $duplicate) {
                throw ValidationException::withMessages(['name' => 'Zadejte rozlišitelný název média v této skupině.']);
            }
            $values['updated_at'] = now();
            if ($stream !== null) {
                (clone $query)->where('id', $stream)->update($values);
            } else {
                $stream = (string) DB::table('vehicle_energy_streams')->insertGetId($values + ['vehicle_id' => $v->id, 'created_at' => now()]);
            }
            $v->revision++;
            $v->save();
            DB::table('vehicle_revisions')->insert([
                'vehicle_id' => $v->id, 'actor_id' => $request->user()->id,
                'action' => isset($data['fuel_sort_id']) ? 'stream_create' : 'stream_update',
                'before_snapshot' => json_encode($before, JSON_THROW_ON_ERROR),
                'after_snapshot' => json_encode($this->snapshot($v), JSON_THROW_ON_ERROR), 'created_at' => now(),
            ]);
            $result = (array) (clone $query)->where('id', $stream)->first();
            $result['id'] = (string) $result['id'];
            $result['vehicle_id'] = (string) $result['vehicle_id'];
            $result['is_active'] = (bool) $result['is_active'];

            return response()->json(['vehicle' => $v, 'stream' => $result], isset($data['fuel_sort_id']) ? 201 : 200);
        });
    }
}
