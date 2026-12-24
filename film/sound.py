# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["numpy","scipy"]
# ///
# Sound for the opening, made from scratch: kitchen hum, sizzle, a rising rumble, the blast, falling tiles, then the orbit chord.
import sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile
SR = 48000; DUR = 13.8; TB = 6.4; n = int(SR * DUR); t = np.arange(n) / SR; rng = np.random.default_rng(3); out = np.zeros((n, 2))
bp = lambda x, a, b, o=2: sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x, axis=0)
lp = lambda x, a, o=2: sosfilt(butter(o, a, 'low', fs=SR, output='sos'), x, axis=0)
hp = lambda x, a, o=2: sosfilt(butter(o, a, 'high', fs=SR, output='sos'), x, axis=0)
ss = lambda x, a, b: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))
N = lambda: rng.normal(0, 1, (n, 2)); hz = lambda m: 440 * 2 ** ((m - 69) / 12); dead = 1 - ss(t, TB - .07, TB - .02)  # a breath of silence just before
def at(sig, when, pan=0., g=1.):
    i = int(when * SR); k = min(len(sig), n - i)
    if k > 0: out[i:i + k] += sig[:k, None] * g * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)])
# calm kitchen
fade = ss(t, 0, .5) * dead; hum = sum(np.sin(2 * np.pi * f * t + p) * a for f, a, p in ((60, .5, 0), (120, .35, 1), (180, .12, 2), (300, .05, 0))); out += (hum * .05 * fade)[:, None]
siz = bp(N(), 3500, 9500) * (.5 + .5 * lp(np.abs(rng.normal(0, 1, (n, 1))), 9) * 1.2); out += siz * .055 * fade[:, None]
for w in (.3, .95, 3.05, 3.4, 4.2): k = np.arange(int(.12 * SR)) / SR; f0 = rng.choice([620, 780, 930]); at(sum(np.sin(2 * np.pi * f0 * m * k) * a * np.exp(-k * d) for m, a, d in ((1, 1, 30), (2.32, .5, 45), (4.25, .25, 70), (6.6, .1, 90))), w, rng.uniform(-.6, .6), .05)
# rumble and riser
rise = ss(t, TB - 1.15, TB - .05) ** 1.6 * dead; rum = lp(N(), 85, 3); rum /= np.abs(rum).max(); out += rum * .82 * rise[:, None]
f = 70 * 2 ** (np.clip((t - (TB - 1.2)) / 1.2, 0, 1) * 3.2); out += (np.sin(2 * np.pi * np.cumsum(f) / SR) * .066 * rise)[:, None]; out += hp(N(), 2500) * .05 * (rise ** 2)[:, None]
for i in range(70):
    w = TB - 1. + rng.random() ** .5 * .93; k = np.arange(int(.09 * SR)) / SR; at(np.sin(2 * np.pi * rng.uniform(1500, 5200) * k) * np.exp(-k * 70), w, rng.uniform(-.9, .9), .05 * rng.random() + .01)
# the net folds: a small motor and a latch for each side, then a hop, a clack and a landing
K_ = lambda d: np.arange(int(d * SR)) / SR
def latch(w, pan, g, f0=1500):
    k = K_(.16); at(sum(np.sin(2 * np.pi * f0 * m * k) * a * np.exp(-k * d) for m, a, d in ((1, 1, 60), (1.71, .7, 80), (3.4, .4, 130))) + .7 * rng.normal(0, 1, len(k)) * np.exp(-k * 420), w, pan, g); at(np.sin(2 * np.pi * 150 * k) * np.exp(-k * 48), w, pan, g * 1.6)
for a, pan, p0 in ((.62, -.35, 1.), (.74, 0, 1.12), (.80, .05, .94), (.90, .35, 1.06)):
    k = K_(.95); env = np.sin(np.pi * np.clip(k / .95, 0, 1)) ** .7; f = p0 * (150 + 170 * np.sin(np.pi * k / .95) ** 1.2); ph = 2 * np.pi * np.cumsum(f) / SR
    at((sum(np.sin(ph * m) / m for m in range(1, 7)) * (.75 + .25 * np.sin(ph / 6))) * env, a, pan, .021); latch(a + .93, pan, .05, 1350 * p0)
k = K_(.34); at(lp(rng.normal(0, 1, len(k)), 1400) * np.sin(np.pi * k / .34) ** 2, 1.98, .1, .16); latch(2.31, 0, .15, 980)
k = K_(.5); at(np.sin(2 * np.pi * (74 * k + 2.2 * (1 - np.exp(-k * 40)))) * np.exp(-k * 13) + .35 * lp(rng.normal(0, 1, len(k)), 700) * np.exp(-k * 45) * 4, 2.56, 0, .42); latch(2.565, 0, .07, 760); latch(2.77, .05, .05, 820)
def shake(w, much, count):  # pans, glasses and cutlery jumping where they stand
    for _ in range(count):
        k = K_(.22); f0 = rng.choice([1, 1.5, 2.1]) * rng.uniform(1100, 3200); at((np.sin(2 * np.pi * f0 * k) + .4 * np.sin(2 * np.pi * f0 * 2.7 * k)) * np.exp(-k * rng.uniform(18, 50)), w + rng.random() ** 1.7 * .42, rng.uniform(-.95, .95), much * rng.uniform(.25, 1))
shake(2.57, .022, 9)
# something is wrong with it: a hum that steps up and flutters each time it swells
SW = (3.95, 4.65, 5.25, 5.75); up = sum(ss(t, w, w + .22) for w in SW); live = ss(t, 2.6, 3.7) * dead
ph = 2 * np.pi * np.cumsum(58 * 2 ** (up * .42)) / SR; flut = 1 - (.18 + .1 * up) * (.5 + .5 * np.sin(2 * np.pi * np.cumsum(7 + 3.2 * up) / SR))
out += ((sum(np.sin(ph * m + m) / m ** .8 for m in (1, 2, 3, 5, 8)) + .25 * np.sin(ph * 16)) * flut * live * (.016 + .017 * up))[:, None] * np.array([1, .94])
for i, w in enumerate(SW):
    g = (.5, .64, .76, .84)[i]; k = K_(.55); f = (62 + 26 * i) * 2 ** (1.5 * ss(k, 0, .22)); at(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, k * 60) * np.exp(-k * 6.5), w - .02, 0, .42 * g)
    at(lp(rng.normal(0, 1, len(k)), 1000 + 500 * i) * np.sin(np.pi * np.clip(k / .3, 0, 1)) ** 1.5, w - .04, 0, .30 * g); shake(w + .05, .035 * g + .01, 12 + 9 * i)
    for _ in range(5 + 4 * i): k2 = K_(.03); at(hp(rng.normal(0, 1, len(k2)), 3000) * np.exp(-k2 * 230), w + rng.random() * .3, rng.uniform(-.25, .25), .08 * g * rng.uniform(.3, 1))
# each swell swallows one of the lights left on the counter: a small glass note bending down into it, then a gulp
for i, w in enumerate((3.95, 4.65, 5.25, 5.75, 6.34)):
    k = K_(.30); f = hz((86, 83, 81, 79, 76)[i]) * 2 ** (-1.6 * np.clip(k / .30, 0, 1) ** 2.2); at((np.sin(2 * np.pi * np.cumsum(f) / SR) + .3 * np.sin(4 * np.pi * np.cumsum(f) / SR)) * np.minimum(1, k * 90) * (1 - ss(k, .2, .30)), w - .24, (.75, .6, .45, .3, .15)[i], .075)
    k = K_(.12); at(np.sin(2 * np.pi * np.cumsum(420 * 2 ** (-2.2 * k / .12)) / SR) * np.sin(np.pi * k / .12), w - .01, .1, .16)
w = 2.95  # its corners chatter on the counter until it lifts off
while w < 5.2: latch(w, rng.uniform(-.12, .12), .010 + .016 * (w - 2.95) / 2.2, rng.uniform(700, 1100)); w += rng.uniform(.75, 1.25) * (.20 - .055 * (w - 2.95) / 2.2)
# blast
x = np.maximum(t - TB, 0); on = t >= TB; fr = 34 + 95 * np.exp(-x * 9); out += (np.sin(2 * np.pi * np.cumsum(fr * on) / SR) * np.exp(-x * 1.7) * on * .95)[:, None]
b = lp(N(), 900, 2); b /= np.abs(b).max(); out += b * (np.exp(-x * 3.4) * on * .9)[:, None]; out += hp(N(), 1200) * (np.exp(-x * 16) * on * .22)[:, None]; out += bp(N(), 250, 2400) * ((np.exp(-x * 1.5) * .05 + np.exp(-x * 5.5) * 1.2) * on)[:, None]
for i in range(420):  # tiles, plates and glass, thinning out
    w = TB + .03 + rng.exponential(.75)
    if w > DUR - .3: continue
    k = np.arange(int(.35 * SR)) / SR; f0 = rng.choice([1, 1.5, 2, 3]) * rng.uniform(900, 2600); at((np.sin(2 * np.pi * f0 * k) + .5 * np.sin(2 * np.pi * f0 * 2.76 * k) + .25 * np.sin(2 * np.pi * f0 * 5.4 * k)) * np.exp(-k * rng.uniform(12, 45)), w, rng.uniform(-1, 1), .05 * np.exp(-(w - TB) * .55) * rng.uniform(.3, 1))
# the ring's slots seat: small ones far off, three heavy catches for the segments in front
seat = lambda i: TB + 2.5 + ((i * 5) % 16) * .085 + 1.3
for i in (1, 3, 5, 7, 9): k = np.arange(int(.25 * SR)) / SR; at(np.sin(2 * np.pi * rng.uniform(170, 260) * k) * np.exp(-k * 36) + .2 * rng.normal(0, 1, len(k)) * np.exp(-k * 170), seat(i), .8 * np.sin(i), rng.uniform(.04, .07))
for i, g, f0, pan in ((13, .2, 92, .15), (14, .16, 104, .4), (12, .34, 70, -.1)):
    k = np.arange(int(.9 * SR)) / SR; th = np.sin(2 * np.pi * (f0 * k + 9 * (1 - np.exp(-k * 30)) / 30 * 6)) * np.exp(-k * 9); me = sum(np.sin(2 * np.pi * f0 * m * k) * a * np.exp(-k * d) for m, a, d in ((5.1, .22, 14), (8.7, .13, 20), (13.3, .07, 28))); at(th + me + .25 * rng.normal(0, 1, len(k)) * np.exp(-k * 120), seat(i), pan, g)
# the first chord of the orbit music opens underneath
pad = sum(np.sin(2 * np.pi * hz(m) * t * d + m) * a for m, a in ((38, 1.3), (50, .8), (57, .7), (60, .6), (64, .55), (65, .3), (72, .22)) for d in (.9985, 1.0015)); out += (pad * .034 * ss(t, TB + .7, TB + 4.5))[:, None]
for w, m in ((9.2, 74), (10.0, 69), (10.7, 77), (11.6, 72), (12.3, 81)): k = np.arange(int(1.4 * SR)) / SR; at(np.sin(2 * np.pi * hz(m) * k) * np.exp(-k * 2.6) * np.minimum(1, k * 80), w, rng.uniform(-.5, .5), .06)
# a large space opens at the blast
L = int(3.6 * SR); ir = rng.normal(0, 1, (L, 2)) * np.exp(-np.arange(L) / SR * 1.7)[:, None]; ir = lp(ir, 5200); ir /= np.sqrt((ir ** 2).sum(0)); send = out * (.06 + .94 * on)[:, None]
wet = np.stack([fftconvolve(send[:, c], ir[:, c])[:n] for c in range(2)], 1); mix = out + wet * .33; mix *= (1 - .0 * t)[:, None]; mix = np.tanh(mix * 1.15) * .86; mix *= (1 - .34 * (t >= TB - .02) * (1 - ss(t, TB + .5, TB + 1.8)))[:, None]
wavfile.write(sys.argv[1], SR, (mix * 32767).astype('i2'))
