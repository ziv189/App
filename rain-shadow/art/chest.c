// For chest.py, which compiles and calls it: how far every point of a box is from a net of triangles, the net around a
// shape that is given as such distances, and the added light of a picture.
#include <math.h>
#include <stdlib.h>
#include <string.h>

typedef struct { float x, y, z; } P;
static inline P sub(P a, P b) { return (P){a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline P add(P a, P b, float k) { return (P){a.x + b.x * k, a.y + b.y * k, a.z + b.z * k}; }
static inline float dot(P a, P b) { return a.x * b.x + a.y * b.y + a.z * b.z; }

/* Distance in a band around the net, less than nothing inside. `side`: seven normals per triangle, for its face, its three
   edges (ab, bc, ca) and its three corners: whichever is nearest says which side we are on. Points that are
   further away keep 1e9. */
void distance(int many, const P *tri, const P *side, const int *n, const float *low, float h, float band, float *out) {
  long all = (long)n[0] * n[1] * n[2];
  float *far = malloc(all * sizeof(float));
  for (long i = 0; i < all; i++) far[i] = 1e9f, out[i] = 1e9f;
  for (int t = 0; t < many; t++) {
    P a = tri[3 * t], b = tri[3 * t + 1], c = tri[3 * t + 2]; const P *s = side + 7 * t;
    int lo[3], hi[3]; const float *q = (const float *)(tri + 3 * t);
    for (int k = 0; k < 3; k++) {
      float u = fminf(q[k], fminf(q[3 + k], q[6 + k])), v = fmaxf(q[k], fmaxf(q[3 + k], q[6 + k]));
      lo[k] = (int)ceilf((u - band - low[k]) / h); hi[k] = (int)floorf((v + band - low[k]) / h);
      if (lo[k] < 0) lo[k] = 0;
      if (hi[k] > n[k] - 1) hi[k] = n[k] - 1;
    }
    P ab = sub(b, a), ac = sub(c, a);
    for (int z = lo[2]; z <= hi[2]; z++) for (int y = lo[1]; y <= hi[1]; y++) for (int x = lo[0]; x <= hi[0]; x++) {
      P p = {low[0] + x * h, low[1] + y * h, low[2] + z * h}, ap = sub(p, a), bp = sub(p, b), cp = sub(p, c), w; int which;
      float d1 = dot(ab, ap), d2 = dot(ac, ap), d3 = dot(ab, bp), d4 = dot(ac, bp), d5 = dot(ab, cp), d6 = dot(ac, cp);
      float va = d3 * d6 - d5 * d4, vb = d5 * d2 - d1 * d6, vc = d1 * d4 - d3 * d2;
      if (d1 <= 0 && d2 <= 0) w = a, which = 4;
      else if (d3 >= 0 && d4 <= d3) w = b, which = 5;
      else if (vc <= 0 && d1 >= 0 && d3 <= 0) w = add(a, ab, d1 / (d1 - d3)), which = 1;
      else if (d6 >= 0 && d5 <= d6) w = c, which = 6;
      else if (vb <= 0 && d2 >= 0 && d6 <= 0) w = add(a, ac, d2 / (d2 - d6)), which = 3;
      else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) w = add(b, sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6)), which = 2;
      else { float e = 1 / (va + vb + vc); w = add(add(a, ab, vb * e), ac, vc * e); which = 0; }
      P r = sub(p, w); float d = dot(r, r); long i = ((long)z * n[1] + y) * n[0] + x;
      if (d < far[i]) { far[i] = d; d = sqrtf(d); out[i] = dot(r, s[which]) < 0 ? -d : d; }
    }
  }
  free(far);
}

/* The net where the distance is nothing: one corner in every cell it runs through. Gives back how many; with place = 0 it only counts. */
void net(const int *n, const float *d, float *place, int *quad, long *count) {
  long sx = 1, sy = n[0], sz = (long)n[0] * n[1], corners = 0, faces = 0; int *id = place ? malloc(sz * n[2] * sizeof(int)) : 0;
  long s[3] = {sx, sy, sz};
  for (int z = 0; z < n[2] - 1; z++) for (int y = 0; y < n[1] - 1; y++) for (int x = 0; x < n[0] - 1; x++) {
    long i = z * sz + y * sy + x; int in = 0; float v[8];
    for (int k = 0; k < 8; k++) { v[k] = d[i + (k & 1) * sx + (k >> 1 & 1) * sy + (k >> 2) * sz]; in += v[k] < 0; }
    if (in == 0 || in == 8) continue;
    if (place) {
      float q[3] = {0, 0, 0}; int m = 0;
      for (int a = 0; a < 3; a++) for (int k = 0; k < 8; k++) if (!(k >> a & 1) && (v[k] < 0) != (v[k | 1 << a] < 0)) {
        float t = v[k] / (v[k] - v[k | 1 << a]);
        for (int c = 0; c < 3; c++) q[c] += c == a ? t : (k >> c & 1);
        m++;
      }
      id[i] = corners; place[3 * corners] = x + q[0] / m; place[3 * corners + 1] = y + q[1] / m; place[3 * corners + 2] = z + q[2] / m;
    }
    corners++;
  }
  for (int z = 1; z < n[2] - 1; z++) for (int y = 1; y < n[1] - 1; y++) for (int x = 1; x < n[0] - 1; x++) {
    long i = z * sz + y * sy + x; int in = d[i] < 0;
    for (int a = 0; a < 3; a++) if (in != (d[i + s[a]] < 0)) {
      if (quad) {
        long u = s[(a + 1) % 3], v = s[(a + 2) % 3]; int *q = quad + 4 * faces;
        q[0] = id[i]; q[1] = id[i - u]; q[2] = id[i - u - v]; q[3] = id[i - v];
        if (!in) { int w = q[1]; q[1] = q[3]; q[3] = w; }
      }
      faces++;
    }
  }
  count[0] = corners; count[1] = faces; free(id);
}

/* A picture of what one looks through. p: corners in the picture (x, y in pixels, z the distance along the line of sight times
   its own stretch, w = 1 / depth), a: numbers per corner, `many` of them. For every pixel each triangle adds
   out[0] += way in or out (z, with a sign), out[1 + i] += a[i], all after looking them up in the right perspective. */
void added(int tris, const int *index, const float *p, const float *a, int many, int wide, int tall, float *out) {
  for (int t = 0; t < tris; t++) {
    const float *A = p + 4 * index[3 * t], *B = p + 4 * index[3 * t + 1], *C = p + 4 * index[3 * t + 2];
    float area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (area == 0) continue;
    int x0 = fmaxf(0, ceilf(fminf(A[0], fminf(B[0], C[0])) - .5f)), x1 = fminf(wide - 1, floorf(fmaxf(A[0], fmaxf(B[0], C[0])) - .5f));
    int y0 = fmaxf(0, ceilf(fminf(A[1], fminf(B[1], C[1])) - .5f)), y1 = fminf(tall - 1, floorf(fmaxf(A[1], fmaxf(B[1], C[1])) - .5f));
    for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
      double X = x + .5, Y = y + .5;
      double u = ((B[0] - X) * (C[1] - Y) - (B[1] - Y) * (C[0] - X)) / area, v = ((C[0] - X) * (A[1] - Y) - (C[1] - Y) * (A[0] - X)) / area, w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue;
      double k = 1 / (u * A[3] + v * B[3] + w * C[3]); u *= A[3] * k; v *= B[3] * k; w *= C[3] * k; // back to where it is on the triangle
      float *o = out + ((long)y * wide + x) * (1 + many), s = area > 0 ? 1 : -1;
      o[0] += s * k;
      const float *e = a + many * index[3 * t], *f = a + many * index[3 * t + 1], *g = a + many * index[3 * t + 2];
      for (int i = 0; i < many; i++) o[1 + i] += u * e[i] + v * f[i] + w * g[i];
    }
  }
}

/* Fewer triangles: again and again the edge goes whose loss is seen least, and its two corners become one at the best place.
   `worth`: how much a spot off its place counts on each triangle. Ends when the next edge would cost more than `limit`, or with
   `goal` triangles. v and f are changed; gives back how many triangles are left, packed at the front of f. */
typedef struct { double a[10], w; } Q;                              // squared distance from many planes, and their weight
typedef struct { double cost; int a, b, ta, tb; } Edge;
static double off(const Q *q, const double *p) {
  const double *a = q->a, x = p[0], y = p[1], z = p[2];
  return a[0] * x * x + 2 * a[1] * x * y + 2 * a[2] * x * z + 2 * a[3] * x + a[4] * y * y + 2 * a[5] * y * z + 2 * a[6] * y + a[7] * z * z + 2 * a[8] * z + a[9];
}
static void best(const Q *q, const double *a, const double *b, double *p) {
  const double *m = q->a; double len = 0; for (int k = 0; k < 3; k++) { p[k] = (a[k] + b[k]) / 2; len += (a[k] - b[k]) * (a[k] - b[k]); }
  // A little pull to the middle of the edge, or flat spots would have no best place.
  double s = (m[0] + m[4] + m[7]) * 2e-3 + 1e-12, A = m[0] + s, B = m[1], C = m[2], D = m[4] + s, E = m[5], F = m[7] + s;
  double r[3] = {s * p[0] - m[3], s * p[1] - m[6], s * p[2] - m[8]}, c0 = D * F - E * E, c1 = C * E - B * F, c2 = B * E - C * D, det = A * c0 + B * c1 + C * c2;
  if (fabs(det) < 1e-18) return;
  double n[3] = {(c0 * r[0] + c1 * r[1] + c2 * r[2]) / det, (c1 * r[0] + (A * F - C * C) * r[1] + (B * C - A * E) * r[2]) / det, (c2 * r[0] + (B * C - A * E) * r[1] + (A * D - B * B) * r[2]) / det}, d = 0;
  for (int k = 0; k < 3; k++) d += (n[k] - p[k]) * (n[k] - p[k]);
  if (d < len * 4) memcpy(p, n, sizeof n);
}
typedef struct { Edge *e; long n, room; } Heap;
static void push(Heap *h, Edge x) {
  if (h->n == h->room) h->e = realloc(h->e, (h->room = h->room * 2 + 1024) * sizeof(Edge));
  long i = h->n++; while (i && h->e[(i - 1) / 2].cost > x.cost) h->e[i] = h->e[(i - 1) / 2], i = (i - 1) / 2; h->e[i] = x;
}
static Edge pop(Heap *h) {
  Edge top = h->e[0], x = h->e[--h->n]; long i = 0;
  for (;;) { long c = 2 * i + 1; if (c >= h->n) break; if (c + 1 < h->n && h->e[c + 1].cost < h->e[c].cost) c++; if (h->e[c].cost >= x.cost) break; h->e[i] = h->e[c]; i = c; }
  h->e[i] = x; return top;
}
int fewer(int nv, double *v, int nf, int *f, const double *worth, double limit, int goal) {
  Q *q = calloc(nv, sizeof(Q)); int *time = calloc(nv, sizeof(int)), *first = malloc(nv * sizeof(int)), *next = malloc(3L * nf * sizeof(int)), *mark = calloc(nv, sizeof(int)), stamp = 0, left = nf; char *gone = calloc(nf, 1);
  for (int i = 0; i < nv; i++) first[i] = -1;
  for (int t = 0; t < nf; t++) {
    double *a = v + 3L * f[3 * t], *b = v + 3L * f[3 * t + 1], *c = v + 3L * f[3 * t + 2], n[4], u[3], w[3];
    for (int k = 0; k < 3; k++) u[k] = b[k] - a[k], w[k] = c[k] - a[k];
    n[0] = u[1] * w[2] - u[2] * w[1]; n[1] = u[2] * w[0] - u[0] * w[2]; n[2] = u[0] * w[1] - u[1] * w[0]; double area = sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) + 1e-30;
    for (int k = 0; k < 3; k++) n[k] /= area;
    n[3] = -(n[0] * a[0] + n[1] * a[1] + n[2] * a[2]); double g = area / 6 * worth[t];
    for (int e = 0; e < 3; e++) { Q *o = q + f[3 * t + e]; int m = 0; for (int i = 0; i < 4; i++) for (int j = i; j < 4; j++) o->a[m++] += g * n[i] * n[j]; o->w += area / 6; next[3 * t + e] = first[f[3 * t + e]]; first[f[3 * t + e]] = 3 * t + e; }
  }
  Heap h = {0, 0, 0};
#define OFFER(A, B) do { int a_ = (A), b_ = (B); Q s; for (int i = 0; i < 10; i++) s.a[i] = q[a_].a[i] + q[b_].a[i]; s.w = q[a_].w + q[b_].w; double p_[3]; best(&s, v + 3L * a_, v + 3L * b_, p_); \
    double c_ = fmax(0, off(&s, p_)) / sqrt(s.w), l_ = 0; for (int k = 0; k < 3; k++) { double d_ = v[3L * a_ + k] - v[3L * b_ + k]; l_ += d_ * d_; } push(&h, (Edge){c_ + l_ * 1e-9, a_, b_, time[a_], time[b_]}); } while (0)
  for (int t = 0; t < nf; t++) for (int e = 0; e < 3; e++) { int a = f[3 * t + e], b = f[3 * t + (e + 1) % 3]; if (a < b) OFFER(a, b); }
  while (left > goal && h.n) {
    Edge x = pop(&h); if (x.cost > limit) break;
    if (time[x.a] != x.ta || time[x.b] != x.tb) continue;
    Q s; for (int i = 0; i < 10; i++) s.a[i] = q[x.a].a[i] + q[x.b].a[i];
    s.w = q[x.a].w + q[x.b].w; double p[3]; best(&s, v + 3L * x.a, v + 3L * x.b, p);
    // Only two corners may be neighbors of both, or the net would grow into itself. And no triangle may turn over.
    int shared = 0, ok = 1; stamp += 2;
    for (int c = first[x.a]; c >= 0; c = next[c]) if (!gone[c / 3]) for (int e = 0; e < 3; e++) mark[f[c / 3 * 3 + e]] = stamp;
    for (int c = first[x.b]; c >= 0; c = next[c]) if (!gone[c / 3]) for (int e = 0; e < 3; e++) { int o = f[c / 3 * 3 + e]; if (o != x.a && o != x.b && mark[o] == stamp) mark[o] = stamp + 1, shared++; }
    if (shared != 2) ok = 0;
    for (int side = 0; side < 2 && ok; side++) { int me = side ? x.b : x.a, other = side ? x.a : x.b;
      for (int c = first[me]; c >= 0 && ok; c = next[c]) { int t = c / 3; if (gone[t]) continue; int j = f[3 * t + (c + 1) % 3], k = f[3 * t + (c + 2) % 3]; if (c % 3 == 1) j = f[3 * t + 2], k = f[3 * t]; if (c % 3 == 2) j = f[3 * t], k = f[3 * t + 1]; if (c % 3 == 0) j = f[3 * t + 1], k = f[3 * t + 2];
        if (j == other || k == other) continue;
        double *a = v + 3L * me, *b = v + 3L * j, *d = v + 3L * k, e1[3], e2[3], g1[3], g2[3], n1[3], n2[3];
        for (int i = 0; i < 3; i++) e1[i] = b[i] - a[i], e2[i] = d[i] - a[i], g1[i] = b[i] - p[i], g2[i] = d[i] - p[i];
        for (int i = 0; i < 3; i++) { int u = (i + 1) % 3, w = (i + 2) % 3; n1[i] = e1[u] * e2[w] - e1[w] * e2[u]; n2[i] = g1[u] * g2[w] - g1[w] * g2[u]; }
        double dd = 0, l1 = 0, l2 = 0, m1 = 0, m2 = 0, m3 = 0; for (int i = 0; i < 3; i++) dd += n1[i] * n2[i], l1 += n1[i] * n1[i], l2 += n2[i] * n2[i], m1 += g1[i] * g1[i], m2 += g2[i] * g2[i], m3 += (g1[i] - g2[i]) * (g1[i] - g2[i]);
        if (dd < .35 * sqrt(l1 * l2) || sqrt(l2) < .02 * (m1 + m2 + m3)) ok = 0; } }
    if (!ok) continue;
    memcpy(v + 3L * x.a, p, sizeof p); q[x.a] = s; time[x.a]++; time[x.b] = -1;
    int tail = first[x.a]; while (next[tail] >= 0) tail = next[tail];
    next[tail] = first[x.b];
    for (int c = first[x.b]; c >= 0; c = next[c]) { f[c] = x.a; }
    for (int c = first[x.a]; c >= 0; c = next[c]) { int t = c / 3, *g = f + 3 * t; if (!gone[t] && (g[0] == g[1] || g[1] == g[2] || g[2] == g[0])) gone[t] = 1, left--; }
    for (int *c = &first[x.a]; *c >= 0;) if (gone[*c / 3]) *c = next[*c]; else c = &next[*c];
    stamp += 2; mark[x.a] = stamp;
    for (int c = first[x.a]; c >= 0; c = next[c]) for (int e = 0; e < 3; e++) { int o = f[c / 3 * 3 + e]; if (mark[o] != stamp) { mark[o] = stamp; OFFER(x.a, o); } }
  }
  int n = 0; for (int t = 0; t < nf; t++) if (!gone[t]) { memmove(f + 3 * n, f + 3 * t, 3 * sizeof(int)); n++; }
  free(q); free(time); free(first); free(next); free(mark); free(gone); free(h.e); return n;
}
