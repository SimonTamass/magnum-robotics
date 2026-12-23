<?php
declare(strict_types=1);
// Shared-host bridge. Only the deployed public routes are served. Application
// code, databases, snapshots, credentials and logs stay outside DocumentRoot.
ini_set('display_errors', '0');
umask(0077);
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');
function stopRequest(int $code): never {
    http_response_code($code);
    exit;
}
$home = dirname(__DIR__).'/private/magnum';
if (!chdir($home)) stopRequest(503);
$host = trim((string)file_get_contents('host'));
if (!$host || strtolower($_SERVER['HTTP_HOST'] ?? '') !== $host) stopRequest(421);
$tls = in_array(strtolower($_SERVER['HTTPS'] ?? ''), ['1','on'], true);
$uri = $_SERVER['REQUEST_URI'] ?? '/';
$method = $_SERVER['REQUEST_METHOD'];
if (!in_array($method, ['GET','HEAD','POST'], true)) stopRequest(405);
if (!preg_match('~^/(?!/)[a-zA-Z0-9_./%-]*(?:\?[^\x00-\x20#]*)?$~D', $uri)
    || str_contains(explode('?', $uri, 2)[0], '..')) stopRequest(400);
$admin = preg_match('~^/admin(?:/|\?|$)~', $uri);
if (!$tls && $admin) {
    if ($method !== 'GET' && $method !== 'HEAD') stopRequest(403);
    header('Location: https://'.$host.'/admin/',true,307);
    exit;
}
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (($method === 'POST' || $origin !== '') && $origin !== ($tls ? 'https://' : 'http://').$host) stopRequest(403);
if ($method === 'POST' && (!preg_match('~^/(?:api|admin/api)/~', $uri)
    || !empty($_SERVER['HTTP_CONTENT_ENCODING']))) stopRequest(400);
$body = $method === 'POST' ? file_get_contents('php://input',false,null,0,24577) : '';
if ($body === false || strlen($body)>24576) stopRequest(413);

function connected(): bool {
    $stream = @stream_socket_client('unix://app.sock',$err,$msg,0.3);
    if (!$stream) return false;
    fclose($stream);
    return true;
}
function wake(): bool {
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
    'Host: '.$host, 'X-Magnum-Transport: '.($tls ? 'https' : 'http'),
    'X-Real-IP: '.$_SERVER['REMOTE_ADDR'], 'Expect:',
];
if ($origin !== '') $headers[] = 'Origin: https://'.$host;
if (isset($_SERVER['HTTP_SEC_FETCH_SITE'])) $headers[] = 'Sec-Fetch-Site: '.$_SERVER['HTTP_SEC_FETCH_SITE'];
if (isset($_SERVER['HTTP_RANGE'])) $headers[] = 'Range: '.$_SERVER['HTTP_RANGE'];
if ($admin && $tls && isset($_SERVER['HTTP_COOKIE'])) $headers[] = 'Cookie: '.$_SERVER['HTTP_COOKIE'];
if ($method === 'POST') $headers[] = 'Content-Type: '.($_SERVER['CONTENT_TYPE'] ?? 'application/octet-stream');
$ch = curl_init('http://localhost'.$uri);
curl_setopt_array($ch, [
    CURLOPT_UNIX_SOCKET_PATH => 'app.sock', CURLOPT_HTTPHEADER => $headers,
    CURLOPT_PROXY => '', CURLOPT_HEADER => true, CURLOPT_RETURNTRANSFER => true,
    CURLOPT_FOLLOWLOCATION => false, CURLOPT_CONNECTTIMEOUT => 2, CURLOPT_TIMEOUT => 20,
    CURLOPT_NOBODY => $method==='HEAD', CURLOPT_CUSTOMREQUEST => $method,
]);
if ($method === 'POST') curl_setopt($ch,CURLOPT_POSTFIELDS,$body);
$reply = curl_exec($ch);
if ($reply === false && curl_errno($ch) === CURLE_COULDNT_CONNECT && wake()) $reply = curl_exec($ch);
if ($reply === false) stopRequest(503);
$size = curl_getinfo($ch,CURLINFO_HEADER_SIZE);
foreach (explode("\r\n",substr($reply,0,$size)) as $line) {
    if (preg_match('/^(content-type|content-security-policy|cache-control|vary|referrer-policy|permissions-policy|x-frame-options|location|content-range|accept-ranges|retry-after|allow):/i',$line)
        || ($admin && $tls && str_starts_with(strtolower($line),'set-cookie:'))) header($line);
}
http_response_code(curl_getinfo($ch,CURLINFO_HTTP_CODE));
if ($method !== 'HEAD') echo substr($reply,$size);
