<?php

namespace App\Http\Controllers;

use App\Models\Group;
use App\Models\Location;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;

class LocationController extends Controller
{
    public function store(Request $request)
    {
        $request->validate([
            'group_id' => 'required|string',
            'name' => 'required|string|max:100',
            'latitude' => 'required|numeric|between:-90,90',
            'longitude' => 'required|numeric|between:-180,180',
        ]);

        // Check if group exists
        $group = Group::find($request->group_id);
        if (!$group) {
            return response()->json(['error' => 'Group not found'], 404);
        }

        // Generate random local user ID for the person adding the location
        $localUserId = Str::random(16);

        $location = Location::create([
            'group_id' => $request->group_id,
            'name' => $request->name,
            'latitude' => $request->latitude,
            'longitude' => $request->longitude,
            'added_by_local_user_id' => $localUserId,
        ]);

        return response()->json([
            'location' => $location,
            'message' => 'Location added successfully'
        ]);
    }

    public function index($groupId)
    {
        $group = Group::with('locations')->find($groupId);

        if (!$group) {
            return response()->json(['error' => 'Group not found'], 404);
        }

        return response()->json([
            'locations' => $group->locations
        ]);
    }

    public function destroy($id)
    {
        $location = Location::find($id);

        if (!$location) {
            return response()->json(['error' => 'Location not found'], 404);
        }

        $location->delete();

        return response()->json([
            'message' => 'Location deleted successfully'
        ]);
    }
}

