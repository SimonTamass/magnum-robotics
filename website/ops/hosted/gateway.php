<?php
declare(strict_types=1);
// Shared-host bridge. Application code, databases, snapshots, credentials
// and logs stay outside DocumentRoot.
ini_set('display_errors', '0');
umask(0077);
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');

const ERROR_PAGES = [400,401,403,404,405,408,410,413,414,429,500,502,503,504];

function stopRequest(int $code, ?string $original = null): never {
    http_response_code($code);
    header("Content-Security-Policy: default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: no-referrer');
    $path = explode('?', $original ?? $_SERVER['REQUEST_URI'] ?? '/', 2)[0];
    $json = preg_match('~^/(?:(?:admin/)?api(?:/|$)|healthz$)~D', $path);
    header('Content-Type: '.($json ? 'application/json' : 'text/html').'; charset=utf-8');
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'HEAD') exit;
    if ($json) {
        echo json_encode(['ok' => false, 'error' => 'gateway', 'status' => $code]);
        exit;
    }

    // Both Apache and the bridge can fail before the private working directory
    // or the Node socket exists. Never build a filename from the request URI.
    $html = in_array($code, ERROR_PAGES, true)
        ? @file_get_contents(dirname(__DIR__).'/private/magnum/current/dist/'.$code.'.html') : false;
    if ($html !== false && $html !== '') {
        echo $html;
    } else {
        echo <<<HTML
<!doctype html><html lang="ro"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Eroare $code · MAGNUM Robotics</title>
<style>body{margin:0;padding:10vw;background:#161719;color:white;font:1.125rem/1.5 system-ui,sans-serif}
h1{font-size:clamp(2rem,8vw,5rem);line-height:1.1}a{color:#89a9ff}</style>
<main><strong>MAGNUM ROBOTICS</strong><h1>Eroare $code</h1><p>Pagina nu este disponibilă.</p>
<a href="/ro/">Înapoi la pagina principală</a></main></html>
HTML;
    }
    exit;
}
set_exception_handler(static function (Throwable $error): never { stopRequest(500); });

// Only Apache's local error redirect selects this path. An ordinary rewrite
// may carry status 200. Query parameters and client headers are ignored.
$apacheStatus = (int)($_SERVER['REDIRECT_STATUS'] ?? 0);
if (in_array($apacheStatus, ERROR_PAGES, true)) {
    stopRequest($apacheStatus, $_SERVER['REDIRECT_URL'] ?? null);
}
$home = dirname(__DIR__).'/private/magnum';
if (!chdir($home)) stopRequest(503);
$host = trim((string)file_get_contents('host'));
if (!$host || strtolower($_SERVER['HTTP_HOST'] ?? '') !== $host) stopRequest(421);
$tls = in_array(strtolower($_SERVER['HTTPS'] ?? ''), ['1','on'], true);
$uri = $_SERVER['REQUEST_URI'] ?? '/';
$method = $_SERVER['REQUEST_METHOD'];
if (!in_array($method, ['GET','HEAD','POST'], true)) {
    header('Allow: GET, HEAD, POST');
    stopRequest(405);
}
if (!preg_match('~^/(?!/)[a-zA-Z0-9_./%-]*(?:\?[^\x00-\x20#]*)?$~D', $uri)
    || str_contains(explode('?', $uri, 2)[0], '..')) stopRequest(400);
$admin = preg_match('~^/admin(?:/|\?|$)~', $uri);
if (!$tls) {
    if ($method !== 'GET' && $method !== 'HEAD') stopRequest(403);
    header('Location: https://'.$host.$uri,true,308);
    exit;
}
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
// Only these exact machine endpoints accept POST without a browser Origin.
// Browser sessions never reach them. All admin actions still require Origin.
$machine = in_array($uri, ['/mcp','/oauth/token','/oauth/register','/oauth/revoke'], true);
if ((($method === 'POST' && !$machine) || isset($_SERVER['HTTP_ORIGIN'])) && $origin !== 'https://'.$host) stopRequest(403);
if ($method === 'POST' && ((!$machine && !preg_match('~^/(?:api|admin/api)/~', $uri))
    || !empty($_SERVER['HTTP_CONTENT_ENCODING']))) stopRequest(400);
if (preg_match('~^/([45][0-9]{2})\.html(?:\?|$)~D', $uri, $match)
    && in_array((int)$match[1], ERROR_PAGES, true)) stopRequest((int)$match[1]);
$body = $method === 'POST' ? file_get_contents('php://input',false,null,0,24577) : '';
if ($body === false || strlen($body)>24576) stopRequest(413);

function connected(): bool {
    $stream = @stream_socket_client('unix://app.sock',$err,$msg,0.3);
    if (!$stream) return false;
    fclose($stream);
    return true;
}
function wake(): bool {
    if (!function_exists('exec')) return false;
    $lock = fopen('start.lock','c');
    if (!$lock || !flock($lock, LOCK_EX)) return false;
    try {
        if (connected()) return true;
        if (file_exists('app.sock') && filetype('app.sock') === 'socket') unlink('app.sock');
        // All executable names are fixed and relative to the private directory.
        exec('LD_LIBRARY_PATH=./bin/compat nohup ./bin/node ./current/ops/hosted/run.mjs </dev/null >>service.log 2>&1 &');
        for ($i=0; $i<100; $i++) {
            usleep(100000);
            if (connected()) return true;
        }
        return false;
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}
$headers = [
    'Host: '.$host, 'X-Magnum-Transport: https',
    'X-Real-IP: '.$_SERVER['REMOTE_ADDR'], 'Expect:',
];
if ($origin !== '') $headers[] = 'Origin: https://'.$host;
if ($machine) {
    $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if ($auth !== '') $headers[] = 'Authorization: '.$auth;
    foreach (['Accept','MCP-Protocol-Version','MCP-Method','MCP-Name'] as $name) {
        $key = 'HTTP_'.strtoupper(str_replace('-', '_', $name));
        if (isset($_SERVER[$key])) $headers[] = $name.': '.$_SERVER[$key];
    }
}
if (isset($_SERVER['HTTP_SEC_FETCH_SITE'])) $headers[] = 'Sec-Fetch-Site: '.$_SERVER['HTTP_SEC_FETCH_SITE'];
if (isset($_SERVER['HTTP_RANGE'])) $headers[] = 'Range: '.$_SERVER['HTTP_RANGE'];
if ($admin && $tls && isset($_SERVER['HTTP_COOKIE'])) $headers[] = 'Cookie: '.$_SERVER['HTTP_COOKIE'];
if ($method === 'POST') $headers[] = 'Content-Type: '.($_SERVER['CONTENT_TYPE'] ?? 'application/octet-stream');
if (!function_exists('curl_init') || !defined('CURLOPT_UNIX_SOCKET_PATH')) stopRequest(503);
$ch = curl_init('http://localhost'.$uri);
if (!$ch || !curl_setopt_array($ch, [
    CURLOPT_UNIX_SOCKET_PATH => 'app.sock', CURLOPT_HTTPHEADER => $headers,
    CURLOPT_PROXY => '', CURLOPT_HEADER => true, CURLOPT_RETURNTRANSFER => true,
    CURLOPT_FOLLOWLOCATION => false, CURLOPT_CONNECTTIMEOUT => 2, CURLOPT_TIMEOUT => 20,
    CURLOPT_NOBODY => $method==='HEAD', CURLOPT_CUSTOMREQUEST => $method,
])) stopRequest(503);
if ($method === 'POST') curl_setopt($ch,CURLOPT_POSTFIELDS,$body);
$reply = curl_exec($ch);
if ($reply === false && curl_errno($ch) === CURLE_COULDNT_CONNECT && wake()) $reply = curl_exec($ch);
if ($reply === false) {
    stopRequest(match (curl_errno($ch)) {
        CURLE_COULDNT_CONNECT => 503,
        CURLE_OPERATION_TIMEDOUT => 504,
        default => 502
    });
}
$status = curl_getinfo($ch,CURLINFO_HTTP_CODE);
if ($status < 200 || $status > 599) stopRequest(502);
$size = curl_getinfo($ch,CURLINFO_HEADER_SIZE);
// Preserve intentional empty responses, including missing assets and 416 ranges.
foreach (explode("\r\n",substr($reply,0,$size)) as $line) {
    if ($machine && str_starts_with(strtolower($line),'www-authenticate:')) header($line);
    if (preg_match('/^(content-type|content-security-policy|cache-control|vary|referrer-policy|permissions-policy|x-frame-options|location|content-range|accept-ranges|retry-after|allow):/i',$line)
        || ($admin && $tls && str_starts_with(strtolower($line),'set-cookie:'))) header($line);
}
http_response_code($status);
if ($method !== 'HEAD') echo substr($reply,$size);
