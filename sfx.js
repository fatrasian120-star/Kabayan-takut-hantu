// SFX mengikuti waktu narasi:  node render.js sfx sfx.wav
const path = require('path'), cp = require('child_process');
module.exports = (total, out) => {
  const ev = [], at = (t, name, db, extra = {}) => ev.push({t, name, db, ...extra});
  at(0, 'amb_malam', -23, {dur: total, loop: true});
  at(.15, 'boom', -23); at(.3, 'burunghantu', -17); at(1.0, 'hantu', -27, {dur: 3.4});
  for (let t = 1.55; t < 2.75; t += .33) at(t, 'thud', -25); at(2.8, 'cloth', -18);
  for (const t of [3.0, 3.45, 3.9]) { at(t - .03, 'ayam', -15); at(t, 'pop', -16); at(t + .08, 'cloth', -19); }
  for (let t = 4.0; t < 4.45; t += .15) at(t, 'thud', -26);
  at(4.55, 'woodslide', -22); at(5.75, 'hit', -18); at(6.05, 'pop', -16); at(6.75, 'cloth', -18); at(7.6, 'thud', -18);
  at(9.3, 'kentongan', -17); at(9.6, 'kentongan', -20); at(11.6, 'pop', -16); at(13.6, 'cloth', -19); at(14.0, 'shimmer', -18);
  at(16.2, 'woodslide', -23); for (let t = 16.6; t < 18.4; t += .34) at(t, 'wood', -27); at(19.0, 'thud', -19); at(16.9, 'burunghantu', -17); at(18.6, 'bubble', -23); at(20.6, 'bubble', -23);
  for (const t of [22.95, 23.6]) { at(t, 'dirt', -13); at(t + .18, 'cloth', -14); }
  at(24.65, 'hantu', -17, {dur: 5.2}); at(25.0, 'boom', -21); at(28.0, 'shimmer', -20);
  at(30.0, 'hit', -12); at(30.05, 'boom', -16); at(30.9, 'splash', -20); at(32.4, 'woodslide', -22);
  for (let t = 33.0; t < 35.7; t += .75) at(t, 'wood', -19);
  at(36.15, 'kentongan', -10); at(36.3, 'ding', -18); at(39.1, 'cloth', -13); at(39.7, 'cloth', -16);
  for (let t = 40.35; t < 45.4; t += .21) at(t, 'thud', -26);
  at(41.5, 'hantu', -24, {dur: 3.8});
  at(45.55, 'thud', -7); at(45.56, 'boom', -10); at(45.6, 'kentongan', -15); at(45.75, 'ayam', -15);
  for (let t = 46.6; t < 48.4; t += .24) at(t, 'wood', -27); at(47.0, 'kentongan', -20); at(47.35, 'kentongan', -20);
  at(48.9, 'cloth', -16); at(49.6, 'ayam', -16); at(51.4, 'pop', -16); at(52.6, 'ayam', -18);
  at(54.45, 'pop', -17); at(57.5, 'woodslide', -22); at(58.0, 'shimmer', -16); at(60.7, 'clapbig', -19);
  at(61.6, 'pop', -18); at(64.6, 'pop', -17); at(65.2, 'ding', -17); at(65.6, 'popper', -20); at(68.45, 'hit', -18);
  for (let t = 68.8; t < 70.5; t += .38) at(t, 'wood', -28);
  at(70.75, 'burunghantu', -16); at(72.2, 'woodslide', -24); at(73.5, 'hantu', -26, {dur: 2.2});
  at(74.85, 'shimmer', -21); at(74.86, 'boom', -20);
  at(76.45, 'hit', -9); at(76.5, 'boom', -13); at(76.6, 'ayam', -15);
  for (let t = 77.3; t < 79.5; t += .2) at(t, 'thud', -24); at(79.3, 'burunghantu', -18);
  const args = ['-v', 'error', '-y', '-f', 'lavfi', '-t', String(total), '-i', 'anullsrc=r=48000:cl=stereo'], chains = [], labels = ['[0:a]'];
  ev.forEach((e, i) => {
    if (e.loop) args.push('-stream_loop', '-1');
    args.push('-i', path.join(__dirname, 'sfx', e.name + '.ogg'));
    const f = ['aformat=sample_rates=48000:channel_layouts=stereo'];
    if (e.dur) f.push(`atrim=0:${e.dur}`, 'afade=t=in:d=0.12', `afade=t=out:st=${Math.max(0, e.dur - .35).toFixed(2)}:d=0.35`);
    f.push(`volume=${e.db}dB`, `adelay=${Math.round(e.t * 1000)}:all=1`);
    chains.push(`[${i + 1}:a]${f.join(',')}[s${i}]`); labels.push(`[s${i}]`);
  });
  chains.push(`${labels.join('')}amix=inputs=${labels.length}:duration=first:normalize=0,alimiter=limit=0.89:level=false[o]`);
  cp.execFileSync('ffmpeg', [...args, '-filter_complex', chains.join(';'), '-map', '[o]', '-c:a', 'pcm_s16le', out], {stdio: 'inherit'});
  console.log('sfx:', ev.length, 'suara');
};
