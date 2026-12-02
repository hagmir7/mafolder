<?php

namespace Tests\Feature;

use App\Jobs\SendTransferEmail;
use App\Mail\TransferLinkMail;
use App\Models\Transfer;
use App\Models\TransferEmailDelivery;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class TransferEmailTest extends TestCase
{
    use RefreshDatabase;

    private function ready(?User $user = null): Transfer
    {
        Queue::fake()->except([SendTransferEmail::class]);
        Mail::fake();
        $this->actingAs($user ?? User::factory()->create());
        $created = $this->postJson('/api/v1/transfers', ['files' => [['name' => 'report.pdf', 'size' => 12]]])->assertCreated()->json();
        $transfer = Transfer::findOrFail($created['data']['id']);
        $transfer->update(['state' => 'ready']);

        return $transfer;
    }

    public function test_guests_and_unverified_users_cannot_send(): void
    {
        $this->postJson('/api/v1/transfers/00000000-0000-0000-0000-000000000000/email', ['to' => 'recipient@example.test'])->assertUnauthorized();
        $transfer = $this->ready(User::factory()->unverified()->create());
        $this->postJson('/api/v1/transfers/'.$transfer->id.'/email', ['to' => 'recipient@example.test'])->assertForbidden();
        Queue::assertNotPushed(SendTransferEmail::class);
    }

    public function test_sending_happens_immediately_and_duplicate_requests_do_not_send_again(): void
    {
        $transfer = $this->ready();
        $url = '/api/v1/transfers/'.$transfer->id.'/email';
        $first = $this->postJson($url, ['to' => 'recipient@example.test'])->assertOk()->assertJsonPath('state', 'sent')->json();
        $this->postJson($url, ['to' => 'recipient@example.test'])->assertOk()->assertJsonPath('id', $first['id']);

        Queue::assertNotPushed(SendTransferEmail::class);
        Mail::assertSentCount(1);
        $this->assertDatabaseHas('transfer_email_deliveries', ['id' => $first['id'], 'sender_email' => $transfer->user->email]);
        $this->getJson($url.'/'.$first['id'])->assertOk()->assertJsonPath('to', 'recipient@example.test');
    }

    public function test_another_account_cannot_send_or_read_the_delivery(): void
    {
        $transfer = $this->ready();
        $url = '/api/v1/transfers/'.$transfer->id.'/email';
        $id = $this->postJson($url, ['to' => 'recipient@example.test'])->assertOk()->json('id');
        $this->actingAs(User::factory()->create());

        $this->postJson($url, ['to' => 'another@example.test'])->assertForbidden();
        $this->getJson($url.'/'.$id)->assertForbidden();
    }

    public function test_invalid_recipients_and_forged_sender_addresses_are_rejected(): void
    {
        $transfer = $this->ready();
        $url = '/api/v1/transfers/'.$transfer->id.'/email';
        $this->postJson($url, ['to' => 'invalid-address'])->assertUnprocessable()->assertJsonValidationErrors('to');
        $this->postJson($url, ['to' => 'recipient@example.test', 'from' => 'forged@example.test'])->assertUnprocessable()->assertJsonValidationErrors('from');
        $this->assertDatabaseCount('transfer_email_deliveries', 0);
    }

    #[TestWith(['uploading'])]
    #[TestWith(['revoked'])]
    #[TestWith(['expired'])]
    public function test_unavailable_transfers_cannot_be_emailed(string $state): void
    {
        $transfer = $this->ready();
        $transfer->update(['state' => $state]);

        $this->postJson('/api/v1/transfers/'.$transfer->id.'/email', ['to' => 'recipient@example.test'])->assertConflict();
        Queue::assertNotPushed(SendTransferEmail::class);
    }

    public function test_job_sends_the_public_link_once_with_verified_reply_to_and_no_attachment(): void
    {
        Mail::fake();
        $transfer = $this->ready();
        $id = $this->postJson('/api/v1/transfers/'.$transfer->id.'/email', ['to' => 'recipient@example.test'])->assertOk()->json('id');

        (new SendTransferEmail($id))->handle();
        (new SendTransferEmail($id))->handle();

        Mail::assertSent(TransferLinkMail::class, function (TransferLinkMail $mail) use ($transfer) {
            $this->assertSame($transfer->user->email, $mail->envelope()->replyTo[0]->address);
            $this->assertSame(rtrim(config('sharing.frontend'), '/').'/t/'.$transfer->token, $mail->transferUrl);
            $this->assertSame([], $mail->attachments());
            $mail->assertSeeInHtml($transfer->title);

            return $mail->hasTo('recipient@example.test');
        });
        Mail::assertSentCount(1);
        $this->assertDatabaseHas('transfer_email_deliveries', ['id' => $id, 'state' => 'sent']);
    }

    #[TestWith(['revoked'])]
    #[TestWith(['unverified'])]
    #[TestWith(['sender-changed'])]
    public function test_job_cancels_if_transfer_or_sender_is_no_longer_eligible(string $reason): void
    {
        Mail::fake();
        $transfer = $this->ready();
        $id = TransferEmailDelivery::create(['transfer_id' => $transfer->id, 'recipient' => 'recipient@example.test', 'sender_email' => $transfer->user->email, 'state' => 'queued'])->id;
        if ($reason === 'revoked') {
            $transfer->update(['state' => 'revoked']);
        } elseif ($reason === 'unverified') {
            $transfer->user->forceFill(['email_verified_at' => null])->save();
        } else {
            $transfer->user->update(['email' => 'changed@example.test']);
        }
        (new SendTransferEmail($id))->handle();

        Mail::assertNothingSent();
        $this->assertDatabaseHas('transfer_email_deliveries', ['id' => $id, 'state' => 'cancelled']);
    }

    public function test_failed_delivery_can_be_retried_without_creating_another_record(): void
    {
        $transfer = $this->ready();
        $url = '/api/v1/transfers/'.$transfer->id.'/email';
        $id = TransferEmailDelivery::create(['transfer_id' => $transfer->id, 'recipient' => 'recipient@example.test', 'sender_email' => $transfer->user->email, 'state' => 'queued'])->id;
        (new SendTransferEmail($id))->failed(new \RuntimeException('Mail server unavailable'));
        $this->postJson($url, ['to' => 'recipient@example.test'])->assertOk()->assertJsonPath('id', $id)->assertJsonPath('state', 'sent');

        Queue::assertNotPushed(SendTransferEmail::class);
        Mail::assertSentCount(1);
        $this->assertDatabaseCount('transfer_email_deliveries', 1);
    }

    public function test_an_existing_queued_delivery_is_sent_without_waiting_for_the_worker(): void
    {
        $transfer = $this->ready();
        $delivery = TransferEmailDelivery::create(['transfer_id' => $transfer->id, 'recipient' => 'recipient@example.test', 'sender_email' => $transfer->user->email, 'state' => 'queued']);

        $this->postJson('/api/v1/transfers/'.$transfer->id.'/email', ['to' => 'recipient@example.test'])->assertOk()->assertJsonPath('id', $delivery->id)->assertJsonPath('state', 'sent');
        (new SendTransferEmail($delivery->id))->handle();

        Mail::assertSentCount(1);
    }

    public function test_smtp_failure_returns_a_retryable_error_and_does_not_report_sent(): void
    {
        $transfer = $this->ready();
        Mail::shouldReceive('to')->once()->andThrow(new \RuntimeException('SMTP test outage'));

        $this->postJson('/api/v1/transfers/'.$transfer->id.'/email', ['to' => 'recipient@example.test'])->assertStatus(503)->assertJsonPath('state', 'failed');

        $this->assertDatabaseHas('transfer_email_deliveries', ['transfer_id' => $transfer->id, 'state' => 'failed']);
    }

    public function test_a_delivery_already_being_sent_is_not_sent_twice(): void
    {
        $transfer = $this->ready();
        $delivery = TransferEmailDelivery::create(['transfer_id' => $transfer->id, 'recipient' => 'recipient@example.test', 'sender_email' => $transfer->user->email, 'state' => 'queued']);
        $job = new SendTransferEmail($delivery->id);
        $lock = Cache::lock($job->middleware()[0]->getLockKey($job), 90);
        $this->assertTrue($lock->get());

        try {
            $this->postJson('/api/v1/transfers/'.$transfer->id.'/email', ['to' => 'recipient@example.test'])->assertAccepted()->assertJsonPath('state', 'queued');
            Mail::assertNothingSent();
        } finally {
            $lock->release();
        }
        $this->postJson('/api/v1/transfers/'.$transfer->id.'/email', ['to' => 'recipient@example.test'])->assertOk()->assertJsonPath('state', 'sent');
        Mail::assertSentCount(1);
    }
}
