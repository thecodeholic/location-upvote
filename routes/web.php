<?php

use App\Http\Controllers\GroupController;
use Exception;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', function () {
    return Inertia::render('welcome');
})->name('home');

Route::post('/groups', [GroupController::class, 'store'])->name('groups.store');
Route::get('/g/{id}', [GroupController::class, 'show'])->name('groups.show');

// Group join endpoints - simplified inline handlers
Route::post('/g/{id}/check-name', function (Request $request, $id) {
    try {
        $name = trim($request->input('name', ''));

        if (empty($name)) {
            return response()->json([
                'available' => false,
                'message' => 'Name is required'
            ]);
        }

        // Check if group exists
        $group = \App\Models\Group::find($id);
        if (!$group) {
            return response()->json(['error' => 'Group not found'], 404);
        }

        // Check if name is taken
        $exists = \App\Models\GroupMember::where('group_id', $id)
            ->where('name', $name)
            ->exists();

        return response()->json([
            'available' => !$exists,
            'message' => $exists ? 'Name already taken in this group.' : 'Name is available.'
        ]);

    } catch (Exception $e) {
        return response()->json(['error' => 'Server error: ' . $e->getMessage()], 500);
    }
})->name('groups.check-name');

Route::post('/g/{id}/join', function (Request $request, $id) {
    try {
        $name = trim($request->input('name', ''));
        $localUserId = $request->input('local_user_id', '');

        if (empty($name) || empty($localUserId)) {
            return response()->json([
                'error' => 'Name and local user ID are required',
                'field' => 'name'
            ], 422);
        }

        // Check if group exists
        $group = \App\Models\Group::find($id);
        if (!$group) {
            return response()->json(['error' => 'Group not found'], 404);
        }

        // Check if name is already taken
        $nameExists = \App\Models\GroupMember::where('group_id', $id)
            ->where('name', $name)
            ->exists();

        if ($nameExists) {
            return response()->json([
                'error' => 'Name already taken in this group.',
                'field' => 'name'
            ], 422);
        }

        // Check if user is already a member
        $existingMember = \App\Models\GroupMember::where('group_id', $id)
            ->where('local_user_id', $localUserId)
            ->first();

        if ($existingMember) {
            // Update existing member's name
            $existingMember->update(['name' => $name]);
            return response()->json([
                'success' => true,
                'member' => $existingMember,
                'message' => 'Name updated successfully.'
            ]);
        }

        // Create new member
        $member = \App\Models\GroupMember::create([
            'group_id' => $id,
            'local_user_id' => $localUserId,
            'name' => $name,
            'joined_at' => now(),
        ]);

        return response()->json([
            'success' => true,
            'member' => $member,
            'message' => 'Successfully joined the group!'
        ]);

    } catch (Exception $e) {
        return response()->json(['error' => 'Server error: ' . $e->getMessage()], 500);
    }
})->name('groups.join');

Route::post('/g/{id}/member-status', function (Request $request, $id) {
    try {
        $localUserId = $request->input('local_user_id', '');

        if (empty($localUserId)) {
            return response()->json(['error' => 'Local user ID is required'], 422);
        }

        // Check if group exists
        $group = \App\Models\Group::find($id);
        if (!$group) {
            return response()->json(['error' => 'Group not found'], 404);
        }

        $member = \App\Models\GroupMember::where('group_id', $id)
            ->where('local_user_id', $localUserId)
            ->first();

        return response()->json([
            'is_member' => $member !== null,
            'member' => $member
        ]);

    } catch (Exception $e) {
        return response()->json(['error' => 'Server error: ' . $e->getMessage()], 500);
    }
})->name('groups.member-status');

