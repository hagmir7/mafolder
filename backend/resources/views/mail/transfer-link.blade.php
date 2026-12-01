<!doctype html>
<html lang="en">
<body style="margin:0;background:#f8fafc;color:#0f172a;font-family:Arial,sans-serif">
    <div style="max-width:560px;margin:24px auto;padding:24px;background:#fff;border:1px solid #e2e8f0;border-radius:12px">
        <p style="color:#7c3aed;font-weight:bold">MaFolder</p>
        <h1 style="font-size:24px">You have files to download</h1>
        <p><strong>{{ $senderName }}</strong> ({{ $senderEmail }}) shared a transfer with you.</p>
        <h2 style="font-size:18px;overflow-wrap:anywhere">{{ $transferTitle }}</h2>
        <p><a href="{{ $transferUrl }}" style="display:inline-block;background:#7c3aed;color:#fff;padding:12px 16px;text-decoration:none;border-radius:8px">Open transfer</a></p>
        <p>This transfer expires at {{ $expiresAt }}. Availability and download limits apply.</p>
        @if ($passwordProtected)
            <p>A password is required. Ask the sender for it separately.</p>
        @endif
        <p>Files are shared by link, not attached to this email. Only download files you expect and trust.</p>
        <p style="font-size:12px;color:#64748b">Reply to this email to contact the sender. If you were not expecting this transfer, you can ignore this message.</p>
    </div>
</body>
</html>
