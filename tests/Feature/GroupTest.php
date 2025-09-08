<?php

namespace Tests\Feature;

use App\Models\Group;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class GroupTest extends TestCase
{
    use RefreshDatabase;

    public function test_can_create_group()
    {
        $response = $this->post('/groups', [
            'name' => 'Test Group'
        ]);

        $response->assertRedirect();

        $this->assertDatabaseHas('groups', [
            'name' => 'Test Group'
        ]);
    }

    public function test_group_name_validation()
    {
        $response = $this->post('/groups', [
            'name' => ''
        ]);

        $response->assertSessionHasErrors(['name']);
    }

    public function test_group_name_length_validation()
    {
        $response = $this->post('/groups', [
            'name' => 'a'
        ]);

        $response->assertSessionHasErrors(['name']);
    }

    public function test_can_view_group()
    {
        $group = Group::create([
            'id' => 'test-group-id',
            'name' => 'Test Group',
            'created_by_local_user_id' => 'test-user-id',
        ]);

        $response = $this->get("/g/{$group->id}");

        $response->assertStatus(200);
        $response->assertInertia(fn ($page) => $page
            ->component('Group')
            ->has('group')
            ->where('group.name', 'Test Group')
        );
    }

    public function test_group_not_found()
    {
        $response = $this->get('/g/non-existent-group');

        $response->assertStatus(200);
        $response->assertInertia(fn ($page) => $page
            ->component('GroupNotFound')
        );
    }
}
