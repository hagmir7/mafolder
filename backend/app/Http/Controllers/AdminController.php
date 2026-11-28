<?php

namespace App\Http\Controllers;

use App\Http\Resources\TransferResource;
use App\Jobs\DeleteTransfer;
use App\Models\Transfer;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminController extends Controller
{
    public function summary()
    {
        return ['users' => User::count(), 'transfers' => Transfer::count(),
            'storage_bytes' => (int) DB::table('storage_reservations')->where('state', 'committed')->sum('bytes'),
            'reserved_bytes' => (int) DB::table('storage_reservations')->where('state', 'reserved')->sum('bytes'),
            'incomplete_multipart_declared_bytes' => (int) DB::table('upload_sessions')->join('transfer_files', 'transfer_files.id', '=', 'upload_sessions.transfer_file_id')->whereNotNull('multipart_id')->whereIn('upload_sessions.state', ['pending', 'uploading'])->sum('transfer_files.declared_size'),
            'open_reports' => DB::table('abuse_reports')->where('state', 'open')->count(), 'recent_activity' => DB::table('admin_audit_logs')->latest()->limit(20)->get()];
    }

    public function users(Request $r)
    {
        $r->validate(['q' => 'nullable|string|max:100']);

        return User::where('email', 'like', '%'.$r->input('q', '').'%')->select('id', 'name', 'email', 'suspended', 'created_at')->paginate(20);
    }

    public function suspend(Request $r, User $user)
    {
        $d = $r->validate(['suspended' => 'required|boolean']);
        abort_if($user->id === $r->user()->id, 422, 'Cannot suspend yourself.');
        DB::transaction(function () use ($r, $user, $d) {
            $user->forceFill($d)->save();
            if ($d['suspended']) {
                DB::table('sessions')->where('user_id', $user->id)->delete();
            } $this->audit($r, 'user.suspension', (string) $user->id);
        });

        return ['user' => $user];
    }

    public function transfers(Request $r)
    {
        $r->validate(['q' => 'nullable|string|max:150']);

        return TransferResource::collection(Transfer::with('files')->where('title', 'like', '%'.$r->input('q', '').'%')->latest()->paginate(20));
    }

    public function revoke(Request $r, Transfer $transfer)
    {
        DB::transaction(function () use ($r, $transfer) {
            $t = Transfer::whereKey($transfer->id)->lockForUpdate()->first();
            $t->update(['state' => 'revoked']);
            $this->audit($r, 'transfer.revoked', $t->id);
            DB::afterCommit(fn () => DeleteTransfer::dispatch($t->id));
        });

        return ['state' => 'revoked'];
    }

    public function reports()
    {
        return DB::table('abuse_reports')->latest()->paginate(20);
    }

    public function resolve(Request $r, int $report)
    {
        DB::transaction(function () use ($r, $report) {
            abort_unless(DB::table('abuse_reports')->where('id', $report)->exists(), 404);
            DB::table('abuse_reports')->where('id', $report)->update(['state' => 'resolved', 'updated_at' => now()]);
            $this->audit($r, 'report.resolved', (string) $report);
        });

        return ['state' => 'resolved'];
    }

    public function auditLog()
    {
        return DB::table('admin_audit_logs')->latest()->paginate(30);
    }

    public function messages(Request $request)
    {
        $request->validate(['q' => 'nullable|string|max:100']);

        return DB::table('contact_messages')->where('email', 'like', '%'.$request->input('q', '').'%')->latest()->paginate(20);
    }

    public function resolveMessage(Request $request, int $message): array
    {
        DB::transaction(function () use ($request, $message) {
            abort_unless(DB::table('contact_messages')->where('id', $message)->exists(), 404);
            DB::table('contact_messages')->where('id', $message)->update(['state' => 'resolved', 'updated_at' => now()]);
            $this->audit($request, 'contact.resolved', (string) $message);
        });

        return ['state' => 'resolved'];
    }

    public function deleteMessage(Request $request, int $message): array
    {
        DB::transaction(function () use ($request, $message) {
            abort_unless(DB::table('contact_messages')->where('id', $message)->delete(), 404);
            $this->audit($request, 'contact.deleted', (string) $message);
        });

        return ['state' => 'deleted'];
    }

    private function audit(Request $r, string $action, string $subject): void
    {
        DB::table('admin_audit_logs')->insert(['user_id' => $r->user()->id, 'action' => $action, 'subject' => $subject, 'created_at' => now(), 'updated_at' => now()]);
    }
}
