<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class MatchCourierStatementRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null && $this->user()->shop_id !== null;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'files' => ['required', 'array', 'min:1', 'max:10'],
            'files.*' => ['required', 'file', 'mimes:pdf', 'max:10240'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'files.required' => 'Please upload at least one courier statement PDF.',
            'files.max' => 'You can upload up to 10 statement PDFs at a time.',
            'files.*.mimes' => 'Each statement file must be a PDF.',
            'files.*.max' => 'Each PDF must be 10 MB or smaller.',
        ];
    }
}

