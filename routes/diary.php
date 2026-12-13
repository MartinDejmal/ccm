<?php

use App\Http\Controllers\DiaryController;
use Illuminate\Support\Facades\Route;

Route::get('/vehicles/{vehicle}/diary', [DiaryController::class, 'show']);
