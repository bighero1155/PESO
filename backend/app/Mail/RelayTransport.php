<?php

namespace App\Mail;

use App\Services\RelayMailer;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mailer\Transport\AbstractTransport;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\MessageConverter;

/**
 * Laravel mail driver "relay": every Mail::... email is sent through the Apps Script relay
 * (type "html_email") over HTTPS instead of SMTP.
 *
 * Why: Render's free plan blocks outgoing SMTP (ports 25/465/587), so Gmail SMTP never connects
 * there, while the relay already works (verification codes use it).
 * Enable with MAIL_MAILER=relay. The relay sends as the Google account that deployed it.
 */
class RelayTransport extends AbstractTransport
{
    public function __construct(private RelayMailer $relay)
    {
        parent::__construct();
    }

    protected function doSend(SentMessage $message): void
    {
        $email = MessageConverter::toEmail($message->getOriginalMessage());

        $subject = (string) ($email->getSubject() ?? 'PESO Capiz');
        $html    = $email->getHtmlBody();
        if (! is_string($html) || $html === '') {
            $text = (string) ($email->getTextBody() ?? '');
            $html = nl2br(htmlspecialchars($text, ENT_QUOTES, 'UTF-8'));
        }

        // One relay call per recipient, so nobody sees the other addresses.
        $recipients = array_map(
            fn (Address $a) => $a->getAddress(),
            array_merge($email->getTo(), $email->getCc(), $email->getBcc())
        );

        // e.g. Contact Us: PESO staff can reply straight to the visitor.
        $replyTo = $email->getReplyTo()[0] ?? null;

        foreach (array_unique($recipients) as $to) {
            $payload = [
                'type'    => 'html_email',
                'to'      => $to,
                'subject' => mb_substr($subject, 0, 200),
                'html'    => $html,
            ];
            if ($replyTo) {
                $payload['replyTo'] = $replyTo->getAddress();
            }

            $result = $this->relay->send($payload);

            if (! ($result['success'] ?? false)) {
                // Callers already catch and log mail errors, so a failed email never undoes a saved form.
                throw new TransportException('Relay could not send the email: ' . ($result['error'] ?? 'unknown error'));
            }
        }
    }

    public function __toString(): string
    {
        return 'relay';
    }
}
