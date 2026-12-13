<?php

use App\Http\Controllers\MediaSummaryController;
use Illuminate\Support\Facades\Route;

Route::get('/vehicles/{vehicle}/media-summary', [MediaSummaryController::class, 'show']);
