<?php

namespace App\Http\Controllers;

use App\Models\Group;
use App\Models\GroupMember;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class GroupController extends Controller
{
    public function store(Request $request)
    {
        $request->validate([
            'name' => 'required|string|min:2|max:60|regex:/^[\p{L}\p{N}\s\-_]+$/u',
        ]);

        // Trim and collapse excess spaces
        $name = preg_replace('/\s+/', ' ', trim($request->name));

        // Generate high-entropy, non-guessable ID
        $id = Str::random(32);

        // Generate random local user ID (for first use)
        $localUserId = Str::random(16);

        $group = Group::create([
            'id' => $id,
            'name' => $name,
            'created_by_local_user_id' => $localUserId,
            'created_at' => now(),
        ]);

        return redirect()->route('groups.show', $group->id);
    }

    public function show($id)
    {
        $group = Group::with('locations')->find($id);

        if (!$group) {
            return Inertia::render('GroupNotFound');
        }

        return Inertia::render('Group', [
            'group' => $group,
        ]);
    }

    public function checkNameAvailability(Request $request, $id)
    {
        $request->validate([
            'name' => 'required|string|min:2|max:40',
        ]);

        $group = Group::find($id);
        if (!$group) {
            return response()->json(['error' => 'Group not found'], 404);
        }

        $name = trim($request->name);

        // Additional validation for Georgian letters and other Unicode characters
        if (!preg_match('/^[\p{L}\p{N}\s\-_]+$/u', $name)) {
            return response()->json([
                'available' => false,
                'message' => 'Name can only contain letters, numbers, spaces, hyphens, and underscores'
            ]);
        }

        $exists = GroupMember::where('group_id', $id)
            ->where('name', $name)
            ->exists();

        return response()->json([
            'available' => !$exists,
            'message' => $exists ? 'Name already taken in this group.' : 'Name is available.'
        ]);
    }

    public function join(Request $request, $id)
    {
        $request->validate([
            'name' => 'required|string|min:2|max:40',
            'local_user_id' => 'required|string|min:16|max:32',
        ]);

        $group = Group::find($id);
        if (!$group) {
            return response()->json(['error' => 'Group not found'], 404);
        }

        $name = trim($request->name);
        $localUserId = $request->local_user_id;

        // Additional validation for Georgian letters and other Unicode characters
        if (!preg_match('/^[\p{L}\p{N}\s\-_]+$/u', $name)) {
            return response()->json([
                'error' => 'Name can only contain letters, numbers, spaces, hyphens, and underscores',
                'field' => 'name'
            ], 422);
        }

        // Check if name is already taken
        $nameExists = GroupMember::where('group_id', $id)
            ->where('name', $name)
            ->exists();

        if ($nameExists) {
            return response()->json([
                'error' => 'Name already taken in this group.',
                'field' => 'name'
            ], 422);
        }

        // Check if user is already a member
        $existingMember = GroupMember::where('group_id', $id)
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
        $member = GroupMember::create([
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
    }

    public function getMemberStatus(Request $request, $id)
    {
        $request->validate([
            'local_user_id' => 'required|string|min:16|max:32',
        ]);

        $group = Group::find($id);
        if (!$group) {
            return response()->json(['error' => 'Group not found'], 404);
        }

        $member = GroupMember::where('group_id', $id)
            ->where('local_user_id', $request->local_user_id)
            ->first();

        return response()->json([
            'is_member' => $member !== null,
            'member' => $member
        ]);
    }
}
