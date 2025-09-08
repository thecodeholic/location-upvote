<?php

use App\Http\Controllers\GroupController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', function () {
    return Inertia::render('welcome');
})->name('home');

Route::post('/groups', [GroupController::class, 'store'])->name('groups.store');
Route::get('/g/{id}', [GroupController::class, 'show'])->name('groups.show');
