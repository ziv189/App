// Fog in the valley, seen from the kicker: for every direction it walks through the air, and from every step in the fog it
// looks toward the sun. Built and called by sky.py.
//
// Meters. x points to the sun's compass direction, y to the right of it, z is the height over the sea. The eye is at 0, 0.

#include <math.h>
#include <pthread.h>
#include <stdlib.h>

typedef struct { const float *g; int nx, ny; float x0, y0, step; } Net;
typedef struct {
  Net ground, line;            // how high the ground is, and how high up its shadow reaches
  const float *soft; int n;    // a cube of noise that repeats, n on each side, 0 to 1
  float eye, sun_up;           // meters over the sea, radians
  float top, lumps, rise;      // the fog ends here, give or take this much, and climbs this much toward the far side
  float thick;                 // meters until a third of the light is left, deep in the fog
  float sun[3], sky[3], low[3];// light: from the sun, from above, from the bright strip around the sun
  int wide, tall; const float *turn, *up; // directions in degrees: turn for each column, up for each row
  float *out;                  // for each pixel: red, green, blue of the fog, and how much of what is behind it gets through
  const float *stop;           // for each pixel: meters to the mountain behind, or something huge
  int next; pthread_mutex_t lock;
} Work;

static inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float stepf(float a, float b, float x) { float t = clampf((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

static float read_net(const Net *n, float x, float y) {
  float i = clampf((x - n->x0) / n->step, 0, n->nx - 1.001f), j = clampf((y - n->y0) / n->step, 0, n->ny - 1.001f);
  int a = (int)i, b = (int)j; float u = i - a, v = j - b; const float *p = n->g + b * n->nx + a;
  return (p[0] * (1 - u) + p[1] * u) * (1 - v) + (p[n->nx] * (1 - u) + p[n->nx + 1] * u) * v;
}

static float noise(const Work *w, float x, float y, float z) {
  int n = w->n, m = n - 1; float fx = floorf(x), fy = floorf(y), fz = floorf(z), u = x - fx, v = y - fy, t = z - fz;
  int i = (int)fx & m, j = (int)fy & m, k = (int)fz & m, i1 = (i + 1) & m, j1 = (j + 1) & m, k1 = (k + 1) & m; const float *s = w->soft;
  #define S(a, b, c) s[((c) * n + (b)) * n + (a)]
  float a = (S(i, j, k) * (1 - u) + S(i1, j, k) * u) * (1 - v) + (S(i, j1, k) * (1 - u) + S(i1, j1, k) * u) * v;
  float b = (S(i, j, k1) * (1 - u) + S(i1, j, k1) * u) * (1 - v) + (S(i, j1, k1) * (1 - u) + S(i1, j1, k1) * u) * v;
  return a * (1 - t) + b * t;
}

// Round tops with creases between them, the way damp air boils up: 0 in a crease, 1 on a top.
static inline float puff(float n) { return fminf(1, 2.6f * fabsf(2 * n - 1)); }

// How thick the fog is here: 0 is clear, 1 as deep inside. `fine` also looks at the small lumps.
static float fog(const Work *w, float x, float y, float z, int fine) {
  float d = sqrtf(x * x + y * y), base = w->top + w->rise * stepf(4000, 17000, d);
  // On the far side it lies on the land like a blanket, and ends where the foothills begin.
  if (d > 3500) { float g = read_net(&w->ground, x, y); base = fmaxf(base, g + 62 * (1 - stepf(2170, 2340, g)) - 30 * stepf(2170, 2340, g)); }
  if (z > base + 4.5f * w->lumps + 130) return 0;
  // Long swells, puffs of a few hundred meters, and small ones on top of those.
  float a = noise(w, x / 1150 + 3.1f, y / 900 + 7.7f, .5f), b = puff(noise(w, x / 300 + 11.3f, y / 340 + 1.9f, 20.5f + z / 420)), c = puff(noise(w, x / 84 + 5.3f, y / 90 + 9.1f, 30.5f + z / 90));
  float top = base + w->lumps * (2.6f * (a - .5f) * 2 + 1.25f * (b - .45f) + .42f * (c - .45f) * (.35f + b));
  float h = top - z, k = fmaxf(stepf(-5, 30, h), stepf(base - 12, base - 44, z));   // no holes down to the ground
  if (fine && k > 0 && h < 60) { float e = noise(w, x / 24, y / 27, z / 13); k *= clampf(1 + 2.6f * (e - .5f), .05f, 1.9f); }
  // Above it a few flat sheets have come loose and lie in front of the mountains.
  float s = noise(w, x / 900 + 40, y / 1500 + 9, 40.5f), s2 = noise(w, x / 160 + 5, y / 420 + 2, 60.5f + z / 400);
  float lie = base + 85 + 60 * (s - .5f) * 2, sheet = stepf(.5f, .72f, s * .6f + s2 * .4f + .06f * stepf(6000, 14000, d)) * expf(-powf((z - lie) / 20, 2));
  return k + .10f * sheet * stepf(4500, 8000, d) + .004f * expf(-fmaxf(-h, 0) / 90);   // and a little is left everywhere over it
}

static float lobe(float g, float c) { float k = 1 + g * g - 2 * g * c; return (1 - g * g) / (12.566f * k * sqrtf(k)); }

static void column(Work *w, int i) {
  const float turn = w->turn[i] * .0174533f; const float R2 = 2 * 7326650.f; float su = w->sun_up, sx = cosf(su), sz = sinf(su);
  for (int r = 0; r < w->tall; r++) {
    float up = w->up[r] * .0174533f, dx = cosf(up) * cosf(turn), dy = cosf(up) * sinf(turn), dz = sinf(up), *o = w->out + (r * w->wide + i) * 4;
    float end = fminf(w->stop[r * w->wide + i], 60000), c = dx * sx + dz * sz, through = 1, L[3] = {0, 0, 0};
    float p[4], g = .74f; for (int k = 0; k < 4; k++, g *= .55f) p[k] = .93f * lobe(g, c) + .07f * lobe(-.3f, c);
    float t = 250 * (1 + .012f * (((i * 7 + r * 13) % 16) / 16.f));
    while (t < end && through > .004f) {
      float ds = clampf(.011f * t, 8, 220), m = t + ds * .5f, x = dx * m, y = dy * m, z = w->eye + dz * m + m * m / R2; t += ds;
      if (z > 2400 + 4.5f * w->lumps) { if (dz > 0) break; continue; }
      float k = fog(w, x, y, z, 1); if (k < 1e-4f) continue;
      float s = k / w->thick, gone = 1 - expf(-s * ds), clear = stepf(-25, 25, z - read_net(&w->line, x, y)), S[3] = {0, 0, 0};
      if (clear > 0) {
        float deep = 0, q = 0, h = 14;
        for (int j = 0; j < 9; j++) { q += h; deep += fog(w, x + sx * (q - h * .5f), y, z + sz * (q - h * .5f), j < 3) * h; h *= 1.85f; }
        deep /= w->thick; float a = 1, b = 1;
        for (int j = 0; j < 4; j++) { float e = clear * a * p[j] * expf(-deep * b); for (int n = 0; n < 3; n++) S[n] += w->sun[n] * e; a *= .62f; b *= .33f; }
      }
      float over = fmaxf(fmaxf(w->top + w->rise * stepf(4000, 17000, sqrtf(x * x + y * y)), read_net(&w->ground, x, y) + 40) - z, -60), sky = .30f + .70f * expf(-fmaxf(over, 0) / 70), side = .2f + .8f * powf(fmaxf(dx, 0), 3);
      for (int n = 0; n < 3; n++) { S[n] += w->sky[n] * sky + w->low[n] * sky * side; L[n] += through * gone * S[n]; }
      through *= 1 - gone;
    }
    o[0] = L[0]; o[1] = L[1]; o[2] = L[2]; o[3] = through;
  }
}

static void *run(void *v) {
  Work *w = v;
  for (;;) { pthread_mutex_lock(&w->lock); int i = w->next; w->next += 16; pthread_mutex_unlock(&w->lock); if (i >= w->wide) return 0; for (int k = i; k < i + 16 && k < w->wide; k++) column(w, k); }
}

void march(Work *w, int threads) {
  pthread_t t[16]; pthread_mutex_init(&w->lock, 0); w->next = 0;
  for (int i = 0; i < threads; i++) pthread_create(t + i, 0, run, w);
  for (int i = 0; i < threads; i++) pthread_join(t[i], 0);
}

// How high the shadow of the ground reaches at every point of a net, when the sun stands in the direction of x.
void shadow_line(const float *g, int nx, int ny, float step, float fall, float *out) {
  for (int j = 0; j < ny; j++) { float e = -1e9f; for (int i = nx - 1; i >= 0; i--) { e -= fall * step; if (g[j * nx + i] > e) e = g[j * nx + i]; out[j * nx + i] = e; } }
}
