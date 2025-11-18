<?php

use Kirby\Cms\App as Kirby;

// Helper functions
function asyntai_read_config() {
    $file = kirby()->root('config') . '/asyntai.json';
    if (!file_exists($file)) {
        return [];
    }
    $json = file_get_contents($file);
    return json_decode($json, true) ?: [];
}

function asyntai_write_config($data) {
    $file = kirby()->root('config') . '/asyntai.json';
    $dir = dirname($file);
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    return file_put_contents($file, json_encode($data, JSON_PRETTY_PRINT));
}

Kirby::plugin('asyntai/ai-chatbot', [
    'areas' => [
        'asyntai' => function ($kirby) {
            return [
                'label' => 'Asyntai AI Chatbot',
                'icon' => 'chat',
                'menu' => true,
                'link' => 'asyntai',
                'views' => [
                    [
                        'pattern' => 'asyntai',
                        'action' => function () {
                            $cfg = asyntai_read_config();
                            $siteId = isset($cfg['site_id']) ? trim((string)$cfg['site_id']) : '';
                            $scriptUrl = isset($cfg['script_url']) ? trim((string)$cfg['script_url']) : '';
                            $accountEmail = isset($cfg['account_email']) ? trim((string)$cfg['account_email']) : '';
                            $connected = $siteId !== '';

                            $statusColor = $connected ? '#16a34a' : '#dc2626';
                            $statusText = $connected ? 'Connected' : 'Not connected';
                            $connectUrl = 'https://asyntai.com/wp-auth?platform=kirby';
                            $expectedOrigin = 'https://asyntai.com';

                            return [
                                'component' => 'k-asyntai-view',
                                'title' => 'Asyntai AI Chatbot',
                                'props' => [
                                    'title' => 'Asyntai AI Chatbot',
                                    'connected' => $connected,
                                    'statusColor' => $statusColor,
                                    'statusText' => $statusText,
                                    'accountEmail' => $accountEmail,
                                    'connectUrl' => $connectUrl,
                                    'saveUrl' => kirby()->url('api') . '/asyntai/save',
                                    'resetUrl' => kirby()->url('api') . '/asyntai/reset',
                                    'expectedOrigin' => $expectedOrigin,
                                    'siteId' => $siteId,
                                    'scriptUrl' => $scriptUrl
                                ]
                            ];
                        }
                    ]
                ]
            ];
        }
    ],
    'api' => [
        'routes' => [
            [
                'pattern' => 'asyntai/save',
                'method' => 'POST',
                'auth' => false,
                'action' => function () {
                    try {
                        $kirby = kirby();
                        $body = $kirby->request()->body();

                        // Try to get data from request
                        $data = null;
                        if ($body) {
                            $data = json_decode($body, true);
                        }

                        // If JSON decode failed, try getting from POST data
                        if (!$data) {
                            $data = $kirby->request()->data();
                        }

                        if (!$data || !is_array($data)) {
                            return [
                                'success' => false,
                                'error' => 'Invalid request data'
                            ];
                        }

                        $siteId = isset($data['site_id']) ? trim((string)$data['site_id']) : '';
                        $scriptUrl = isset($data['script_url']) ? trim((string)$data['script_url']) : '';
                        $accountEmail = isset($data['account_email']) ? trim((string)$data['account_email']) : '';

                        if ($siteId === '') {
                            return [
                                'success' => false,
                                'error' => 'Site ID is required'
                            ];
                        }

                        $cfg = [
                            'site_id' => $siteId,
                            'script_url' => $scriptUrl,
                            'account_email' => $accountEmail
                        ];

                        $result = asyntai_write_config($cfg);

                        if ($result === false) {
                            return [
                                'success' => false,
                                'error' => 'Failed to write config file'
                            ];
                        }

                        return [
                            'success' => true
                        ];
                    } catch (Exception $e) {
                        return [
                            'success' => false,
                            'error' => $e->getMessage()
                        ];
                    }
                }
            ],
            [
                'pattern' => 'asyntai/reset',
                'method' => 'POST',
                'auth' => false,
                'action' => function () {
                    asyntai_write_config([]);
                    return [
                        'success' => true
                    ];
                }
            ]
        ]
    ]
]);
