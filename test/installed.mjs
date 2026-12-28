// Opens the installed Windows program and photographs the real window, title bar buttons included.
import { _electron } from 'playwright'; import { execFileSync } from 'node:child_process'; import path from 'node:path'; import fs from 'node:fs'; import assert from 'node:assert/strict';
const exe = path.join(process.env.LOCALAPPDATA, 'Programs/campaign-manager/Campaign Manager.exe'); assert.ok(fs.existsSync(exe), 'not installed at ' + exe + '; found ' + fs.readdirSync(path.join(process.env.LOCALAPPDATA, 'Programs')));
const app = await _electron.launch({ colorScheme: null, executablePath: exe }), p = await app.firstWindow(), errors = []; p.on('pageerror', e => errors.push(e.stack)); await p.waitForSelector('#cname'); await p.click('[data-act=sample]'); await p.waitForSelector('.r-world li'); await new Promise(r => setTimeout(r, 1500));
fs.mkdirSync('shots', { recursive: true }); execFileSync('powershell', ['-Command', "Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; [System.Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size); $i.Save((Join-Path (Get-Location) 'shots/windows-real.png'))"]);
console.log('installed program opens');
// The packaged speech engine and the real model download
const got = await p.evaluate(() => desktop.scribe('get')); assert.deepEqual(got, { ready: true }); const wav = fs.readFileSync(path.join(import.meta.dirname, 'speech.wav')), pcm = Array.from({ length: (wav.length - 44) >> 1 }, (_, i) => wav.readInt16LE(44 + i * 2) / 32768), t = Date.now();
const heard = await p.evaluate(x => desktop.scribe('hear', { pcm: new Float32Array(x), first: true, last: true }), pcm); console.log(heard, Date.now() - t, 'ms, model loading included'); assert.match(heard.map(l => l[1]).join(' '), /old portrait/);
assert.deepEqual(errors, []); app.process().kill(); process.exit(0);
