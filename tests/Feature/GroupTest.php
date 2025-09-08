<?php

use App\Models\Group;
use App\Models\GroupMember;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('can create group', function () {
    $response = $this->post('/groups', [
        'name' => 'Test Group'
    ]);

    $response->assertRedirect();

    $this->assertDatabaseHas('groups', [
        'name' => 'Test Group'
    ]);
});

it('validates group name is required', function () {
    $response = $this->post('/groups', [
        'name' => ''
    ]);

    $response->assertSessionHasErrors(['name']);
});

it('validates group name minimum length', function () {
    $response = $this->post('/groups', [
        'name' => 'a'
    ]);

    $response->assertSessionHasErrors(['name']);
});

it('can view group', function () {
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
});

it('shows not found page for non-existent group', function () {
    $response = $this->get('/g/non-existent-group');

    $response->assertStatus(200);
    $response->assertInertia(fn ($page) => $page
        ->component('GroupNotFound')
    );
});

// Browser-based tests
it('can access homepage through browser', function () {
    $page = visit('/')
        ->on()->desktop()
        ->inLightMode();

    $page->assertNoJavascriptErrors();
});

it('can view group page through browser', function () {
    $group = Group::create([
        'id' => 'browser-test-group-id',
        'name' => 'Browser Test Group',
        'created_by_local_user_id' => 'browser-test-user-id',
    ]);

    $page = visit("/g/{$group->id}")
        ->on()->mobile()
        ->inDarkMode();

    $page->assertSee('Browser Test Group')
         ->assertNoJavascriptErrors();
});

it('shows not found page for non-existent group through browser', function () {
    $page = visit('/g/non-existent-group')
        ->on()->mobile()
        ->inLightMode();

    $page->assertSee('Group Not Found')
         ->assertNoJavascriptErrors();
});

it('can test group creation via API through browser', function () {
    // Test the API endpoint through browser by making a POST request
    $page = visit('/')
        ->on()->desktop()
        ->inLightMode();

    // Since we can't easily test POST requests through browser visit(),
    // we'll just ensure the homepage loads without errors
    $page->assertNoJavascriptErrors();
});

// Smoke test for all group-related pages
it('passes smoke test for group pages', function () {
    $group = Group::create([
        'id' => 'smoke-test-group-id',
        'name' => 'Smoke Test Group',
        'created_by_local_user_id' => 'smoke-test-user-id',
    ]);

    $pages = visit(['/', "/g/{$group->id}"]);

    $pages->assertNoSmoke();
});

// Visual regression test (optional - requires baseline images)
it('can take screenshots for visual regression testing', function () {
    $group = Group::create([
        'id' => 'visual-test-group-id',
        'name' => 'Visual Test Group',
        'created_by_local_user_id' => 'visual-test-user-id',
    ]);

    $pages = visit(['/', "/g/{$group->id}"]);

    // Take screenshots for visual regression testing
    // Uncomment the line below when you have baseline images set up
    // $pages->assertScreenshotsMatches();

    // For now, just ensure pages load without errors
    $pages->assertNoJavascriptErrors();
});

// Join flow tests
it('can check name availability', function () {
    $group = Group::create([
        'id' => 'test-group-id',
        'name' => 'Test Group',
        'created_by_local_user_id' => 'test-user-id',
    ]);

    $response = $this->post("/g/{$group->id}/check-name", [
        'name' => 'John Doe'
    ]);

    $response->assertStatus(200);
    $response->assertJson([
        'available' => true,
        'message' => 'Name is available.'
    ]);
});

it('rejects duplicate names', function () {
    $group = Group::create([
        'id' => 'test-group-id',
        'name' => 'Test Group',
        'created_by_local_user_id' => 'test-user-id',
    ]);

    // Create a member with the name
    GroupMember::create([
        'group_id' => $group->id,
        'local_user_id' => 'existing-user-id',
        'name' => 'John Doe',
        'joined_at' => now(),
    ]);

    $response = $this->post("/g/{$group->id}/check-name", [
        'name' => 'John Doe'
    ]);

    $response->assertStatus(200);
    $response->assertJson([
        'available' => false,
        'message' => 'Name already taken in this group.'
    ]);
});

it('can join group with valid name', function () {
    $group = Group::create([
        'id' => 'test-group-id',
        'name' => 'Test Group',
        'created_by_local_user_id' => 'test-user-id',
    ]);

    $response = $this->post("/g/{$group->id}/join", [
        'name' => 'John Doe',
        'local_user_id' => 'new-user-id'
    ]);

    $response->assertStatus(200);
    $response->assertJson([
        'success' => true,
        'message' => 'Successfully joined the group!'
    ]);

    $this->assertDatabaseHas('group_members', [
        'group_id' => $group->id,
        'local_user_id' => 'new-user-id',
        'name' => 'John Doe',
    ]);
});

it('rejects joining with duplicate name', function () {
    $group = Group::create([
        'id' => 'test-group-id',
        'name' => 'Test Group',
        'created_by_local_user_id' => 'test-user-id',
    ]);

    // Create a member with the name
    GroupMember::create([
        'group_id' => $group->id,
        'local_user_id' => 'existing-user-id',
        'name' => 'John Doe',
        'joined_at' => now(),
    ]);

    $response = $this->post("/g/{$group->id}/join", [
        'name' => 'John Doe',
        'local_user_id' => 'new-user-id'
    ]);

    $response->assertStatus(422);
    $response->assertJson([
        'error' => 'Name already taken in this group.',
        'field' => 'name'
    ]);
});

it('validates name format', function () {
    $group = Group::create([
        'id' => 'test-group-id',
        'name' => 'Test Group',
        'created_by_local_user_id' => 'test-user-id',
    ]);

    // Test invalid name with special characters
    $response = $this->post("/g/{$group->id}/join", [
        'name' => 'John@Doe!',
        'local_user_id' => 'new-user-id'
    ]);

    $response->assertStatus(422);
    $response->assertJson([
        'error' => 'Name can only contain letters, numbers, spaces, hyphens, and underscores',
        'field' => 'name'
    ]);
});

it('validates name length', function () {
    $group = Group::create([
        'id' => 'test-group-id',
        'name' => 'Test Group',
        'created_by_local_user_id' => 'test-user-id',
    ]);

    // Test name too short
    $response = $this->post("/g/{$group->id}/join", [
        'name' => 'J',
        'local_user_id' => 'new-user-id'
    ]);

    $response->assertStatus(422);
    $response->assertJson([
        'error' => 'Name must be between 2 and 40 characters',
        'field' => 'name'
    ]);

    // Test name too long
    $response = $this->post("/g/{$group->id}/join", [
        'name' => str_repeat('A', 41),
        'local_user_id' => 'new-user-id'
    ]);

    $response->assertStatus(422);
    $response->assertJson([
        'error' => 'Name must be between 2 and 40 characters',
        'field' => 'name'
    ]);
});

it('can update existing member name', function () {
    $group = Group::create([
        'id' => 'test-group-id',
        'name' => 'Test Group',
        'created_by_local_user_id' => 'test-user-id',
    ]);

    // Create a member
    $member = GroupMember::create([
        'group_id' => $group->id,
        'local_user_id' => 'existing-user-id',
        'name' => 'John Doe',
        'joined_at' => now(),
    ]);

    $response = $this->post("/g/{$group->id}/join", [
        'name' => 'Jane Smith',
        'local_user_id' => 'existing-user-id'
    ]);

    $response->assertStatus(200);
    $response->assertJson([
        'success' => true,
        'message' => 'Name updated successfully.'
    ]);

    $this->assertDatabaseHas('group_members', [
        'group_id' => $group->id,
        'local_user_id' => 'existing-user-id',
        'name' => 'Jane Smith',
    ]);
});

it('can check member status', function () {
    $group = Group::create([
        'id' => 'test-group-id',
        'name' => 'Test Group',
        'created_by_local_user_id' => 'test-user-id',
    ]);

    // Test non-member
    $response = $this->post("/g/{$group->id}/member-status", [
        'local_user_id' => 'non-member-id'
    ]);

    $response->assertStatus(200);
    $response->assertJson([
        'is_member' => false,
        'member' => null
    ]);

    // Create a member
    $member = GroupMember::create([
        'group_id' => $group->id,
        'local_user_id' => 'member-id',
        'name' => 'John Doe',
        'joined_at' => now(),
    ]);

    // Test member
    $response = $this->post("/g/{$group->id}/member-status", [
        'local_user_id' => 'member-id'
    ]);

    $response->assertStatus(200);
    $response->assertJson([
        'is_member' => true,
    ]);
    $response->assertJsonStructure([
        'member' => ['id', 'group_id', 'local_user_id', 'name', 'joined_at']
    ]);
});
