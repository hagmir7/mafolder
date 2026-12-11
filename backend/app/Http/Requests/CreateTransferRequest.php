<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CreateTransferRequest extends FormRequest
{
    public function authorize(): bool
    {
        return ! $this->user()?->suspended;
    }

    public function rules(): array
    {
        return [
            'title' => 'nullable|string|max:100', 'message' => 'nullable|string|max:3000',
            'password' => 'nullable|string|min:8|max:128', 'days' => 'nullable|integer|min:1|max:30',
            'download_limit' => 'nullable|integer|min:1|max:100000', 'notify' => 'boolean',
            'files' => 'required|array|min:1|max:'.($this->user() ? 100 : 20),
            'files.*.relative_path' => ['nullable', 'string', 'max:1024', function (string $attribute, mixed $value, \Closure $fail): void {
                if (! is_string($value) || preg_match('/[\\\\:\x00-\x1f\x7f]/u', $value) || array_intersect(explode('/', $value), ['', '.', '..']) || basename($value) !== $this->input(str_replace('relative_path', 'name', $attribute))) {
                    $fail('The folder path must be a safe relative path matching the file name.');
                }
            }],
            'files.*.name' => 'required|string|max:240', 'files.*.size' => 'required|integer|min:1|max:'.config('sharing.file_bytes'),
        ];
    }
}
