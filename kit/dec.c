#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct { double a[10]; } Q;
typedef struct { double c; int u, v, s; } H;
typedef struct { int *p, n, cap; } L;
static double *V; static int *F, *M; static char *dead, *vd, *cls; static Q *q; static L *vf; static int *ver;
static void push(L *l, int x) { if (l->n == l->cap) { l->cap = l->cap ? l->cap * 2 : 8; l->p = realloc(l->p, l->cap * sizeof(int)); } l->p[l->n++] = x; }
static void nrm(const double *a, const double *b, const double *c, double *n) { double x = b[0]-a[0], y = b[1]-a[1], z = b[2]-a[2], X = c[0]-a[0], Y = c[1]-a[1], Z = c[2]-a[2]; n[0] = y*Z-z*Y; n[1] = z*X-x*Z; n[2] = x*Y-y*X; }
static void addp(Q *k, double a, double b, double c, double d, double w) { double t[10] = {a*a,a*b,a*c,a*d,b*b,b*c,b*d,c*c,c*d,d*d}; for (int i = 0; i < 10; i++) k->a[i] += w * t[i]; }
static double ev(const Q *A, const Q *B, const double *p) { double k[10]; for (int i = 0; i < 10; i++) k[i] = A->a[i] + B->a[i]; double x = p[0], y = p[1], z = p[2]; return k[0]*x*x+2*k[1]*x*y+2*k[2]*x*z+2*k[3]*x+k[4]*y*y+2*k[5]*y*z+2*k[6]*y+k[7]*z*z+2*k[8]*z+k[9]; }
static H *h; static int hn, hc;
static void hp(H e) { if (hn == hc) { hc = hc ? hc * 2 : 1024; h = realloc(h, hc * sizeof(H)); } int i = hn++; while (i && h[(i-1)/2].c > e.c) { h[i] = h[(i-1)/2]; i = (i-1)/2; } h[i] = e; }
static H hq(void) { H r = h[0], e = h[--hn]; int i = 0; for (;;) { int c = 2*i+1; if (c >= hn) break; if (c+1 < hn && h[c+1].c < h[c].c) c++; if (h[c].c >= e.c) break; h[i] = h[c]; i = c; } h[i] = e; return r; }
/* faces on edge u-v; *seam = border or change of material */
static int efaces(int u, int v, int *seam) { int n = 0, m = -1, d = 0; for (int i = 0; i < vf[u].n; i++) { int f = vf[u].p[i]; if (dead[f]) continue; int *t = F + 3*f; if (t[0]==v||t[1]==v||t[2]==v) { n++; if (m >= 0 && M[f] != m) d = 1; m = M[f]; } } *seam = d || n != 2; return n; }
static int place(int u, int v, double *p, double *cost) {
    int s, n = efaces(u, v, &s); if (!n || n > 2) return 0; int a = cls[u], b = cls[v]; double *P = V+3*u, *R = V+3*v; if (a == 2 && b == 2) return 0; if (a && b && !s) return 0;
    double c[3][3]; int k = 0; if (a >= b) memcpy(c[k++], P, 24); if (b >= a) memcpy(c[k++], R, 24); if (a == b) { for (int i = 0; i < 3; i++) c[k][i] = (P[i]+R[i])/2; k++; }
    double best = 1e30; for (int i = 0; i < k; i++) { double e = ev(q+u, q+v, c[i]); if (e < best) { best = e; memcpy(p, c[i], 24); } }
    double l = 0; for (int i = 0; i < 3; i++) l += (P[i]-R[i])*(P[i]-R[i]); *cost = fmax(0, best) + 1e-9 * l; return 1; }
static void edge(int u, int v) { double p[3], c; if (place(u, v, p, &c)) { H e = {c, u, v, ver[u] + ver[v]}; hp(e); } }
static int flips(int u, int v, const double *p) { for (int i = 0; i < vf[u].n; i++) { int f = vf[u].p[i]; if (dead[f]) continue; int *t = F+3*f; if (t[0]==v||t[1]==v||t[2]==v) continue; const double *a[3]; double n0[3], n1[3]; for (int j = 0; j < 3; j++) a[j] = V+3*t[j]; nrm(a[0],a[1],a[2],n0); for (int j = 0; j < 3; j++) if (t[j]==u) a[j] = p; nrm(a[0],a[1],a[2],n1);
        double d = n0[0]*n1[0]+n0[1]*n1[1]+n0[2]*n1[2], l0 = sqrt(n0[0]*n0[0]+n0[1]*n0[1]+n0[2]*n0[2]), l1 = sqrt(n1[0]*n1[0]+n1[1]*n1[1]+n1[2]*n1[2]); if (l1 < 1e-10 || d < .55*l0*l1) return 1;
        double m = 0; for (int j = 0; j < 3; j++) { const double *x = a[j], *y = a[(j+1)%3]; double e = (x[0]-y[0])*(x[0]-y[0])+(x[1]-y[1])*(x[1]-y[1])+(x[2]-y[2])*(x[2]-y[2]); if (e > m) m = e; } if (l1 < .02*m) { double m0 = 0; for (int j = 0; j < 3; j++) { double *x = V+3*t[j], *y = V+3*t[(j+1)%3]; double e = (x[0]-y[0])*(x[0]-y[0])+(x[1]-y[1])*(x[1]-y[1])+(x[2]-y[2])*(x[2]-y[2]); if (e > m0) m0 = e; } if (l0 > .02*m0) return 1; } } return 0; }
static int nb(int u, int *o) { int n = 0; for (int i = 0; i < vf[u].n; i++) { int f = vf[u].p[i]; if (dead[f]) continue; for (int j = 0; j < 3; j++) { int w = F[3*f+j]; if (w == u) continue; int k = 0; while (k < n && o[k] != w) k++; if (k == n && n < 4096) o[n++] = w; } } return n; }
int decimate(double *V_, int nv, int *F_, int *M_, int nf, int target, double maxcost, double wseam, double lockcos) {
    V = V_; F = F_; M = M_; dead = calloc(nf, 1); vd = calloc(nv, 1); cls = calloc(nv, 1); q = calloc(nv, sizeof(Q)); vf = calloc(nv, sizeof(L)); ver = calloc(nv, sizeof(int)); h = 0; hn = hc = 0; int live = 0;
    for (int f = 0; f < nf; f++) { int *t = F+3*f; if (t[0]==t[1]||t[1]==t[2]||t[0]==t[2]) { dead[f] = 1; continue; } live++; for (int j = 0; j < 3; j++) push(vf+t[j], f); double n[3]; nrm(V+3*t[0],V+3*t[1],V+3*t[2],n); double l = sqrt(n[0]*n[0]+n[1]*n[1]+n[2]*n[2]); if (l < 1e-14) continue; for (int i = 0; i < 3; i++) n[i] /= l; double d = -(n[0]*V[3*t[0]]+n[1]*V[3*t[0]+1]+n[2]*V[3*t[0]+2]); for (int j = 0; j < 3; j++) addp(q+t[j], n[0],n[1],n[2],d, l/6 + 1e-7); }
    double *sd = calloc(nv*6, 8); int *sc = calloc(nv, sizeof(int));
    for (int f = 0; f < nf; f++) if (!dead[f]) { int *t = F+3*f; double n[3]; nrm(V+3*t[0],V+3*t[1],V+3*t[2],n); double l = sqrt(n[0]*n[0]+n[1]*n[1]+n[2]*n[2]); if (l > 1e-14) for (int i = 0; i < 3; i++) n[i] /= l; for (int j = 0; j < 3; j++) { int u = t[j], v = t[(j+1)%3], s; int k = efaces(u, v, &s); if (!s) continue; double e[3], g = 0; for (int i = 0; i < 3; i++) { e[i] = V[3*v+i]-V[3*u+i]; g += e[i]*e[i]; } g = sqrt(g); if (g < 1e-12) continue; double m[3] = {(e[1]*n[2]-e[2]*n[1])/g,(e[2]*n[0]-e[0]*n[2])/g,(e[0]*n[1]-e[1]*n[0])/g}, d = -(m[0]*V[3*u]+m[1]*V[3*u+1]+m[2]*V[3*u+2]); addp(q+u, m[0],m[1],m[2],d, wseam*g*.01); addp(q+v, m[0],m[1],m[2],d, wseam*g*.01);
            if (k == 1 || u < v) { if (sc[u] < 2) for (int i = 0; i < 3; i++) sd[6*u+3*sc[u]+i] = e[i]/g; sc[u]++; if (sc[v] < 2) for (int i = 0; i < 3; i++) sd[6*v+3*sc[v]+i] = -e[i]/g; sc[v]++; } } }
    for (int v = 0; v < nv; v++) if (sc[v]) { cls[v] = 1; if (sc[v] != 2) cls[v] = 2; else { double *s = sd+6*v; if (-(s[0]*s[3]+s[1]*s[4]+s[2]*s[5]) < lockcos) cls[v] = 2; } }
    free(sd); free(sc);
    for (int f = 0; f < nf; f++) if (!dead[f]) for (int j = 0; j < 3; j++) { int u = F[3*f+j], v = F[3*f+(j+1)%3], s; if (u < v || efaces(u, v, &s) == 1) edge(u, v); }
    static int A[4096], B[4096];
    while (live > target && hn) { H e = hq(); int u = e.u, v = e.v; if (vd[u] || vd[v] || ver[u]+ver[v] != e.s) continue; if (e.c > maxcost) break; double p[3], c; if (!place(u, v, p, &c)) continue; int s, k = efaces(u, v, &s), na = nb(u, A), nb_ = nb(v, B), cm = 0; for (int i = 0; i < na; i++) for (int j = 0; j < nb_; j++) if (A[i] == B[j]) cm++; if (cm != k || flips(u, v, p) || flips(v, u, p)) continue;
        memcpy(V+3*u, p, 24); for (int i = 0; i < 10; i++) q[u].a[i] += q[v].a[i]; if (cls[v] > cls[u]) cls[u] = cls[v]; vd[v] = 1; for (int i = 0; i < vf[v].n; i++) { int f = vf[v].p[i]; if (dead[f]) continue; int *t = F+3*f; if (t[0]==u||t[1]==u||t[2]==u) { dead[f] = 1; live--; continue; } for (int j = 0; j < 3; j++) if (t[j]==v) t[j] = u; push(vf+u, f); }
        int w = 0; for (int i = 0; i < vf[u].n; i++) if (!dead[vf[u].p[i]]) vf[u].p[w++] = vf[u].p[i]; vf[u].n = w; ver[u]++; na = nb(u, A); for (int i = 0; i < na; i++) edge(u, A[i]); }
    int o = 0; for (int f = 0; f < nf; f++) if (!dead[f]) { memmove(F+3*o, F+3*f, 12); M[o] = M[f]; o++; }
    for (int v = 0; v < nv; v++) free(vf[v].p); free(vf); free(q); free(dead); free(vd); free(cls); free(ver); free(h); return o; }
