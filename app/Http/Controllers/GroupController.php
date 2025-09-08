<?php

namespace App\Http\Controllers;

use App\Models\Group;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;

class GroupController extends Controller
{
    public function store(Request $request)
    {
        $request->validate([
            'name' => 'required|string|min:2|max:60',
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
        $group = Group::find($id);

        if (!$group) {
            return Inertia::render('GroupNotFound');
        }

        return Inertia::render('Group', [
            'group' => $group,
        ]);
    }
}
