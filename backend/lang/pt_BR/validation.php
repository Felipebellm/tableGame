<?php

/*
| Brazilian Portuguese for the validation rules this API uses. A rule that isn't listed here falls
| back to Laravel's English message (config app.fallback_locale). Add a rule here when the API
| starts using it.
*/

return [
    'confirmed' => 'A confirmação de :attribute não confere.',
    'email' => 'Informe um :attribute válido.',
    'integer' => 'O campo :attribute deve ser um número inteiro.',
    'max' => [
        'string' => 'O campo :attribute pode ter no máximo :max caracteres.',
    ],
    'min' => [
        'string' => 'O campo :attribute deve ter pelo menos :min caracteres.',
    ],
    'required' => 'O campo :attribute é obrigatório.',
    'string' => 'O campo :attribute deve ser um texto.',
    'unique' => 'Este :attribute já está em uso.',

    'attributes' => [
        'description' => 'descrição',
        'email' => 'e-mail',
        'name' => 'nome',
        'password' => 'senha',
        'rule_system_id' => 'sistema de regras',
        'token' => 'link',
    ],
];
