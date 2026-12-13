<?php

use App\Http\Controllers\GarageController;
use Illuminate\Support\Facades\Route;

Route::get('/vehicles/{vehicle}/odometer', [GarageController::class, 'odometer']);
