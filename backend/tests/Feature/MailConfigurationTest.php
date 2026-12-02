<?php

namespace Tests\Feature;

use Illuminate\Mail\Mailable;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class MailConfigurationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config([
            'mail.default' => 'smtp',
            'mail.mailers.smtp.host' => 'vacca.o2switch.net',
            'mail.mailers.smtp.username' => 'contact@mafolder.com',
            'mail.mailers.smtp.password' => 'fixture-private-password',
            'mail.from.address' => 'contact@mafolder.com',
        ]);
    }

    public function test_command_sends_a_test_immediately_without_waiting_for_a_worker(): void
    {
        Mail::fake();

        $this->artisan('sharing:mail-test', ['recipient' => 'contact@mafolder.com'])
            ->expectsOutput('SMTP accepted the test email. Check the recipient inbox and spam folder.')
            ->assertSuccessful();

        Mail::assertSent(Mailable::class, fn (Mailable $mail) => $mail->hasTo('contact@mafolder.com') && $mail->subject === 'MaFolder SMTP test');
        Mail::assertNothingQueued();
    }

    public function test_log_mailer_is_rejected_instead_of_reporting_fake_delivery_success(): void
    {
        Mail::fake();
        config(['mail.default' => 'log']);

        $this->artisan('sharing:mail-test', ['recipient' => 'contact@mafolder.com'])
            ->expectsOutput('The default mailer is not SMTP. Set MAIL_MAILER=smtp and refresh the configuration cache.')
            ->assertFailed();

        Mail::assertNothingSent();
    }

    public function test_missing_password_is_rejected_without_attempting_smtp(): void
    {
        Mail::fake();
        config(['mail.mailers.smtp.password' => null]);

        $this->artisan('sharing:mail-test', ['recipient' => 'contact@mafolder.com'])->assertFailed();

        Mail::assertNothingSent();
    }

    public function test_invalid_recipient_is_rejected_without_attempting_smtp(): void
    {
        Mail::fake();

        $this->artisan('sharing:mail-test', ['recipient' => 'not-an-email'])->assertFailed();

        Mail::assertNothingSent();
    }

    public function test_smtp_errors_do_not_expose_credentials_in_console_output(): void
    {
        Mail::shouldReceive('to')->once()->andThrow(new \RuntimeException('fixture-private-password'));

        $result = Artisan::call('sharing:mail-test', ['recipient' => 'contact@mafolder.com']);

        $this->assertSame(1, $result);
        $this->assertStringContainsString('SMTP test failed.', Artisan::output());
        $this->assertStringNotContainsString('fixture-private-password', Artisan::output());
    }
}
