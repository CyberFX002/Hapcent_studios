<?php
/*
  PHP backend for the admin panel and the public content feed (cPanel / Apache + PHP 7.4+).
  The .htaccess in the site root sends every /api/... request here.

  Security design
  - Content and the admin account are stored outside the web root when the host allows it
    (a "hapcent-data" folder next to public_html); otherwise in data/, which is also blocked
    by .htaccess and written as PHP-guarded files so it can never be downloaded.
  - The starting password is Hapcentstudios. It can be changed any time from the admin. Passwords
    are stored hashed (via password_hash).
  - Failed sign-ins are rate limited per visitor and globally. Sessions are signed, HttpOnly,
    SameSite=Strict (Secure on https), expire after 8 hours and end when the password changes.
  - Every state-changing request must come from this site (Origin check) and from a signed-in admin.
  - Uploaded images are decoded and re-encoded on the server (removes hidden data and location
    metadata), get random names, and live in a folder where scripts cannot run.
  Optional environment variables: ADMIN_USERNAME, ADMIN_PASSWORD (first run only), DATA_DIR.
*/

@ini_set('display_errors', '0');
@ini_set('log_errors', '1');
error_reporting(E_ALL);

const SESSION_SECONDS = 28800;      // 8 hours
const LOCK_WINDOW = 900;            // 15 minutes
const MAX_FAILS_PER_VISITOR = 5;
const MAX_FAILS_ALL = 40;
const MAX_UPLOADS = 800;

$TYPES = [
  'projects' => ['categories' => ['marketing', 'brand', 'motion', 'photo', 'web']],
  'insights' => ['categories' => ['Marketing', 'Brand & Design', 'Web & Technology', 'Business Growth']],
];

function site_root() { return dirname(__DIR__); }

function data_dir() {
  static $dir = null;
  if ($dir !== null) return $dir;
  $env = getenv('DATA_DIR');
  if ($env) return $dir = rtrim($env, '/\\');
  $legacy = site_root() . '/data';
  $outside = dirname(site_root()) . '/hapcent-data';
  if (is_file($legacy . '/admin.php')) return $dir = $legacy;          // already in use here
  if (is_dir($outside) && @is_writable($outside)) return $dir = $outside;
  if (!is_dir($outside) && @is_writable(dirname(site_root())) && @mkdir($outside, 0750)) return $dir = $outside;
  return $dir = $legacy;
}

function text_len($s) { return function_exists('mb_strlen') ? mb_strlen($s) : strlen(utf8_decode($s)); }

function out($code, $body, $extra = []) {
  http_response_code($code);
  header('Content-Type: application/json; charset=utf-8');
  header('Cache-Control: no-store');
  header('X-Content-Type-Options: nosniff');
  header('X-Frame-Options: DENY');
  foreach ($extra as $h) header($h, false);
  echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}

function protect_dir($dir) {
  if (!is_file($dir . '/.htaccess')) @file_put_contents($dir . '/.htaccess', "Require all denied\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n");
  if (!is_file($dir . '/index.html')) @file_put_contents($dir . '/index.html', '');
}

function guarded_read($file, $fallback) {
  if (!is_file($file)) return $fallback;
  $raw = file_get_contents($file);
  $pos = strpos($raw, "\n");
  $data = json_decode($pos === false ? '' : substr($raw, $pos + 1), true);
  return $data === null ? $fallback : $data;
}

function guarded_write($file, $data) {
  $dir = dirname($file);
  if (!is_dir($dir)) @mkdir($dir, 0750, true);
  protect_dir($dir);
  $tmp = $file . '.tmp';
  if (@file_put_contents($tmp, "<?php http_response_code(404); exit; ?>\n" . json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX) === false) {
    out(500, ['error' => 'Your changes could not be saved. Make the site folder writable.']);
  }
  @chmod($tmp, 0640);
  rename($tmp, $file);
}

function secret() {
  $s = guarded_read(data_dir() . '/secret.php', null);
  if ($s && !empty($s['key'])) return $s['key'];
  $key = bin2hex(random_bytes(32));
  guarded_write(data_dir() . '/secret.php', ['key' => $key]);
  return $key;
}

function account() {
  $a = guarded_read(data_dir() . '/admin.php', null);
  if ($a && !empty($a['hash'])) return $a;
  $initial = getenv('ADMIN_PASSWORD');
  $a = [
    'hash' => password_hash($initial ?: 'Hapcentstudios', PASSWORD_DEFAULT),
    'v' => bin2hex(random_bytes(8)),
  ];
  guarded_write(data_dir() . '/admin.php', $a);
  return $a;
}

function admin_username() { return strtolower(trim((string)(getenv('ADMIN_USERNAME') ?: 'hapcentstudios'))); }

/* ---------- sessions ---------- */
function is_https() {
  return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}

function make_token() {
  $payload = 'admin.' . (time() + SESSION_SECONDS) . '.' . account()['v'];
  return $payload . '.' . hash_hmac('sha256', $payload, secret());
}

function token_ok($token) {
  $p = explode('.', (string)$token);
  if (count($p) !== 4 || $p[0] !== 'admin') return false;
  $payload = $p[0] . '.' . $p[1] . '.' . $p[2];
  return hash_equals(hash_hmac('sha256', $payload, secret()), $p[3]) && (int)$p[1] > time() && hash_equals(account()['v'], $p[2]);
}

function set_cookie_token($value, $age) {
  $secure = is_https() ? '; Secure' : '';
  $life = $age > 0 ? '' : '; Max-Age=0';   // a session cookie: it ends when the browser is closed
  header('Set-Cookie: hs_access=' . $value . '; Path=/api; HttpOnly; SameSite=Strict' . $life . $secure, false);
}

function signed_in() { return token_ok($_COOKIE['hs_access'] ?? ''); }

function same_origin() {
  $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
  $host = $_SERVER['HTTP_HOST'] ?? '';
  if (!$origin || !$host) return false;
  $p = parse_url($origin);
  $originHost = ($p['host'] ?? '') . (isset($p['port']) ? ':' . $p['port'] : '');
  return strcasecmp($originHost, $host) === 0;
}

/* ---------- rate limiting ---------- */
function visitor_key() { return hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? 'unknown') . '|' . secret()); }

function attempts_load() {
  $all = guarded_read(data_dir() . '/attempts.php', []);
  $cut = time() - LOCK_WINDOW;
  foreach ($all as $k => $list) {
    $all[$k] = array_values(array_filter($list, function ($t) use ($cut) { return $t > $cut; }));
    if (!$all[$k]) unset($all[$k]);
  }
  return $all;
}

function lock_seconds() {
  $all = attempts_load();
  $mine = $all[visitor_key()] ?? [];
  $everyone = $all['_all'] ?? [];
  $wait = 0;
  if (count($mine) >= MAX_FAILS_PER_VISITOR) $wait = max($wait, min($mine) + LOCK_WINDOW - time());
  if (count($everyone) >= MAX_FAILS_ALL) $wait = max($wait, min($everyone) + LOCK_WINDOW - time());
  return $wait;
}

function check_locked() {
  $wait = lock_seconds();
  if ($wait > 0) out(429, ['error' => 'Too many failed attempts. Try again in ' . max(1, (int)ceil($wait / 60)) . ' minute(s).'], ['Retry-After: ' . $wait]);
}

function record_failure() {
  $all = attempts_load();
  $all[visitor_key()][] = time();
  $all['_all'][] = time();
  guarded_write(data_dir() . '/attempts.php', $all);
  usleep(600000);
}

function clear_failures() {
  $all = attempts_load();
  unset($all[visitor_key()]);
  guarded_write(data_dir() . '/attempts.php', $all);
}

function body($max = 200000) {
  $raw = file_get_contents('php://input');
  if (strlen($raw) > $max) out(413, ['error' => 'That request is too large.']);
  $data = json_decode($raw, true);
  return is_array($data) ? $data : [];
}

function password_problem($p) {
  if (text_len($p) < 12 || text_len($p) > 128) return 'Use a password between 12 and 128 characters.';
  $lower = strtolower($p);
  if (strpos($lower, 'hapcent') !== false || strpos($lower, admin_username()) !== false) return 'The password cannot contain the site or username.';
  if (count(array_unique(str_split($p))) < 5) return 'Choose a password that is less repetitive.';
  if (in_array($lower, ['password1234', 'passwordpassword', '123456789012', 'qwertyuiopas', 'adminadminadmin', '111111111111'], true)) return 'That password is too common.';
  $classes = (preg_match('/[a-z]/', $p) ? 1 : 0) + (preg_match('/[A-Z]/', $p) ? 1 : 0) + (preg_match('/\d/', $p) ? 1 : 0) + (preg_match('/[^a-zA-Z\d]/', $p) ? 1 : 0);
  if ($classes < 2) return 'Mix at least two kinds of characters (letters, numbers, symbols or spaces).';
  return '';
}

/* ---------- content ---------- */
function str_ok($v, $max) { return ($v === null || $v === '') || (is_string($v) && text_len($v) <= $max); }

function url_ok($v) {
  if (!$v) return true;
  if (!is_string($v) || preg_match('#^\s*//#', $v) || strlen($v) > 2000) return false;
  if (preg_match('#^[a-z][a-z0-9+.-]*:#i', $v)) return (bool)preg_match('#^https?://#i', $v);
  return true;
}

function validate($type, $in) {
  global $TYPES;
  if (!isset($TYPES[$type]) || !is_array($in)) return null;
  $fields = $type === 'projects'
    ? ['title', 'category', 'tags', 'year', 'summary', 'image', 'url', 'is_published']
    : ['slug', 'title', 'category', 'date', 'read_time', 'excerpt', 'image', 'content', 'is_published'];
  $v = [];
  foreach ($fields as $f) if (array_key_exists($f, $in)) $v[$f] = $in[$f];
  if (empty($v['title']) || !is_string($v['title']) || text_len($v['title']) > 160) return null;
  if (!isset($v['category']) || !in_array($v['category'], $TYPES[$type]['categories'], true)) return null;
  if (!isset($v['is_published']) || !is_bool($v['is_published'])) return null;
  if (!url_ok($v['image'] ?? '')) return null;
  if ($type === 'projects') {
    if (!isset($v['tags'])) $v['tags'] = [];
    if (!is_array($v['tags']) || count($v['tags']) > 12) return null;
    foreach ($v['tags'] as $t) if (!is_string($t) || text_len($t) > 40) return null;
    $v['tags'] = array_values($v['tags']);
    if (!str_ok($v['summary'] ?? '', 1200) || !str_ok($v['year'] ?? '', 4)) return null;
    if (!url_ok($v['url'] ?? '')) return null;
  } else {
    $slug = $v['slug'] ?? '';
    if (!is_string($slug) || !preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $slug) || strlen($slug) > 100) return null;
    $date = $v['date'] ?? '';
    if (!is_string($date) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || !strtotime($date)) return null;
    if (!str_ok($v['excerpt'] ?? '', 500) || !str_ok($v['content'] ?? '', 50000) || !str_ok($v['read_time'] ?? '', 40)) return null;
  }
  foreach ($v as $k => $x) if ($x === null) $v[$k] = '';
  return $v;
}

function uuid4() {
  $d = random_bytes(16);
  $d[6] = chr((ord($d[6]) & 0x0f) | 0x40);
  $d[8] = chr((ord($d[8]) & 0x3f) | 0x80);
  return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($d), 4));
}

function load($type) { return guarded_read(data_dir() . '/' . $type . '.php', []); }
function save($type, $items) { guarded_write(data_dir() . '/' . $type . '.php', array_values($items)); }
function newest($items) { usort($items, function ($a, $b) { return strcmp($b['created_at'] ?? '', $a['created_at'] ?? ''); }); return $items; }

/* ---------- uploads ---------- */
function upload_dir() { return site_root() . '/assets/uploads'; }

function images_in_use() {
  $used = [];
  foreach (['projects', 'insights'] as $t) foreach (load($t) as $i) if (!empty($i['image'])) $used[$i['image']] = true;
  return $used;
}

/* Deletes an uploaded image once nothing uses it any more. */
function drop_upload($path) {
  if (!is_string($path) || !preg_match('#^assets/uploads/[a-z0-9.-]+$#i', $path)) return;
  if (isset(images_in_use()[$path])) return;
  $file = upload_dir() . '/' . basename($path);
  if (is_file($file)) @unlink($file);
}

/* Removes images uploaded more than a day ago that no project or article ended up using. */
function sweep_uploads() {
  $used = images_in_use();
  foreach (glob(upload_dir() . '/*.{jpg,webp,png}', GLOB_BRACE) ?: [] as $file) {
    if (!isset($used['assets/uploads/' . basename($file)]) && filemtime($file) < time() - 86400) @unlink($file);
  }
}

function save_image($bin, $info) {
  $dir = upload_dir();
  if (!is_dir($dir) && !@mkdir($dir, 0755, true)) out(500, ['error' => 'The uploads folder cannot be created. Make the assets folder writable.']);
  if (!is_file($dir . '/.htaccess')) @file_put_contents($dir . '/.htaccess', "Options -Indexes -ExecCGI\n<IfModule mod_headers.c>\n  Header set X-Content-Type-Options \"nosniff\"\n  Header set Content-Security-Policy \"default-src 'none'\"\n</IfModule>\n<FilesMatch \"\\.(php|phtml|php[0-9]|phar|pl|py|cgi|sh)$\">\n  Require all denied\n</FilesMatch>\n");
  if (!is_file($dir . '/index.html')) @file_put_contents($dir . '/index.html', '');
  sweep_uploads();
  if (count(glob($dir . '/*.*') ?: []) >= MAX_UPLOADS) out(400, ['error' => 'The image limit has been reached. Delete unused projects or articles first.']);
  $stem = gmdate('Ymd') . '-' . bin2hex(random_bytes(6));
  $mimeExt = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
  $img = function_exists('imagecreatefromstring') ? @imagecreatefromstring($bin) : false;
  if ($img) {
    $w = imagesx($img); $h = imagesy($img);
    $scale = min(1, 1600 / max($w, $h));
    $nw = max(1, (int)round($w * $scale)); $nh = max(1, (int)round($h * $scale));
    $canvas = imagecreatetruecolor($nw, $nh);
    imagefill($canvas, 0, 0, imagecolorallocate($canvas, 255, 255, 255));
    imagecopyresampled($canvas, $img, 0, 0, 0, 0, $nw, $nh, $w, $h);
    imagedestroy($img);
    $useWebp = function_exists('imagewebp');
    $name = $stem . ($useWebp ? '.webp' : '.jpg');
    $ok = $useWebp ? @imagewebp($canvas, $dir . '/' . $name, 82) : @imagejpeg($canvas, $dir . '/' . $name, 85);
    imagedestroy($canvas);
  } else {
    $name = $stem . '.' . $mimeExt[$info['mime']];
    $ok = @file_put_contents($dir . '/' . $name, $bin) !== false;
  }
  if (!$ok) out(500, ['error' => 'The image could not be saved. Make assets/uploads writable.']);
  @chmod($dir . '/' . $name, 0644);
  return 'assets/uploads/' . $name;
}

/* ---------- routing ---------- */
$path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
$route = '/api/' . trim(preg_replace('#^.*?/api/#', '', $path), '/');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$type = $_GET['type'] ?? '';
$id = $_GET['id'] ?? '';

if ($route === '/api/content') {
  if ($method !== 'GET') out(405, ['error' => 'Method not allowed.'], ['Allow: GET']);
  if (!isset($TYPES[$type])) out(400, ['error' => 'Choose projects or insights.']);
  out(200, ['items' => array_values(array_filter(newest(load($type)), function ($i) { return !empty($i['is_published']); }))]);
}

if ($route === '/api/auth/session') {
  signed_in() ? out(200, ['authenticated' => true]) : out(401, ['authenticated' => false]);
}

if ($method !== 'GET' && !same_origin()) out(403, ['error' => 'Request origin was rejected.']);

if ($route === '/api/auth/login') {
  if ($method !== 'POST') out(405, ['error' => 'Method not allowed.'], ['Allow: POST']);
  check_locked();
  $b = body(5000);
  $okName = hash_equals(admin_username(), strtolower(trim((string)($b['username'] ?? ''))));
  $acct = account();
  $okPass = password_verify((string)($b['password'] ?? ''), $acct['hash']);   // always checked, so timing does not reveal the username
  if (!($okName && $okPass)) { record_failure(); out(401, ['error' => 'The username or password is incorrect.']); }
  clear_failures();
  set_cookie_token(make_token(), SESSION_SECONDS);
  out(200, ['authenticated' => true]);
}

if ($route === '/api/auth/logout') {
  set_cookie_token('', 0);
  out(200, ['authenticated' => false]);
}

if (!signed_in()) out(401, ['error' => 'Please sign in to manage content.']);

if ($route === '/api/auth/password') {
  if ($method !== 'PATCH' && $method !== 'POST') out(405, ['error' => 'Method not allowed.'], ['Allow: PATCH']);
  check_locked();
  $b = body(5000);
  $acct = account();
  if (!password_verify((string)($b['current'] ?? ''), $acct['hash'])) { record_failure(); out(403, ['error' => 'Your current password is not correct.']); }
  $new = (string)($b['password'] ?? '');
  if (hash_equals((string)($b['current'] ?? ''), $new)) out(400, ['error' => 'Choose a password different from the current one.']);
  $problem = password_problem($new);
  if ($problem) out(400, ['error' => $problem]);
  guarded_write(data_dir() . '/admin.php', ['hash' => password_hash($new, PASSWORD_DEFAULT), 'v' => bin2hex(random_bytes(8))]);
  clear_failures();
  set_cookie_token(make_token(), SESSION_SECONDS);   // every other session is signed out; this one stays
  out(200, ['changed' => true]);
}

if ($route === '/api/admin/upload') {
  if ($method !== 'POST') out(405, ['error' => 'Method not allowed.'], ['Allow: POST']);
  $raw = file_get_contents('php://input');
  if (strlen($raw) > 6000000) out(413, ['error' => 'That image is too large. Try a smaller one.']);
  $b = json_decode($raw, true);
  $data = is_array($b) ? (string)($b['data'] ?? '') : '';
  if (!preg_match('#^data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=\s]+)$#', $data, $m)) out(400, ['error' => 'Choose a JPG, PNG or WebP image.']);
  $bin = base64_decode($m[2], true);
  $info = $bin === false ? false : @getimagesizefromstring($bin);
  $okMime = ['image/jpeg' => 1, 'image/png' => 1, 'image/webp' => 1];
  if (!$info || !isset($okMime[$info['mime']]) || $info[0] > 4000 || $info[1] > 4000 || $info[0] * $info[1] > 12000000) out(400, ['error' => 'That file is not a usable image (maximum 4000 px).']);
  out(200, ['url' => save_image($bin, $info)]);
}

if ($route === '/api/admin/content') {
  if (!isset($TYPES[$type])) out(400, ['error' => 'Choose projects or insights.']);
  $items = load($type);
  if ($method === 'GET') out(200, ['items' => newest($items)]);
  if ($method === 'POST' || $method === 'PATCH') {
    $v = validate($type, body());
    if (!$v) out(400, ['error' => 'Check the content fields and try again.']);
    if ($type === 'insights') foreach ($items as $i) if (($i['slug'] ?? '') === $v['slug'] && ($method === 'POST' || $i['id'] !== $id)) out(409, ['error' => 'That article slug is already used. Choose a different one.']);
    $now = gmdate('c');
    if ($method === 'POST') {
      $item = array_merge(['id' => uuid4(), 'created_at' => $now, 'updated_at' => $now], $v);
      $items[] = $item;
      save($type, $items);
      out(200, ['items' => [$item]]);
    }
    if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $id)) out(400, ['error' => 'A valid content ID is required.']);
    foreach ($items as $k => $i) if ($i['id'] === $id) {
      $items[$k] = array_merge($i, $v, ['updated_at' => $now]);
      save($type, $items);
      if (($i['image'] ?? '') !== ($v['image'] ?? '')) drop_upload($i['image'] ?? '');
      out(200, ['items' => [$items[$k]]]);
    }
    out(404, ['error' => 'That item no longer exists.']);
  }
  if ($method === 'DELETE') {
    $gone = null;
    foreach ($items as $i) if ($i['id'] === $id) $gone = $i;
    save($type, array_filter($items, function ($i) use ($id) { return $i['id'] !== $id; }));
    if ($gone) drop_upload($gone['image'] ?? '');
    out(200, ['deleted' => true]);
  }
  out(405, ['error' => 'Method not allowed.'], ['Allow: GET, POST, PATCH, DELETE']);
}

out(404, ['error' => 'Not found.']);
