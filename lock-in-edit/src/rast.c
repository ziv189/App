// Small CPU renderer: z-buffer raster + shadow-mapped point lights + procedural marble + glowing cracks.
// gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC -o rast.so rast.c -lm
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <omp.h>
#define CL(x,a,b) ((x)<(a)?(a):((x)>(b)?(b):(x)))
typedef struct { float pos[3], dir[3], col[3]; float radius2, cospow, bias, noff; float M[16]; const float *map; int size, inst, kind, pcf; } Light; // kind 0 point,1 directional
typedef struct { float base[3]; float vein, veinscale, bump, bumpscale, rough, spec, wrap, aoPow, ambient[3];
  float crackW, crackT, crackSoft, heat, crackCol[3], goldMix; float innerHeat; float rimPow, rimAmt, rimCol[3]; float dirt; float emit[3]; float tex; } Mat;
typedef struct { const float*data; int w,h; float c[3], R, right[3], up[3], gain; } Tex;

static inline float edge(float ax,float ay,float bx,float by,float px,float py){return (bx-ax)*(py-ay)-(by-ay)*(px-ax);}

// M: row-major 4x4 to clip. ortho: key=-z, persp: key=1/w.  K (key, larger = nearer) must be pre-filled with -1e30
void raster(const float*V,int nV,const int*F,int nF,const float*M,int ortho,int W,int H,float*K,int*T,float*B,int threads,float nearw){
  float*S=(float*)malloc(sizeof(float)*3*(size_t)nV);
  #pragma omp parallel for num_threads(threads) schedule(static)
  for(int i=0;i<nV;i++){const float*p=V+3*(size_t)i;
    float x=M[0]*p[0]+M[1]*p[1]+M[2]*p[2]+M[3],y=M[4]*p[0]+M[5]*p[1]+M[6]*p[2]+M[7],z=M[8]*p[0]+M[9]*p[1]+M[10]*p[2]+M[11],w=M[12]*p[0]+M[13]*p[1]+M[14]*p[2]+M[15];
    float*s=S+3*(size_t)i; if(ortho){s[0]=(x*.5f+.5f)*W;s[1]=(.5f-y*.5f)*H;s[2]=-z;} else if(w<nearw){s[2]=-1e30f;s[0]=s[1]=0;} else {float iw=1.f/w;s[0]=(x*iw*.5f+.5f)*W;s[1]=(.5f-y*iw*.5f)*H;s[2]=iw;}}
  int bands=threads<=1?1:threads*6;
  #pragma omp parallel for num_threads(threads) schedule(dynamic,1)
  for(int b=0;b<bands;b++){int Y0=(int)((int64_t)H*b/bands),Y1=(int)((int64_t)H*(b+1)/bands)-1;
    for(int t=0;t<nF;t++){const int*f=F+3*(size_t)t;const float*a=S+3*(size_t)f[0],*q=S+3*(size_t)f[1],*c=S+3*(size_t)f[2];
      float mny=fminf(a[1],fminf(q[1],c[1])),mxy=fmaxf(a[1],fmaxf(q[1],c[1])); if(mxy<Y0||mny>Y1+1) continue;
      if(!ortho&&(a[2]<0||q[2]<0||c[2]<0)) continue;
      float mnx=fminf(a[0],fminf(q[0],c[0])),mxx=fmaxf(a[0],fmaxf(q[0],c[0])); if(mxx<0||mnx>W) continue;
      int x0=(int)ceilf(mnx-.5f),x1=(int)floorf(mxx-.5f),y0=(int)ceilf(mny-.5f),y1=(int)floorf(mxy-.5f);
      if(x0<0)x0=0; if(x1>=W)x1=W-1; if(y0<Y0)y0=Y0; if(y1>Y1)y1=Y1; if(x0>x1||y0>y1) continue;
      float ar=edge(a[0],a[1],q[0],q[1],c[0],c[1]); if(fabsf(ar)<1e-9f) continue; float ia=1.f/ar;
      for(int y=y0;y<=y1;y++){float py=y+.5f; float*kr=K+(size_t)y*W;
        for(int x=x0;x<=x1;x++){float px=x+.5f; float w0=edge(q[0],q[1],c[0],c[1],px,py)*ia,w1=edge(c[0],c[1],a[0],a[1],px,py)*ia,w2=1-w0-w1;
          if(w0<-1e-5f||w1<-1e-5f||w2<-1e-5f) continue; float k=w0*a[2]+w1*q[2]+w2*c[2];
          if(k>kr[x]){kr[x]=k; if(T){size_t i=(size_t)y*W+x;T[i]=t; if(ortho){B[2*i]=w0;B[2*i+1]=w1;}else{B[2*i]=w0*a[2]/k;B[2*i+1]=w1*q[2]/k;}}}}}}}
  free(S);}

static inline uint32_t hs(int x,int y,int z){uint32_t h=(uint32_t)x*374761393u+(uint32_t)y*668265263u+(uint32_t)z*2147483647u;h=(h^(h>>13))*1274126177u;return h^(h>>16);}
static inline float rnd(int x,int y,int z){return (hs(x,y,z)&0xffffff)*(1.f/16777215.f);}
static float vn(float x,float y,float z){float fx=floorf(x),fy=floorf(y),fz=floorf(z);int i=(int)fx,j=(int)fy,k=(int)fz;x-=fx;y-=fy;z-=fz;
  x=x*x*x*(x*(x*6-15)+10);y=y*y*y*(y*(y*6-15)+10);z=z*z*z*(z*(z*6-15)+10);
  float a=rnd(i,j,k),b=rnd(i+1,j,k),c=rnd(i,j+1,k),d=rnd(i+1,j+1,k),e=rnd(i,j,k+1),f=rnd(i+1,j,k+1),g=rnd(i,j+1,k+1),h=rnd(i+1,j+1,k+1);
  float p=a+(b-a)*x,q=c+(d-c)*x,r=e+(f-e)*x,s=g+(h-g)*x; p+=(q-p)*y; r+=(s-r)*y; return p+(r-p)*z;}
static float fbm(float x,float y,float z,int o){float s=0,a=.5f;for(int i=0;i<o;i++){s+=a*vn(x,y,z);x=x*2.03f+17.1f;y=y*2.03f+3.7f;z=z*2.03f+9.2f;a*=.5f;}return s;}
void fbm_points(const float*P,int n,float sc,int oct,float*out,int threads){
  #pragma omp parallel for num_threads(threads)
  for(int i=0;i<n;i++) out[i]=fbm(P[3*(size_t)i]*sc,P[3*(size_t)i+1]*sc,P[3*(size_t)i+2]*sc,oct);}

static float shadow(const Light*l,const float*p){const float*M=l->M;
  float x=M[0]*p[0]+M[1]*p[1]+M[2]*p[2]+M[3],y=M[4]*p[0]+M[5]*p[1]+M[6]*p[2]+M[7],key;
  if(l->kind==1){float z=M[8]*p[0]+M[9]*p[1]+M[10]*p[2]+M[11];key=-z+l->bias;}
  else{float w=M[12]*p[0]+M[13]*p[1]+M[14]*p[2]+M[15]; if(w<=1e-4f) return 0; float iw=1.f/w; x*=iw;y*=iw;key=1.f/(w-l->bias*w);}
  int S=l->size; float u=(x*.5f+.5f)*S-.5f,v=(.5f-y*.5f)*S-.5f; if(u<1||v<1||u>S-2||v>S-2) return l->kind==1?1.f:0.f;
  int r=l->pcf,iu=(int)floorf(u),iv=(int)floorf(v); float s=0,n=0,fu=u-iu,fv=v-iv;
  for(int j=-r;j<=r+1;j++)for(int i=-r;i<=r+1;i++){int a=CL(iu+i,0,S-1),b=CL(iv+j,0,S-1);
    float wx=(i==-r)?1-fu:(i==r+1?fu:1),wy=(j==-r)?1-fv:(j==r+1?fv:1),w=wx*wy; n+=w; if(l->map[(size_t)b*S+a]<=key) s+=w;}
  return s/n;}

// per-vertex attributes A (nA=6): ao, crackEdge, crackTime, inner(0/1), matId, spare
void shade(int W,int H,const float*K,const int*T,const float*B,const float*V,const float*N,const float*O,const float*A,int nA,const int*F,const int*Inst,
           const float*eye,const Light*L,int nL,const Mat*mats,float*out,int threads,const int*Ls,int nG,const Tex*tx){
  // Ls: per-instance [start,count] pairs; lights 0..nG-1 are global
  #pragma omp parallel for num_threads(threads) schedule(dynamic,8)
  for(int y=0;y<H;y++)for(int x=0;x<W;x++){size_t i=(size_t)y*W+x;float*o=out+3*i;int t=T[i]; if(t<0){continue;}
    const int*f=F+3*(size_t)t;float b0=B[2*i],b1=B[2*i+1],b2=1-b0-b1;float p[3],n[3],q[3],a[8];
    for(int c=0;c<3;c++){p[c]=b0*V[3*(size_t)f[0]+c]+b1*V[3*(size_t)f[1]+c]+b2*V[3*(size_t)f[2]+c];n[c]=b0*N[3*(size_t)f[0]+c]+b1*N[3*(size_t)f[1]+c]+b2*N[3*(size_t)f[2]+c];q[c]=b0*O[3*(size_t)f[0]+c]+b1*O[3*(size_t)f[1]+c]+b2*O[3*(size_t)f[2]+c];}
    for(int c=0;c<nA;c++)a[c]=b0*A[(size_t)f[0]*nA+c]+b1*A[(size_t)f[1]*nA+c]+b2*A[(size_t)f[2]*nA+c];
    const Mat*m=mats+(int)(A[(size_t)f[0]*nA+4]+.5f); int inst=Inst?Inst[t]:0;
    if(m->tex>.5f&&tx){float d[3]={p[0]-tx->c[0],p[1]-tx->c[1],p[2]-tx->c[2]};float u=(d[0]*tx->right[0]+d[1]*tx->right[1]+d[2]*tx->right[2])/tx->R,w=(d[0]*tx->up[0]+d[1]*tx->up[1]+d[2]*tx->up[2])/tx->R;
      float fx=CL((u*.5f+.5f)*(tx->w-1),0,tx->w-1.01f),fy=CL((.5f-w*.5f)*(tx->h-1),0,tx->h-1.01f);int ix=(int)fx,iy=(int)fy;fx-=ix;fy-=iy;const float*q00=tx->data+3*((size_t)iy*tx->w+ix),*q01=q00+3,*q10=q00+3*tx->w,*q11=q10+3;
      for(int c=0;c<3;c++)o[c]=tx->gain*((q00[c]*(1-fx)+q01[c]*fx)*(1-fy)+(q10[c]*(1-fx)+q11[c]*fx)*fy);continue;}
    if(m->emit[0]+m->emit[1]+m->emit[2]>0){for(int c=0;c<3;c++)o[c]=m->emit[c];continue;}
    float ln=1.f/sqrtf(n[0]*n[0]+n[1]*n[1]+n[2]*n[2]+1e-12f);for(int c=0;c<3;c++)n[c]*=ln;
    float v[3]={eye[0]-p[0],eye[1]-p[1],eye[2]-p[2]};float vl=1.f/sqrtf(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]);for(int c=0;c<3;c++)v[c]*=vl;
    float nv=n[0]*v[0]+n[1]*v[1]+n[2]*v[2]; if(nv<-.15f&&a[3]<.5f){for(int c=0;c<3;c++)n[c]=-n[c];nv=-nv;} if(a[3]>.5f&&nv<0){for(int c=0;c<3;c++)n[c]=-n[c];nv=-nv;}
    // marble: warped veins + fine grain + bump
    float ve=a[5];
    float bs=m->bumpscale,gr=fbm(q[0]*bs,q[1]*bs,q[2]*bs,2); float alb=(1-m->vein*(1-ve))*(.86f+.34f*gr);
    if(m->bump>0){float e=.6f/bs,g0=gr,gx=fbm((q[0]+e)*bs,q[1]*bs,q[2]*bs,2)-g0,gy=fbm(q[0]*bs,(q[1]+e)*bs,q[2]*bs,2)-g0,gz=fbm(q[0]*bs,q[1]*bs,(q[2]+e)*bs,2)-g0;
      float d=gx*n[0]+gy*n[1]+gz*n[2];n[0]-=m->bump*(gx-d*n[0]);n[1]-=m->bump*(gy-d*n[1]);n[2]-=m->bump*(gz-d*n[2]);ln=1.f/sqrtf(n[0]*n[0]+n[1]*n[1]+n[2]*n[2]);for(int c=0;c<3;c++)n[c]*=ln;}
    nv=n[0]*v[0]+n[1]*v[1]+n[2]*v[2]; nv=CL(nv,.02f,1);
    float ao=powf(CL(a[0],0,1),m->aoPow); alb*=1-m->dirt*(1-CL(a[0]*1.25f,0,1));
    float al2=m->rough*m->rough;al2*=al2; float D[3]={0,0,0},Sp[3]={0,0,0};
    // gold seam mask (kintsugi)
    float cw=m->crackW,cm=0; if(cw>0){float jag=.55f+.9f*vn(q[0]*70,q[1]*70,q[2]*70);float act=CL((m->crackT-a[2])/m->crackSoft,0,1);float w=cw*jag*act; cm=w>1e-6f?CL(1.15f-a[1]/w,0,1):0; cm=cm*cm*(3-2*cm);
      if(nA>6){float h=cw*.20*jag*CL((m->crackT-a[2]-.10)/m->crackSoft,0,1); float hm=h>1e-6f?CL(1.1f-a[6]/h,0,1):0; hm*=.34f*CL(1.6f-a[1]/(cw*9),0.15f,1); if(hm>cm)cm=hm;}}
    float gold=cm*m->goldMix; float sp=m->spec+(.9f-m->spec)*gold, a2=al2*(1-gold)+.012f*gold;
    int kA=nG,kB=nL; if(Ls){if(inst>=0){kA=Ls[2*inst];kB=kA+Ls[2*inst+1];}else kB=kA;}
    for(int kk=0;kk<nG+(kB-kA);kk++){const Light*l=L+(kk<nG?kk:kA+kk-nG); float d[3],at;
      if(l->kind==1){for(int c=0;c<3;c++)d[c]=-l->dir[c];at=1;}
      else{for(int c=0;c<3;c++)d[c]=l->pos[c]-p[c];float d2=d[0]*d[0]+d[1]*d[1]+d[2]*d[2],id=1.f/sqrtf(d2);for(int c=0;c<3;c++)d[c]*=id;at=1.f/(d2+l->radius2);
        if(l->cospow>0){float ce=-(d[0]*l->dir[0]+d[1]*l->dir[1]+d[2]*l->dir[2]); if(ce<=0) continue; at*=powf(ce,l->cospow);}}
      float nl=n[0]*d[0]+n[1]*d[1]+n[2]*d[2],df=(nl+m->wrap)/(1+m->wrap); if(df<=0) continue;
      float s=1; if(l->map){float pp[3]={p[0]+n[0]*l->noff,p[1]+n[1]*l->noff,p[2]+n[2]*l->noff};s=shadow(l,pp); if(s<=0) continue;}
      float e=at*s*df; for(int c=0;c<3;c++)D[c]+=l->col[c]*e;
      if(nl>0){float h[3]={d[0]+v[0],d[1]+v[1],d[2]+v[2]};float hl=1.f/sqrtf(h[0]*h[0]+h[1]*h[1]+h[2]*h[2]);float nh=(n[0]*h[0]+n[1]*h[1]+n[2]*h[2])*hl,vh=(v[0]*h[0]+v[1]*h[1]+v[2]*h[2])*hl;
        float dd=nh*nh*(a2-1)+1;float G=a2/(3.14159f*dd*dd+1e-7f);float k2=.5f*sqrtf(a2)+.02f;float vis=1.f/((nl*(1-k2)+k2)*(nv*(1-k2)+k2)*4+1e-4f);float fr=1-CL(vh,0,1);fr=sp+(1-sp)*fr*fr*fr*fr*fr*(1-m->rough);
        float sv=G*vis*fr*nl*at*s; sv=CL(sv,0,40); for(int c=0;c<3;c++)Sp[c]+=l->col[c]*sv;}}
    float rim=powf(1-nv,m->rimPow)*m->rimAmt*ao; float goldc[3]={1.0f,.62f,.22f};
    for(int c=0;c<3;c++){float bc=m->base[c]*alb;bc=bc*(1-gold)+goldc[c]*.45f*gold; float r=(D[c]*(.35f+.65f*ao)+m->ambient[c]*ao)*bc+Sp[c]*(gold>0?(1-gold)+gold*goldc[c]:1)*(.25f+.75f*ao)+rim*m->rimCol[c];
      r+=cm*m->heat*m->crackCol[c]; o[c]=r;}
    if(a[3]>.5f){float h=m->innerHeat*(.35f+1.3f*fbm(q[0]*22,q[1]*22,q[2]*22,4)); o[0]+=h*m->crackCol[0];o[1]+=h*m->crackCol[1]*(.55f+.6f*gr);o[2]+=h*m->crackCol[2]*(.4f+.6f*gr);}
  }}

// ambient occlusion per vertex from many directional depth maps
void ao_accum(const float*V,const float*N,int nV,const float*M,const float*map,int S,const float*dir,float bias,float noff,float*num,float*den,int threads){
  #pragma omp parallel for num_threads(threads)
  for(int i=0;i<nV;i++){const float*n=N+3*(size_t)i;float c=n[0]*dir[0]+n[1]*dir[1]+n[2]*dir[2]; if(c<=.02f) continue; den[i]+=c;
    float p[3]={V[3*(size_t)i]+n[0]*noff,V[3*(size_t)i+1]+n[1]*noff,V[3*(size_t)i+2]+n[2]*noff};
    float x=M[0]*p[0]+M[1]*p[1]+M[2]*p[2]+M[3],y=M[4]*p[0]+M[5]*p[1]+M[6]*p[2]+M[7],z=M[8]*p[0]+M[9]*p[1]+M[10]*p[2]+M[11];
    int u=(int)((x*.5f+.5f)*S),v=(int)((.5f-y*.5f)*S); if(u<0||v<0||u>=S||v>=S){num[i]+=c;continue;} if(map[(size_t)v*S+u]<=-z+bias) num[i]+=c;}}

void vnormals(const float*V,int nV,const int*F,int nF,float*N){memset(N,0,sizeof(float)*3*(size_t)nV);
  for(int t=0;t<nF;t++){const int*f=F+3*(size_t)t;const float*a=V+3*(size_t)f[0],*b=V+3*(size_t)f[1],*c=V+3*(size_t)f[2];float u[3],w[3];for(int k=0;k<3;k++){u[k]=b[k]-a[k];w[k]=c[k]-a[k];}
    float n[3]={u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]};for(int j=0;j<3;j++)for(int k=0;k<3;k++)N[3*(size_t)f[j]+k]+=n[k];}
  for(int i=0;i<nV;i++){float*n=N+3*(size_t)i;float l=1.f/sqrtf(n[0]*n[0]+n[1]*n[1]+n[2]*n[2]+1e-20f);n[0]*=l;n[1]*=l;n[2]*=l;}}

// rigid per-shard transform: R (nS*9), Tn (nS*3), C (nS*3 pivot)
void xform_shards(const float*V,const float*N,const int*Sid,int nV,const float*R,const float*Tn,const float*C,float*Vo,float*No,int threads){
  #pragma omp parallel for num_threads(threads)
  for(int i=0;i<nV;i++){int s=Sid[i];const float*r=R+9*(size_t)s,*t=Tn+3*(size_t)s,*c=C+3*(size_t)s,*p=V+3*(size_t)i,*n=N+3*(size_t)i;float d[3]={p[0]-c[0],p[1]-c[1],p[2]-c[2]};
    for(int k=0;k<3;k++){Vo[3*(size_t)i+k]=r[3*k]*d[0]+r[3*k+1]*d[1]+r[3*k+2]*d[2]+c[k]+t[k];No[3*(size_t)i+k]=r[3*k]*n[0]+r[3*k+1]*n[1]+r[3*k+2]*n[2];}}}
