<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class TransferTitleTest extends TestCase
{
    use RefreshDatabase;

    #[TestWith([[]])]
    #[TestWith([['title' => null]])]
    #[TestWith([['title' => '']])]
    #[TestWith([['title' => '   ']])]
    public function test_uses_first_filename_when_title_is_missing_or_blank(array $titleInput): void
    {
        $payload = array_merge(['files' => [['name' => 'first-report.pdf', 'size' => 12], ['name' => 'second-report.pdf', 'size' => 20]]], $titleInput);

        $response = $this->postJson('/api/v1/transfers', $payload);

        $response->assertCreated()->assertJsonPath('data.title', 'first-report.pdf');
        $this->assertDatabaseHas('transfers', ['id' => $response->json('data.id'), 'title' => 'first-report.pdf']);
    }

    public function test_truncates_multibyte_filename_to_100_characters(): void
    {
        $filename = str_repeat('é', 120).'.pdf';

        $response = $this->postJson('/api/v1/transfers', ['files' => [['name' => $filename, 'size' => 12]]]);

        $response->assertCreated()->assertJsonPath('data.title', str_repeat('é', 100));
        $this->assertDatabaseHas('transfers', ['id' => $response->json('data.id'), 'title' => str_repeat('é', 100)]);
    }

    public function test_keeps_an_explicit_title_of_100_characters(): void
    {
        $title = str_repeat('a', 100);

        $response = $this->postJson('/api/v1/transfers', ['title' => $title, 'files' => [['name' => 'report.pdf', 'size' => 12]]]);

        $response->assertCreated()->assertJsonPath('data.title', $title);
        $this->assertDatabaseHas('transfers', ['id' => $response->json('data.id'), 'title' => $title]);
    }

    public function test_rejects_a_title_over_100_characters_with_422_and_reserves_no_storage(): void
    {
        $response = $this->postJson('/api/v1/transfers', ['title' => str_repeat('a', 101), 'files' => [['name' => 'report.pdf', 'size' => 12]]]);

        $response->assertUnprocessable()->assertJsonValidationErrors('title');
        $this->assertDatabaseCount('transfers', 0);
        $this->assertDatabaseCount('storage_reservations', 0);
    }

    public function test_clearing_a_title_uses_the_filename_and_rename_limit_is_enforced(): void
    {
        $created = $this->postJson('/api/v1/transfers', ['title' => 'Custom title', 'files' => [['name' => 'report.pdf', 'size' => 12]]])->assertCreated()->json();
        $this->withHeader('X-Management-Token', $created['management_token']);
        $url = '/api/v1/transfers/'.$created['data']['id'];

        $this->patchJson($url, ['title' => ''])->assertOk()->assertJsonPath('data.title', 'report.pdf');
        $this->patchJson($url, ['title' => str_repeat('b', 101)])->assertUnprocessable()->assertJsonValidationErrors('title');

        $this->assertDatabaseHas('transfers', ['id' => $created['data']['id'], 'title' => 'report.pdf']);
    }
}
