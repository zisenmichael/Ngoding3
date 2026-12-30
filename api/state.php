<?php
header('Content-Type: application/json');
header('Cache-Control: no-store');
const WALLS = [[-14,-10,6,4,5],[12,-14,4,7,7],[18,6,5,5,3],[-18,12,7,4,4],[6,18,6,3,2.5],
  [-4,-22,8,3,6],[26,-4,3,8,5],[-28,-4,4,6,8],[-10,26,4,4,3],[14,26,7,5,6],
  [32,18,6,8,9],[-34,14,8,6,11],[-30,-30,8,8,14],[30,-28,7,7,12],[0,36,10,5,8],[2,-38,9,6,10]];
$dir = __DIR__ . '/../data';
if (!is_dir($dir)) mkdir($dir, 0777, true);
$in = json_decode(file_get_contents('php://input'), true) ?: [];
$a = $_GET['a'] ?? '';
function fail($m) { echo json_encode(['error' => $m]); exit; }
$code = $a === 'create' ? strtoupper(substr(bin2hex(random_bytes(3)), 0, 5))
  : strtoupper(preg_replace('/[^a-z0-9]/i', '', $in['room'] ?? ''));
if (strlen($code) !== 5) fail('Kode room harus 5 karakter.');
// Berkas .php dengan exit di baris pertama agar token tidak bisa diunduh
$file = "$dir/room_$code.php";
if ($a !== 'create' && !is_file($file)) fail('Room tidak ditemukan.');
if ($a === 'create') foreach (glob("$dir/room_*.php") as $old)
  if (time() - filemtime($old) > 3600) @unlink($old);
$fp = fopen($file, 'c+');
flock($fp, LOCK_EX);
$s = json_decode(substr(stream_get_contents($fp), 15), true);
$now = microtime(true);
function loot() {
  $cfg = json_decode(@file_get_contents(__DIR__ . '/../data/world_state.json'), true);
  $l = [];
  foreach ($cfg['loot'] ?? [] as $it)
    $l[] = ['id' => uniqid('', true), 'type' => $it['type'], 'x' => (float)$it['x'], 'z' => (float)$it['z']];
  return $l;
}
function push(&$x, &$z, $r, $boxes = WALLS) {
  foreach ($boxes as [$wx,$wz,$w,$d]) {
    $dx = $x - $wx; $dz = $z - $wz;
    $ox = $w/2 + $r - abs($dx); $oz = $d/2 + $r - abs($dz);
    if ($ox > 0 && $oz > 0) { if ($ox < $oz) $x += $dx < 0 ? -$ox : $ox; else $z += $dz < 0 ? -$oz : $oz; }
  }
}
if (!$s) $s = ['start'=>$now,'last'=>$now,'wave'=>0,'next'=>$now+5,'players'=>[],'zombies'=>[],'loot'=>loot()];
foreach ($s['players'] as $id => $p) if ($now - $p['seen'] > 10) unset($s['players'][$id]);
$pid = preg_replace('/[^a-f0-9]/', '', $in['pid'] ?? '');
$out = [];
if ($a === 'create' || $a === 'join') {
  if (count($s['players']) >= 8) fail('Room penuh (maksimal 8).');
  $pid = bin2hex(random_bytes(6)); $token = bin2hex(random_bytes(12));
  $name = trim(preg_replace('/[^\p{L}\p{N} _-]/u', '', $in['name'] ?? ''));
  preg_match('/^.{0,14}/u', $name, $m);
  $s['players'][$pid] = ['token'=>$token,'name'=>$m[0] ?: 'Penyintas','x'=>0,'z'=>0,'yaw'=>0,
    'hp'=>100,'score'=>0,'seen'=>$now,'inv'=>[],'wood'=>15,'max'=>6,'shot'=>0];
  $out = ['room'=>$code,'pid'=>$pid,'token'=>$token,'walls'=>WALLS];
} else {
  if (!isset($s['players'][$pid]) || !hash_equals($s['players'][$pid]['token'], (string)($in['token'] ?? '')))
    fail('Sesi berakhir. Masuk room lagi.');
  if ($a === 'leave') unset($s['players'][$pid]);
  else {
    $p = &$s['players'][$pid];
    $p['seen'] = $now;
    foreach (['x','z','yaw'] as $k) $p[$k] = (float)($in[$k] ?? 0);
    if ($p['hp'] > 0) {
      foreach (array_slice($in['events'] ?? [], 0, 12) as $e) {
        $t = $e['t'] ?? ''; $id = $e['id'] ?? '';
        if ($t === 'shot') {
          $p['shot']++;
          $dmg = ['pistol'=>34,'shotgun'=>22,'rifle'=>24,'sniper'=>150][$e['w'] ?? ''] ?? 34;
          foreach (array_slice((array)($e['hits'] ?? []), 0, 8) as $hit)
            foreach ($s['zombies'] as $i => $z) if ($z['id'] === $hit) {
              $s['zombies'][$i]['hp'] -= $dmg; $p['score'] += 10;
              if ($s['zombies'][$i]['hp'] <= 0) { $p['score'] += 90; $p['wood'] += 2; unset($s['zombies'][$i]); }
            }
        } elseif ($t === 'build') {
          $spec = ['barricade'=>[3,0.6,3,150],'wall'=>[4,0.8,6,400],'turret'=>[1,1,12,200]][$e['k'] ?? ''] ?? null;
          $x = (float)($e['x'] ?? 0); $z = (float)($e['z'] ?? 0);
          if ($spec && $p['wood'] >= $spec[2] && count($s['builds'] ?? []) < 60 && hypot($x-$p['x'], $z-$p['z']) < 8) {
            [$w, $d, $cost, $hp] = $spec; if (!empty($e['r'])) [$w, $d] = [$d, $w];
            $p['wood'] -= $cost;
            $s['builds'][] = ['id'=>uniqid('b', true),'k'=>$e['k'],'x'=>$x,'z'=>$z,'box'=>[$x,$z,$w,$d],'hp'=>$hp,'cd'=>0,'a'=>0,'shot'=>0];
          }
        } elseif ($t === 'pick') {
          foreach ($s['loot'] as $i => $l) if ($l['id'] === $id && hypot($l['x']-$p['x'], $l['z']-$p['z']) < 3.5) {
            if ($l['type'] === 'Backpack') $p['max'] += 6;
            elseif (count($p['inv']) < $p['max']) $p['inv'][] = $l['type'];
            else continue;
            unset($s['loot'][$i]);
          }
        } elseif ($t === 'use') {
          $i = array_search($id, $p['inv'], true);
          if ($i !== false) { array_splice($p['inv'], $i, 1); if ($id === 'Medkit') $p['hp'] = min(100, $p['hp'] + 45); $out['used'][] = $id; }
        } elseif ($t === 'starve') $p['hp'] -= 2;
      }
    }
    unset($p);
  }
}
// Simulasi zombie di server
$dt = min($now - $s['last'], 0.5); $s['last'] = $now;
if (!$s['zombies']) {
  if (!$s['next']) { $s['next'] = $now + 6; $s['loot'] = loot(); }
  elseif ($now >= $s['next']) {
    $s['wave']++; $s['next'] = 0;
    foreach ($s['players'] as &$q) $q['wood'] += 8; unset($q);
    for ($i = 0; $i < min(3 + 2 * $s['wave'], 24); $i++) {
      $g = mt_rand(0, 628) / 100;
      $s['zombies'][] = ['id'=>uniqid('z', true),'x'=>cos($g)*38,'z'=>sin($g)*38,'hp'=>100];
    }
  }
}
foreach ($s['zombies'] as &$z) {
  $best = null; $bd = 1e9;
  foreach ($s['players'] as $id => $p) {
    $d = hypot($p['x']-$z['x'], $p['z']-$z['z']);
    if ($p['hp'] > 0 && $d < $bd) { $bd = $d; $best = $id; }
  }
  if ($best === null) continue;
  $p = &$s['players'][$best];
  if ($bd > 1.3) {
    $v = min(1.8 + $s['wave'] * 0.15, 4) * $dt / $bd;
    $z['x'] += ($p['x'] - $z['x']) * $v; $z['z'] += ($p['z'] - $z['z']) * $v;
    push($z['x'], $z['z'], 0.5);
    foreach ($s['builds'] ?? [] as $i => $o) {
      [$bx,$bz,$w,$d] = $o['box'];
      if (abs($z['x']-$bx) < $w/2 + 0.65 && abs($z['z']-$bz) < $d/2 + 0.65) $s['builds'][$i]['hp'] -= 15 * $dt;
      push($z['x'], $z['z'], 0.5, [$o['box']]);
    }
  } else $p['hp'] = max(0, $p['hp'] - 12 * $dt);
  unset($p);
}
unset($z);
// Bot teman: menembak zombie yang terlihat, selain itu mengikuti pemain
function clear($a, $b) {
  for ($i = 1; $i < 24; $i++) {
    $x = $a['x'] + ($b['x'] - $a['x']) * $i / 24; $z = $a['z'] + ($b['z'] - $a['z']) * $i / 24; $ox = $x; $oz = $z;
    push($x, $z, 0); if ($x != $ox || $z != $oz) return false;
  }
  return true;
}
if (empty($s['bots'])) foreach (['Bima','Sari','Joko'] as $i => $n)
  $s['bots'][] = ['id'=>"bot$i",'name'=>"$n (bot)",'x'=>$i*2-2,'z'=>3,'yaw'=>0,'shot'=>0,'cd'=>0];
$alive = array_values(array_filter($s['players'], function ($p) { return $p['hp'] > 0; }));
foreach ($s['bots'] as $n => &$b) {
  $b['cd'] -= $dt; $target = null; $bd = 18;
  foreach ($s['zombies'] as $i => $z) {
    $d = hypot($z['x']-$b['x'], $z['z']-$b['z']);
    if ($d < $bd && clear($b, $z)) { $bd = $d; $target = $i; }
  }
  if ($alive) {
    $p = $alive[$n % count($alive)];
    $gx = $p['x'] + cos($n * 2.1) * 3; $gz = $p['z'] + sin($n * 2.1) * 3;
    $d = hypot($gx-$b['x'], $gz-$b['z']);
    if ($d > 0.5) {
      $v = min($d, 5 * $dt) / $d; $dx = ($gx-$b['x']) * $v; $dz = ($gz-$b['z']) * $v;
      $b['x'] += $dx; $b['z'] += $dz; $b['yaw'] = atan2(-$dx, -$dz); push($b['x'], $b['z'], 0.5);
    }
  }
  if ($target !== null) {
    $z = $s['zombies'][$target]; $b['yaw'] = atan2($b['x']-$z['x'], $b['z']-$z['z']);
    if ($b['cd'] <= 0) {
      $b['cd'] = 1; $b['shot']++; $s['zombies'][$target]['hp'] -= 20;
      if ($s['zombies'][$target]['hp'] <= 0) unset($s['zombies'][$target]);
    }
  }
}
unset($b);
foreach ($s['builds'] ?? [] as $n => $o) {
  if ($o['hp'] <= 0) { unset($s['builds'][$n]); continue; }
  if ($o['k'] !== 'turret' || ($s['builds'][$n]['cd'] -= $dt) > 0) continue;
  foreach ($s['zombies'] as $i => $z) if (hypot($z['x']-$o['x'], $z['z']-$o['z']) < 18 && clear($o, $z)) {
    $s['builds'][$n]['cd'] = 0.6; $s['builds'][$n]['shot']++; $s['builds'][$n]['a'] = atan2($z['x']-$o['x'], $z['z']-$o['z']);
    if (($s['zombies'][$i]['hp'] -= 18) <= 0) unset($s['zombies'][$i]);
    break;
  }
}
$s['builds'] = array_values($s['builds'] ?? []);
$s['zombies'] = array_values($s['zombies']); $s['loot'] = array_values($s['loot']);
rewind($fp); ftruncate($fp, 0); fwrite($fp, "<?php exit; ?>\n" . json_encode($s)); fclose($fp);
$public = [];
foreach ($s['players'] as $id => $p) { unset($p['token']); $public[$id] = $p; }
echo json_encode($out + ['players'=>(object)$public,'zombies'=>$s['zombies'],'bots'=>$s['bots'],'builds'=>$s['builds'],'loot'=>$s['loot'],
  'wave'=>$s['wave'],'time'=>fmod(8 + ($now - $s['start']) / 10, 24)]);