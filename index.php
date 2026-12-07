<?php

/**
 * Asyntai - AI Chatbot for Kirby
 *
 * Optional page sharing: the plugin serves a signed, read-only feed of the
 * site's published pages in the Asyntai store feed format (store_feed_v1).
 * Asyntai reads it so the chatbot answers from the current pages without a
 * crawl. Nothing on the site is created or changed.
 */

use Kirby\Cms\App as Kirby;
use Kirby\Exception\PermissionException;
use Kirby\Http\Response;

const ASYNTAI_DEFAULT_ORIGIN = 'https://asyntai.com';
const ASYNTAI_DEFAULT_SCRIPT = 'https://asyntai.com/static/js/chat-widget.js';
// How far a signed feed call may be from this server's clock.
const ASYNTAI_FEED_CLOCK_SKEW = 300;
// Pages per feed page, and the most a caller may ask for.
const ASYNTAI_FEED_PAGE_SIZE = 50;
const ASYNTAI_FEED_MAX_PAGE_SIZE = 100;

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
    return file_put_contents($file, json_encode($data, JSON_PRETTY_PRINT), LOCK_EX);
}

/** Change some settings and keep every other one. */
function asyntai_update_config(array $changes) {
    $cfg = asyntai_read_config();
    foreach ($changes as $key => $value) {
        $cfg[$key] = $value;
    }
    return asyntai_write_config($cfg);
}

/** One saved setting, trimmed. */
function asyntai_cfg($key) {
    $cfg = asyntai_read_config();
    return isset($cfg[$key]) ? trim((string)$cfg[$key]) : '';
}

/** Where the plugin talks to. The option asyntai.origin overrides it for testing. */
function asyntai_origin() {
    $custom = (string)option('asyntai.origin', '');
    return $custom !== '' ? rtrim($custom, '/') : ASYNTAI_DEFAULT_ORIGIN;
}

/** The public site root, without a trailing slash. */
function asyntai_site_root() {
    return rtrim(kirby()->url('index'), '/');
}

function asyntai_feed_on() {
    return asyntai_cfg('feed_enabled') === '1' && asyntai_cfg('feed_token') !== '';
}

/** Settings changes need a signed-in Panel admin. */
function asyntai_require_admin() {
    $user = kirby()->user();
    if (!$user || !$user->isAdmin()) {
        throw new PermissionException('Only an admin can change the Asyntai settings.');
    }
}

/** JSON body of an API request. */
function asyntai_request_data() {
    $request = kirby()->request();
    $data = json_decode((string)$request->body()->contents(), true);
    if (!is_array($data)) {
        $data = $request->data();
    }
    return is_array($data) ? $data : [];
}

/** POST JSON and return the body, or null on any failure. */
function asyntai_http_post_json($url, array $payload) {
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($payload),
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_CONNECTTIMEOUT => 5,
        ]);
        $body = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        unset($ch);
        return ($body === false || $code < 200 || $code >= 300) ? null : $body;
    }
    $context = stream_context_create(['http' => [
        'method' => 'POST',
        'header' => "Content-Type: application/json\r\nAccept: application/json\r\n",
        'content' => json_encode($payload),
        'timeout' => 10,
        'ignore_errors' => true,
    ]]);
    return asyntai_stream_request($url, $context);
}

/** Request through a PHP stream, for hosts without cURL. Body on 2xx, else null. */
function asyntai_stream_request($url, $context) {
    $fp = @fopen($url, 'r', false, $context);
    if ($fp === false) {
        return null;
    }
    $body = stream_get_contents($fp);
    $meta = stream_get_meta_data($fp);
    fclose($fp);
    // After a redirect the list holds every response; the last status line counts.
    $code = 0;
    foreach ((array)($meta['wrapper_data'] ?? []) as $line) {
        if (preg_match('#^HTTP/\S+\s+(\d{3})#', (string)$line, $m)) {
            $code = (int)$m[1];
        }
    }
    return ($body === false || $code < 200 || $code >= 300) ? null : $body;
}

/** GET and return the body, or null on any failure. */
function asyntai_http_get($url) {
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_HTTPHEADER => ['Accept: application/json'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_CONNECTTIMEOUT => 5,
        ]);
        $body = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        unset($ch);
        return ($body === false || $code < 200 || $code >= 300) ? null : $body;
    }
    $context = stream_context_create(['http' => ['timeout' => 10, 'ignore_errors' => true]]);
    return asyntai_stream_request($url, $context);
}

// ----------------------------------------------------------------------
// The signed page feed (store_feed_v1)
// ----------------------------------------------------------------------

function asyntai_feed_response(array $data, $status) {
    return new Response(json_encode($data), 'application/json', $status, [
        'Cache-Control' => 'no-store',
        'X-Robots-Tag' => 'noindex',
    ]);
}

function asyntai_handle_feed($which) {
    $request = kirby()->request();

    // The live token, and the one parked by the last "prepare". Asyntai
    // starts its first read the moment the owner signs in, a moment BEFORE
    // this site saves the sign-in result, so the parked token is accepted
    // too. It was only ever sent to Asyntai.
    $tokens = [];
    if (asyntai_feed_on()) {
        $tokens[] = asyntai_cfg('feed_token');
    }
    $pending = asyntai_cfg('handshake_token');
    if ($pending !== '' && asyntai_cfg('handshake_share') === '1') {
        $tokens[] = $pending;
    }
    if (!$tokens) {
        return asyntai_feed_response(['ok' => false, 'error' => 'Page sharing is switched off on this site.'], 403);
    }

    $page = (string)$request->get('page', '');
    $limit = (string)$request->get('limit', '');
    $ids = (string)$request->get('ids', '');
    $ts = (string)$request->get('ts', '');
    $sig = strtolower((string)$request->get('sig', ''));

    if ($ts === '' || !ctype_digit($ts)) {
        return asyntai_feed_response(['ok' => false, 'error' => 'Missing timestamp.'], 403);
    }
    if (abs(time() - (int)$ts) > ASYNTAI_FEED_CLOCK_SKEW) {
        return asyntai_feed_response(['ok' => false, 'error' => 'The request has expired.'], 403);
    }
    // Signed over the raw values, in a fixed order, before any clamping.
    $signed = 'page=' . $page . '&limit=' . $limit . '&ids=' . $ids . '&ts=' . $ts;
    $valid = false;
    foreach ($tokens as $token) {
        if ($sig !== '' && hash_equals(hash_hmac('sha256', $signed, $token), $sig)) {
            $valid = true;
        }
    }
    if (!$valid) {
        return asyntai_feed_response(['ok' => false, 'error' => 'Bad signature.'], 403);
    }

    $pageNo = max(1, (int)$page);
    $size = (int)$limit;
    if ($size < 1 || $size > ASYNTAI_FEED_MAX_PAGE_SIZE) {
        $size = ASYNTAI_FEED_PAGE_SIZE;
    }

    try {
        if ($which === 'pages') {
            return asyntai_feed_response(asyntai_feed_pages($pageNo, $size), 200);
        }
        // A Kirby site sells nothing through this plugin, so the catalogue
        // is always empty. It still answers, because Asyntai reads the pages
        // address from it.
        return asyntai_feed_response([
            'ok' => true,
            'store' => asyntai_store_info(),
            'page' => $pageNo,
            'pages' => 0,
            'total' => 0,
            'categories' => [],
            'products' => [],
        ], 200);
    } catch (\Throwable $e) {
        return asyntai_feed_response(['ok' => false, 'error' => 'Could not read pages.'], 500);
    }
}

function asyntai_store_info() {
    $root = asyntai_site_root();
    $name = trim(strip_tags((string)site()->title()->value()));
    return [
        'name' => $name !== '' ? $name : (string)parse_url($root, PHP_URL_HOST),
        'url' => $root,
        'currency' => '',
        'version' => Kirby::version(),
        'pages_url' => $root . '/asyntai-feed/pages',
    ];
}

/**
 * The pages a visitor can open: listed and unlisted pages. Drafts are never
 * part of the site index, and the error page is left out.
 */
function asyntai_public_pages() {
    $site = site();
    $errorId = $site->errorPageId();
    return $site->index()->filter(function ($p) use ($errorId) {
        return $p->id() !== $errorId && !$p->isDraft();
    });
}

/**
 * Every page to send, once per language. A single-language site sends each
 * page once. A multi-language site sends each page in the default language,
 * and in every other language the page has a translation for.
 */
function asyntai_feed_entries() {
    $kirby = kirby();
    $entries = [];
    if (!$kirby->multilang()) {
        foreach (asyntai_public_pages() as $p) {
            $entries[] = [$p, null];
        }
        return $entries;
    }
    $default = $kirby->defaultLanguage();
    $codes = [$default->code()];
    foreach ($kirby->languages() as $language) {
        if ($language->code() !== $default->code()) {
            $codes[] = $language->code();
        }
    }
    foreach (asyntai_public_pages() as $p) {
        foreach ($codes as $code) {
            if ($code === $default->code() || asyntai_has_translation($p, $code)) {
                $entries[] = [$p, $code];
            }
        }
    }
    return $entries;
}

/** Whether the page has its own content in this language. */
function asyntai_has_translation($p, $code) {
    try {
        if (method_exists($p, 'version')) {
            return $p->version('latest')->exists($code);
        }
        return $p->translation($code)->exists();
    } catch (\Throwable $e) {
        return false;
    }
}

/** One page of the published pages. */
function asyntai_feed_pages($pageNo, $size) {
    $all = asyntai_feed_entries();
    $total = count($all);
    $found = array_slice($all, ($pageNo - 1) * $size, $size);

    $kirby = kirby();
    $before = $kirby->multilang() ? $kirby->language() : null;

    $items = [];
    foreach ($found as [$p, $code]) {
        try {
            if ($code !== null) {
                // Links and text helpers follow the current language.
                $kirby->setCurrentLanguage($code);
                $kirby->setCurrentTranslation($code);
            }
            $content = $p->content($code);
            $title = trim(html_entity_decode(strip_tags((string)$content->get('title')->value()), ENT_QUOTES, 'UTF-8'));
            $text = asyntai_page_text($p, $content);
            if ($title === '' || $text === '') {
                continue;
            }
            $item = [
                'type' => 'page',
                'title' => $title,
                'url' => $p->url($code),
                'content' => $text,
            ];
            if ($code !== null) {
                $item['language'] = $code;
            }
            $items[] = $item;
        } finally {
            if ($before !== null) {
                $kirby->setCurrentLanguage($before->code());
                $kirby->setCurrentTranslation($before->code());
            }
        }
    }

    return [
        'ok' => true,
        'page' => $pageNo,
        'pages' => (int)ceil($total / max(1, $size)),
        'total' => $total,
        'items' => $items,
    ];
}

/** The page's own text fields, in blueprint order, as plain text. */
function asyntai_page_text($p, $content = null) {
    if ($content === null) {
        $content = $p->content();
    }
    $parts = [];
    foreach ($p->blueprint()->fields() as $name => $def) {
        $name = strtolower((string)$name);
        if ($name === 'title') {
            continue;
        }
        $type = isset($def['type']) ? (string)$def['type'] : '';
        $field = $content->get($name);
        if ($field->isEmpty()) {
            continue;
        }
        try {
            $text = asyntai_field_text($field, $type);
        } catch (\Throwable $e) {
            $text = '';
        }
        if ($text !== '') {
            $parts[] = $text;
        }
    }
    return trim(implode("\n\n", $parts));
}

/** Plain text of one field, by its blueprint type. Other field types are skipped. */
function asyntai_field_text($field, $type) {
    switch ($type) {
        case 'text':
            return asyntai_plain_text(htmlspecialchars((string)$field->value(), ENT_QUOTES, 'UTF-8'));
        case 'textarea':
        case 'markdown':
            return asyntai_plain_text((string)$field->kirbytext());
        case 'writer':
        case 'list':
            return asyntai_plain_text((string)$field->value());
        case 'blocks':
            return asyntai_plain_text((string)$field->toBlocks()->toHtml());
        case 'layout':
            $html = '';
            foreach ($field->toLayouts() as $layout) {
                foreach ($layout->columns() as $column) {
                    $html .= $column->blocks()->toHtml() . "\n";
                }
            }
            return asyntai_plain_text($html);
        case 'structure':
            $rows = $field->yaml();
            $lines = [];
            array_walk_recursive($rows, function ($value) use (&$lines) {
                if (is_string($value) && trim($value) !== '') {
                    $lines[] = trim($value);
                }
            });
            return asyntai_plain_text(htmlspecialchars(implode("\n", $lines), ENT_QUOTES, 'UTF-8'));
    }
    return '';
}

function asyntai_plain_text($html) {
    $html = preg_replace('#<(script|style)[^>]*>.*?</\1>#is', ' ', $html);
    $html = preg_replace('#<(br|/p|/div|/li|/h[1-6]|/blockquote|/figure|/tr)\b[^>]*>#i', "\n", $html);
    $text = html_entity_decode(strip_tags($html), ENT_QUOTES, 'UTF-8');
    $text = preg_replace("/[ \t]+/", ' ', $text);
    $text = preg_replace("/\n\s*\n+/", "\n\n", $text);
    return trim($text);
}

// ----------------------------------------------------------------------
// Plugin
// ----------------------------------------------------------------------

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
                            $expectedOrigin = asyntai_origin();
                            $connectUrl = $expectedOrigin . '/wp-auth?platform=kirby';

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
                                    'expectedOrigin' => $expectedOrigin,
                                    'siteId' => $siteId,
                                    'scriptUrl' => $scriptUrl,
                                    'shareEnabled' => asyntai_feed_on()
                                ]
                            ];
                        }
                    ]
                ]
            ];
        }
    ],
    // The signed feed answers on the site root: /asyntai-feed/products and
    // /asyntai-feed/pages. It is the only public address of the plugin.
    'routes' => [
        [
            'pattern' => 'asyntai-feed/(products|pages)',
            'method' => 'GET',
            'action' => function ($which) {
                return asyntai_handle_feed($which);
            }
        ]
    ],
    // Settings changes go through the Panel API, which needs a signed-in
    // user and the Panel's CSRF token. Each route also needs an admin.
    'api' => [
        'routes' => [
            [
                'pattern' => 'asyntai/save',
                'method' => 'POST',
                'action' => function () {
                    asyntai_require_admin();
                    $data = asyntai_request_data();

                    $siteId = isset($data['site_id']) ? trim((string)$data['site_id']) : '';
                    $scriptUrl = isset($data['script_url']) ? trim((string)$data['script_url']) : '';
                    $accountEmail = isset($data['account_email']) ? trim((string)$data['account_email']) : '';

                    if (!preg_match('/^[A-Za-z0-9_-]{6,64}$/', $siteId)) {
                        return [
                            'success' => false,
                            'error' => 'Site ID is required'
                        ];
                    }

                    $changes = [
                        'site_id' => $siteId,
                        'script_url' => ($scriptUrl !== '' && stripos($scriptUrl, 'https://') === 0) ? $scriptUrl : ASYNTAI_DEFAULT_SCRIPT,
                        'account_email' => substr($accountEmail, 0, 255)
                    ];

                    // The feed token parked by the last "prepare" becomes
                    // live now that the sign-in it belongs to has finished.
                    $pending = asyntai_cfg('handshake_token');
                    if ($pending !== '') {
                        $changes['feed_token'] = $pending;
                        $changes['feed_enabled'] = asyntai_cfg('handshake_share') === '1' ? '1' : '0';
                        $changes['handshake_token'] = '';
                        $changes['handshake_share'] = '0';
                    }

                    if (asyntai_update_config($changes) === false) {
                        return [
                            'success' => false,
                            'error' => 'Failed to write config file'
                        ];
                    }

                    return [
                        'success' => true,
                        'feed_enabled' => asyntai_feed_on()
                    ];
                }
            ],
            [
                'pattern' => 'asyntai/reset',
                'method' => 'POST',
                'action' => function () {
                    asyntai_require_admin();
                    // The feed token goes too: a token kept after a reset
                    // could only sign a call nobody should be able to make.
                    asyntai_write_config([]);
                    return [
                        'success' => true
                    ];
                }
            ],
            [
                // Park a fresh feed token at Asyntai under a one-time
                // handshake id. Without "share" nothing is parked, so
                // connecting works exactly as before page sharing existed.
                'pattern' => 'asyntai/prepare',
                'method' => 'POST',
                'action' => function () {
                    asyntai_require_admin();
                    $data = asyntai_request_data();
                    $share = !empty($data['share']);
                    $state = 'kirby_' . bin2hex(random_bytes(12));

                    if (!$share) {
                        asyntai_update_config(['handshake_token' => '', 'handshake_share' => '0']);
                        return ['success' => true, 'state' => $state, 'staged' => false];
                    }

                    $token = bin2hex(random_bytes(24));
                    $root = asyntai_site_root();
                    $body = asyntai_http_post_json(asyntai_origin() . '/api/v1/wp-search/stage/', [
                        'state' => $state,
                        'platform' => 'kirby',
                        'feed_protocol' => 'store_feed_v1',
                        // A chatbot install must never unlock the paid AI Search bar.
                        'product' => 'chat',
                        'site_url' => $root,
                        'feed_url' => $root . '/asyntai-feed/products',
                        'feed_token' => $token,
                    ]);

                    if ($body === null) {
                        return ['success' => false, 'error' => 'Could not reach Asyntai. Please try again later.'];
                    }

                    // Kept aside until the sign-in finishes, so a handshake
                    // that is never completed leaves no live token behind.
                    asyntai_update_config(['handshake_token' => $token, 'handshake_share' => '1']);
                    return ['success' => true, 'state' => $state, 'staged' => true];
                }
            ],
            [
                'pattern' => 'asyntai/share',
                'method' => 'POST',
                'action' => function () {
                    asyntai_require_admin();
                    $data = asyntai_request_data();
                    $on = !empty($data['enabled']);
                    if ($on && asyntai_cfg('feed_token') === '') {
                        // Connected before page sharing existed, or after a
                        // reset: Asyntai has no token for this site yet, so
                        // the owner signs in once more.
                        return ['success' => false, 'needs_connect' => true];
                    }
                    asyntai_update_config(['feed_enabled' => $on ? '1' : '0']);
                    return ['success' => true, 'feed_enabled' => $on];
                }
            ],
            [
                // What Asyntai says about the last read of the pages.
                'pattern' => 'asyntai/status',
                'method' => 'GET',
                'action' => function () {
                    asyntai_require_admin();
                    $siteId = asyntai_cfg('site_id');
                    if ($siteId === '') {
                        return ['success' => true, 'sync' => null];
                    }
                    $body = asyntai_http_get(asyntai_origin() . '/api/v1/search-widget/status/?widget_id=' . rawurlencode($siteId));
                    $decoded = $body === null ? null : json_decode($body, true);
                    $sync = (is_array($decoded) && isset($decoded['sync']) && is_array($decoded['sync'])) ? $decoded['sync'] : null;
                    return ['success' => true, 'sync' => $sync === null ? null : [
                        'status' => isset($sync['status']) ? (string)$sync['status'] : '',
                        'count' => isset($sync['count']) ? (int)$sync['count'] : 0,
                        'error' => isset($sync['error']) ? (string)$sync['error'] : '',
                    ]];
                }
            ]
        ]
    ]
]);
