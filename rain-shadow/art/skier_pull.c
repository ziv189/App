// Cloth in small steps: points with weight, lengths between them that want to stay as they are, a body of round bars that is
// exact, and cloth that can't go through cloth. Compiled and called by skier_pull.py.
#include <math.h>
#include <stdlib.h>
#include <string.h>

typedef struct { int n, m, bars, frames, steps, layers; double h, gravity, damp, rub, gap, apart, over, most; } Setup;

static inline double dot(const double *a, const double *b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

/* x, v: n x 3, changed. free_: 1 moves, 0 is held. pair, rest, firm (for longer, for shorter): the lengths.
   bar: frames x bars x 8 (from, to, both radii), low: for each point the lowest bar and the first one behind the highest it may touch.
   goal: frames x n x 3, pull: frames x n, how much of the way to its goal a point is drawn in each step. Held points are at their goal.
   layer: the garment of each point, 0 lies under 1. lies: n x 3, the shape in which neighbors are
   counted: arms and legs held away from the body. Whoever is close there may be close here. side: four neighbors of each point, whose cross is the way out. tug: n x 3, more than gravity. skip: bars some points ignore (bit by kind) */
void cloth(const Setup *s, double *x, double *v, const double *free_, const int *pair, const double *rest, const float *firm, const double *bar, const double *goal, const float *pull,
           const int *layer, const double *lies, const int *side, const double *tug, const int *kind, const int *barkind) {
  const int n = s->n; double *old = malloc(n * 24), *out = malloc(n * 24), *move = malloc(n * 24); int *count = malloc(n * 4);
  const double cell = (s->apart > s->over ? s->apart : s->over) * 1.0001; const int H = 1 << 17; int *head = malloc((H + 1) * 4), *list = malloc(n * 4), *key = malloc(n * 4);
  for (int step = 0; step < s->steps; step++) {
    double f = s->frames > 1 ? (double)step / (s->steps - 1) * (s->frames - 1) : 0; int f0 = (int)f; if (f0 > s->frames - 2) f0 = s->frames > 1 ? s->frames - 2 : 0; double t = f - f0; if (s->frames < 2) t = 0;
    const double *g0 = goal + (size_t)f0 * n * 3, *g1 = s->frames > 1 ? g0 + n * 3 : g0; const float *p0 = pull + (size_t)f0 * n, *p1 = s->frames > 1 ? p0 + n : p0;
    memcpy(old, x, n * 24); const double keep = exp(-s->damp * s->h);
    for (int i = 0; i < n; i++) {
      double *q = x + i * 3;
      if (free_[i] <= 0) { for (int k = 0; k < 3; k++) q[k] = g0[i * 3 + k] * (1 - t) + g1[i * 3 + k] * t; continue; }
      const double p = p0[i] * (1 - t) + p1[i] * t;
      for (int k = 0; k < 3; k++) { v[i * 3 + k] = (v[i * 3 + k] + (tug[i * 3 + k] - (k == 1 ? s->gravity : 0)) * s->h) * keep; q[k] += v[i * 3 + k] * s->h; if (p > 0) q[k] += (g0[i * 3 + k] * (1 - t) + g1[i * 3 + k] * t - q[k]) * p; }
    }
    // Lengths, one after the other, forward and then backward, so no side is favored.
    for (int j = 0; j < s->m; j++) {
      const int e = step & 1 ? s->m - 1 - j : j, a = pair[e * 2], b = pair[e * 2 + 1]; const double w = free_[a] + free_[b]; if (w <= 0) continue;
      double *p = x + a * 3, *q = x + b * 3, d[3] = {q[0] - p[0], q[1] - p[1], q[2] - p[2]}; const double l = sqrt(dot(d, d)) + 1e-12, c = (l - rest[e]) / (l * w) * firm[e * 2 + (l < rest[e])];
      for (int k = 0; k < 3; k++) { p[k] += d[k] * c * free_[a]; q[k] -= d[k] * c * free_[b]; }
    }
    // Cloth against cloth.
    if (s->apart > 0) {
      for (int i = 0; i < n; i++) { const int *o = side + i * 4; double a[3], b[3]; for (int k = 0; k < 3; k++) { a[k] = x[o[0] * 3 + k] - x[o[1] * 3 + k]; b[k] = x[o[2] * 3 + k] - x[o[3] * 3 + k]; } double c[3] = {a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]}, l = sqrt(dot(c, c)) + 1e-12; for (int k = 0; k < 3; k++) out[i * 3 + k] = c[k] / l; }
      #define SPOT(a, b, c) ((unsigned)((a) * 73856093 ^ (b) * 19349663 ^ (c) * 83492791) & (H - 1))
      memset(head, 0, (H + 1) * 4);
      for (int i = 0; i < n; i++) { key[i] = SPOT((int)floor(x[i * 3] / cell), (int)floor(x[i * 3 + 1] / cell), (int)floor(x[i * 3 + 2] / cell)); head[key[i] + 1]++; }
      for (int i = 0; i < H; i++) head[i + 1] += head[i];
      for (int i = 0; i < n; i++) list[head[key[i]]++] = i;
      for (int i = H; i > 0; i--) head[i] = head[i - 1]; head[0] = 0;
      memset(move, 0, n * 24); memset(count, 0, n * 4);
      for (int i = 0; i < n; i++) {
        const int a = (int)floor(x[i * 3] / cell), b = (int)floor(x[i * 3 + 1] / cell), c = (int)floor(x[i * 3 + 2] / cell); double best = 1e9; int under = -1;
        for (int u = -1; u < 2; u++) for (int o = -1; o < 2; o++) for (int w = -1; w < 2; w++) {
          const int k0 = SPOT(a + u, b + o, c + w);
          for (int z = head[k0]; z < head[k0 + 1]; z++) {
            const int j = list[z]; if (j == i) continue; double d[3] = {x[i * 3] - x[j * 3], x[i * 3 + 1] - x[j * 3 + 1], x[i * 3 + 2] - x[j * 3 + 2]}; const double l2 = dot(d, d);
            const double *p = lies + i * 3, *q = lies + j * 3, r[3] = {p[0] - q[0], p[1] - q[1], p[2] - q[2]}, r2 = dot(r, r);
            if (layer[j] < layer[i]) { if (l2 < s->over * s->over && l2 < best) { best = l2; under = j; } continue; }
            if (j < i || layer[i] != layer[j] || l2 > s->apart * s->apart || r2 < s->apart * s->apart * 2.2) continue;
            const double l = sqrt(l2) + 1e-9, by = (s->apart - l) * .5 / l; for (int k = 0; k < 3; k++) { move[i * 3 + k] += d[k] * by; move[j * 3 + k] -= d[k] * by; } count[i]++; count[j]++;
          }
        }
        if (under >= 0) { // never under the garment that is worn below it
          const double *m = out + under * 3, d[3] = {x[i * 3] - x[under * 3], x[i * 3 + 1] - x[under * 3 + 1], x[i * 3 + 2] - x[under * 3 + 2]}, far = dot(d, m);
          if (far < s->gap * 1.6) { double by = s->gap * 1.6 - far; if (by > .0025) by = .0025; for (int k = 0; k < 3; k++) { move[i * 3 + k] += m[k] * by * .7; move[under * 3 + k] -= m[k] * by * .3; } count[i]++; count[under]++; }
        }
      }
      for (int i = 0; i < n; i++) if (count[i] && free_[i] > 0) { const double c = count[i] > 1 ? 1. / (count[i] > 3 ? 3 : count[i]) * 1.5 : 1; for (int k = 0; k < 3; k++) x[i * 3 + k] += move[i * 3 + k] * (c > 1 ? 1 : c); }
    }
    // The body. The deepest bar counts.
    const double *b0 = bar + (size_t)f0 * s->bars * 8, *b1 = s->frames > 1 ? b0 + s->bars * 8 : b0;
    for (int i = 0; i < n; i++) {
      if (free_[i] <= 0) continue;
      double *q = x + i * 3, m[3] = {0, 0, 0}; int touch = 0;
      for (int turn = 0; turn < 2; turn++) {
        double worst = s->gap, way[3]; int hit = 0;
        for (int j = 0; j < s->bars; j++) {
          if (!(kind[i] >> barkind[j] & 1)) continue;
          double a[3], d[3], e[3]; const double *u = b0 + j * 8, *w = b1 + j * 8; for (int k = 0; k < 3; k++) { a[k] = u[k] * (1 - t) + w[k] * t; d[k] = u[3 + k] * (1 - t) + w[3 + k] * t - a[k]; e[k] = q[k] - a[k]; }
          double l = dot(d, d), c = l > 0 ? dot(e, d) / l : 0; c = c < 0 ? 0 : c > 1 ? 1 : c; for (int k = 0; k < 3; k++) e[k] -= d[k] * c; l = sqrt(dot(e, e)) + 1e-9;
          const double far = l - (u[6] * (1 - t) + w[6] * t) * (1 - c) - (u[7] * (1 - t) + w[7] * t) * c; if (far < worst) { worst = far; hit = 1; for (int k = 0; k < 3; k++) way[k] = e[k] / l; }
        }
        if (!hit) break;
        touch = 1; for (int k = 0; k < 3; k++) { q[k] += way[k] * (s->gap - worst); m[k] = way[k]; }
      }
      double w[3], l = 0; for (int k = 0; k < 3; k++) { w[k] = (q[k] - old[i * 3 + k]) / s->h; }
      if (touch) { const double into = dot(w, m); for (int k = 0; k < 3; k++) w[k] -= (w[k] - m[k] * into) * s->rub; }
      l = sqrt(dot(w, w)); if (l > s->most) for (int k = 0; k < 3; k++) w[k] *= s->most / l;
      if (!(l < 1e6)) for (int k = 0; k < 3; k++) { q[k] = old[i * 3 + k]; w[k] = 0; }
      memcpy(v + i * 3, w, 24);
    }
  }
  free(old); free(out); free(move); free(count); free(head); free(list); free(key);
}
