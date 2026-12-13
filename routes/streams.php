<?php

use App\Http\Controllers\StreamController;
use Illuminate\Support\Facades\Route;

Route::post('/vehicles/{vehicle}/streams', [StreamController::class, 'store']);
Route::patch('/vehicles/{vehicle}/streams/{stream}', [StreamController::class, 'update']);
