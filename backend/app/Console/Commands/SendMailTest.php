<?php

namespace App\Console\Commands;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Mail\Mailable;
use Illuminate\Support\Facades\Mail;

#[Signature('sharing:mail-test {recipient : Email address to receive one SMTP test message}')]
#[Description('Send one SMTP test message without using the queue or displaying credentials')]
class SendMailTest extends Command
{
    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $recipient = (string) $this->argument('recipient');
        if (validator(['recipient' => $recipient], ['recipient' => 'required|email:rfc'])->fails()) {
            $this->error('Enter a valid recipient email address.');

            return self::FAILURE;
        }
        if (config('mail.default') !== 'smtp') {
            $this->error('The default mailer is not SMTP. Set MAIL_MAILER=smtp and refresh the configuration cache.');

            return self::FAILURE;
        }
        foreach (['mail.mailers.smtp.host', 'mail.mailers.smtp.username', 'mail.mailers.smtp.password', 'mail.from.address'] as $key) {
            if (! is_string(config($key)) || trim(config($key)) === '') {
                $this->error('SMTP configuration is incomplete. Configure MAIL_HOST, MAIL_USERNAME, MAIL_PASSWORD, and MAIL_FROM_ADDRESS.');

                return self::FAILURE;
            }
        }
        try {
            Mail::to($recipient)->send((new Mailable)
                ->subject('MaFolder SMTP test')
                ->html('<p>Your MaFolder application can send email through its SMTP server.</p><p>This is a configuration test, not a file transfer.</p>'));
        } catch (\Throwable $exception) {
            $this->error('SMTP test failed. Check the mailbox credentials, SMTP hostname, port, and SSL settings.');

            return self::FAILURE;
        }
        $this->info('SMTP accepted the test email. Check the recipient inbox and spam folder.');

        return self::SUCCESS;
    }
}
