<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vehicles', function (Blueprint $table) {
            $table->string('trim', 100)->nullable();
            $table->unsignedSmallInteger('manufacture_year')->nullable();
            $table->string('transmission', 16)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('vehicles', function (Blueprint $table) {
            $table->dropColumn(['trim', 'manufacture_year', 'transmission']);
        });
    }
};
